import {useEffect,useRef,useState} from 'react'
import {Button,Dialog,Island,Progress} from './kit'
import {StudioButton,StudioSelect,StudioSwitch} from './StudioControls'
import {playPracticeError} from '../audio/practiceFeedback'
import {useStore} from '../store'
import {audioEngine} from '../audio/engine'
import {midiInput} from '../audio/midiInput'
import {startAudioContext,peekRealtimeAudioContext} from '../audio/startContext'
import {ensureStudioSampleSource} from '../audio/soundfont/sync'
import {buildPracticeSteps,PracticeMatcher,type PracticeStep} from '../musicAnalysis/practice'
import type {NoteEvent,ParsedSong} from '../midi/types'
type Input='usb'|'mic'
type Session={song:ParsedSong;steps:PracticeStep[];index:number;matcher:PracticeMatcher;off:(()=>void)[];ctx?:AudioContext;stream?:MediaStream;worker?:Worker;node?:AudioWorkletNode;micPitches:Set<number>;lastInput:number|null;errorSound:boolean;ignoreMicUntil:number;lastAlert:number;stopAlert?:()=>void}
const names=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B']
const pitchName=(p:number)=>names[p%12]+(Math.floor(p/12)-1)
function release(s:Session){s.stopAlert?.();s.off.forEach(fn=>fn());s.stream?.getTracks().forEach(t=>t.stop());s.worker?.terminate();if(s.node){s.node.port.onmessage=null;try{s.node.disconnect()}catch{}}if(s.ctx&&s.ctx.state!=='closed')void s.ctx.close().catch(()=>{})}
export function PracticeMode(){
 const song=useStore(s=>s.song),transport=useStore(s=>s.transport)
 const [open,setOpen]=useState(false),[input,setInput]=useState<Input>('usb'),[track,setTrack]=useState('-1'),[device,setDevice]=useState(''),[devices,setDevices]=useState(midiInput.getDevices()),[phase,setPhase]=useState<'idle'|'loading'|'moving'|'waiting'|'done'>('idle')
 const [errorSound,setErrorSound]=useState(true)
 const [micChords,setMicChords]=useState(false)
 const [message,setMessage]=useState(''),[targets,setTargets]=useState<number[]>([]),[matched,setMatched]=useState<number[]>([]),[last,setLast]=useState<number|null>(null),[count,setCount]=useState({done:0,total:0,mistakes:0})
 const active=useRef<Session|null>(null)
 const finish=(message:string,completed=false)=>{
  const s=active.current;active.current=null
  if(s)release(s)
  if(audioEngine.isPracticing())audioEngine.endPractice()
  useStore.getState().setTransport('paused')
  setPhase(completed?'done':'idle');setMessage(message)
 }
 useEffect(()=>{const hidden=()=>{if(document.hidden&&active.current)finish('Practice stopped when the tab was hidden.')};document.addEventListener('visibilitychange',hidden);return()=>{document.removeEventListener('visibilitychange',hidden);const s=active.current;active.current=null;if(s){release(s);audioEngine.endPractice()}}},[])
 useEffect(()=>midiInput.addListener(()=>setDevices(midiInput.getDevices())),[])
 useEffect(()=>{if(active.current&&active.current.song!==song)finish('MIDI changed. Start a new practice session.')},[song])
 const connect=async()=>{if(!await midiInput.requestAccess()){setMessage('USB MIDI is unavailable or permission was denied. Try a supported browser or microphone mode.');return}const d=midiInput.getDevices();setDevices(d);setDevice(midiInput.getActiveDeviceId()??d[0]?.id??'');if(!d.length)setMessage('Connect your USB MIDI keyboard, then scan again.')}
 const arm=(s:Session)=>{
  if(active.current!==s)return
  const step=s.steps[s.index]
  if(!step){finish('Piece completed!',true);return}
  setTargets(step.pitches);setMatched([]);setPhase('moving');setMessage('Follow the falling notes…')
  audioEngine.setPracticeGate(audioEngine.midiTimeToTimeline(step.time),()=>{
   if(active.current!==s)return
   s.matcher.begin(step.pitches);setMatched([]);setPhase('waiting');setMessage('Waiting for '+step.pitches.map(pitchName).join(' + '));useStore.getState().setTransport('paused')
  },()=>finish('Practice stopped because playback or the project changed.'))
  void audioEngine.play().then(()=>{if(active.current===s&&!audioEngine.isPracticeWaiting())useStore.getState().setTransport('playing')})
 }
 const note=(s:Session,p:number,on:boolean)=>{
  if(active.current!==s)return
  if(on){s.lastInput=p;setLast(p)}
  const result=s.matcher.input(p,on)
  setMatched(s.matcher.matched())
  if(result==='wrong'){
   setCount(c=>({...c,mistakes:s.matcher.mistakes}));setMessage('Heard '+pitchName(p)+' — try the highlighted note.')
   const now=performance.now(),ctx=s.ctx??peekRealtimeAudioContext()
   if(s.errorSound&&ctx&&ctx.state==='running'&&now-s.lastAlert>=300){
    s.stopAlert?.()
    s.stopAlert=playPracticeError(ctx,useStore.getState().settings.volume)
    s.lastAlert=now
    // Leave time for the short alert and the microphone analysis window to clear.
    if(s.ctx&&s.stopAlert)s.ignoreMicUntil=now+350
   }
  }
  if(result==='correct'){s.index++;setCount({done:s.index,total:s.steps.length,mistakes:s.matcher.mistakes});arm(s)}
 }
 const start=async()=>{
  if(!song||active.current||transport==='playing')return
  const settings=useStore.getState().settings
  const steps=buildPracticeSteps(song.notes,{track:Number(track),melody:input==='mic'&&!micChords,transpose:settings.transpose,start:settings.midiTrimStartSec,end:settings.midiTrimEndSec??song.duration})
  if(!steps.length){setMessage('No playable notes in this selection.');return}
  if(input==='usb'&&!device){setMessage('Connect and select a MIDI device first.');return}
  const s:Session={song,steps,index:0,matcher:new PracticeMatcher(),off:[],micPitches:new Set(),lastInput:null,errorSound,ignoreMicUntil:0,lastAlert:-Infinity}
  active.current=s;setPhase('loading');setMessage('Preparing practice input…');setCount({done:0,total:steps.length,mistakes:0});setLast(null)
  try{
   if(input==='usb'){
    startAudioContext()
    if(!midiInput.getDevices().some(d=>d.id===device))throw Error('Selected MIDI device is disconnected.')
    const source=await ensureStudioSampleSource();if(active.current!==s)return
    await audioEngine.setInstrument(source);if(!audioEngine.hasSampler())await audioEngine.init()
    if(active.current!==s)return
    midiInput.connect(device)
    s.off.push(midiInput.addPitchListener((p,on)=>note(s,p,on)),midiInput.addListener(()=>{if(midiInput.getActiveDeviceId()!==device&&active.current===s)finish('USB MIDI disconnected.')}))
   }else{
    if(!navigator.mediaDevices?.getUserMedia||!window.AudioWorkletNode)throw Error('Microphone practice requires AudioWorklet and a secure page.')
    const ctx=new AudioContext();s.ctx=ctx;const resume=ctx.resume();void resume.catch(()=>{})
    const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:false,noiseSuppression:false,autoGainControl:false},video:false})
    if(active.current!==s){stream.getTracks().forEach(t=>t.stop());return}
    s.stream=stream;await resume;await ctx.audioWorklet.addModule('/mic-midi-worklet.js');if(active.current!==s)return
    const worker=new Worker(new URL('../musicAnalysis/liveMidi.worker.ts',import.meta.url),{type:'module'});s.worker=worker
    worker.postMessage({kind:'init',sensitivity:.55,minimum:.075,mode:micChords?'chords':'melody'})
    worker.onmessage=(e:MessageEvent<{kind:string;active?:NoteEvent|null;activeNotes?:NoteEvent[];message?:string}>)=>{
     if(active.current!==s)return
     if(e.data.kind==='error'){finish(e.data.message??'Microphone error.');return}
     if(e.data.kind!=='live'||performance.now()<s.ignoreMicUntil)return
     const next=new Set((e.data.activeNotes??(e.data.active?[e.data.active]:[])).map(n=>n.midi))
     for(const pitch of s.micPitches)if(!next.has(pitch))note(s,pitch,false)
     for(const pitch of next)if(!s.micPitches.has(pitch))note(s,pitch,true)
     s.micPitches=next
    }
    worker.onerror=()=>{if(active.current===s)finish('Microphone detector failed.')}
    const node=new AudioWorkletNode(ctx,'nf-mic-midi',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1],channelCount:1,processorOptions:{chords:micChords}});s.node=node
    node.port.onmessage=e=>{if(active.current===s)worker.postMessage({kind:'frame',...e.data},[e.data.pcm.buffer])}
    const src=ctx.createMediaStreamSource(stream),mute=ctx.createGain();mute.gain.value=0;src.connect(node);node.connect(mute);mute.connect(ctx.destination)
    stream.getAudioTracks().forEach(t=>t.addEventListener('ended',()=>{if(active.current===s)finish('Microphone disconnected.')},{once:true}))
    const timer=setTimeout(()=>{if(active.current===s)finish('Microphone practice reached its 10-minute limit.')},600000);s.off.push(()=>clearTimeout(timer))
   }
   if(active.current!==s)return
   audioEngine.stop();useStore.getState().setTransport('stopped')
   useStore.getState().updateSettings({visualizationMode:'piano'})
   setOpen(false);arm(s)
  }catch(e){if(active.current===s)finish(e instanceof Error?e.message:String(e))}
 }
 const busy=phase==='loading'||phase==='moving'||phase==='waiting'
 return <>
 <Button size="sm" isDisabled={!song||transport==='playing'&&!busy} onPress={()=>{if(busy){finish('Practice stopped.');return}setOpen(true)}}>{busy?'Stop practice':'Practice'}</Button>
 <Dialog title="Wait for the right note" width={470} isOpen={open} onOpenChange={v=>{if(!busy)setOpen(v)}} dismissable={!busy} actions={<StudioButton disabled={busy} onClick={()=>setOpen(false)}>Close</StudioButton>}>
 <div className="grid gap-3">
 <p className="text-ink-muted">Import any MIDI, select the part you want to learn, and play along. The actual timeline freezes at each target and continues only when the correct pitch or chord is played. Reference audio is muted during practice.</p>
 <StudioSelect label="Practice input" value={input} onChange={v=>{setInput(v as Input);setMessage('')}} disabled={busy} options={[{value:'usb',label:'USB MIDI keyboard'},{value:'mic',label:'Live microphone'}]}/>
 {input==='usb'&&<><StudioButton disabled={busy} onClick={()=>void connect()}>Connect / scan MIDI devices</StudioButton>{devices.length>0&&<StudioSelect label="MIDI keyboard" value={device} onChange={setDevice} disabled={busy} options={devices.map(d=>({value:d.id,label:d.name}))}/>}</>}
 {input==='mic'&&<StudioSwitch label="Experimental microphone chord recognition" selected={micChords} onChange={setMicChords} disabled={busy}/>}
 <StudioSelect label="Part to practice" value={track} onChange={setTrack} disabled={busy} options={[{value:'-1',label:input==='mic'&&!micChords?'Highest note at each onset':'All tracks / chords'},...(song?.tracks??[]).map((t,i)=>({value:String(i),label:t.name,hasNotes:t.hasNotes})).filter(t=>t.hasNotes)]}/>
 <p className="text-caption text-ink-muted">{input==='mic'?'Microphone permission is requested at Start. Choose melody or experimental chord input. Chord detection can confuse harmonics. No raw audio is saved or uploaded.':'For chords, press the required keys together. Repeated notes require a new press.'}</p>
 <StudioSwitch label="Play a sound for incorrect notes" selected={errorSound} disabled={busy} onChange={setErrorSound}/>
 <StudioButton primary disabled={busy||!song||transport==='playing'} onClick={()=>void start()}>Start practice</StudioButton>
 {phase==='loading'&&<StudioButton onClick={()=>finish('Practice cancelled.')}>Cancel</StudioButton>}
 {message&&<p role="status">{message}</p>}
 </div>
 </Dialog>
 {(phase==='moving'||phase==='waiting'||phase==='done')&&<Island className="fixed left-1/2 top-[132px] z-40 w-[min(460px,calc(100vw-24px))] -translate-x-1/2 !flex-col !items-stretch gap-2 p-3">
 <div className="flex justify-between gap-2"><strong>{phase==='done'?'Practice complete':phase==='waiting'?'Waiting for you':'Play along'}</strong><span className="tabular-nums text-ink-muted">{count.done}/{count.total}</span></div>
 <Progress label="Practice progress" value={count.total?count.done/count.total:0}/>
 <div className="flex flex-wrap gap-1">{phase!=='done'&&targets.map(p=><span key={p} className={'rounded-field px-2 py-1 text-lg font-semibold '+(matched.includes(p)?'bg-emerald-600 text-white':'bg-fill-selected text-ink')}>{pitchName(p)}</span>)}</div>
 <div className="flex items-center justify-between gap-2 text-caption text-ink-muted"><StudioSwitch label="Error sound" selected={errorSound} onChange={v=>{setErrorSound(v);if(active.current){active.current.errorSound=v;if(!v)active.current.stopAlert?.()}}}/><span role="status">{message}{last!==null?' · Heard '+pitchName(last):''} · {count.mistakes} wrong presses</span><StudioButton onClick={()=>{if(phase==='done'){setPhase('idle');return}finish('Practice stopped.')}}>{phase==='done'?'Close':'Stop'}</StudioButton></div>
 </Island>}
 </>
}
