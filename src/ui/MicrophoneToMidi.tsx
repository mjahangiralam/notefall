import {useEffect,useRef,useState} from 'react'
import {StudioButton,StudioRange,StudioSelect} from './StudioControls'
import {transcriptionSong} from '../musicAnalysis/audioTranscription'
import {serializeMidi} from '../midi/serialize'
import type {NoteEvent} from '../midi/types'
import {openProjectFromFile} from '../projects/actions'
import {useStore} from '../store'
type Session={ctx:AudioContext;stream?:MediaStream;worker?:Worker;source?:MediaStreamAudioSourceNode;node?:AudioWorkletNode;mute?:GainNode;timer?:ReturnType<typeof setTimeout>;finishTimer?:ReturnType<typeof setTimeout>;lastTime:number;finishing:boolean}
type View={count:number;recent:NoteEvent[];active:NoteEvent|null;activeNotes:NoteEvent[];elapsed:number;rms:number}
type Reply=({kind:'live'}&View)|{kind:'done';notes:NoteEvent[]}|{kind:'error';message:string}
const empty:View={count:0,recent:[],active:null,activeNotes:[],elapsed:0,rms:0}
const names=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B']
const name=(m:number)=>names[m%12]+(Math.floor(m/12)-1)
const fmt=(sec:number)=>Math.floor(sec/60)+':'+Math.floor(sec%60).toString().padStart(2,'0')
function releaseMic(s:Session){
 if(s.timer)clearTimeout(s.timer)
 s.stream?.getTracks().forEach(t=>t.stop())
 if(s.node){s.node.port.onmessage=null;try{s.node.disconnect()}catch{}}
 try{s.source?.disconnect()}catch{}
 try{s.mute?.disconnect()}catch{}
 if(s.ctx.state!=='closed')void s.ctx.close().catch(()=>{})
}
function dispose(s:Session){releaseMic(s);if(s.finishTimer)clearTimeout(s.finishTimer);s.worker?.terminate()}
export function MicrophoneToMidi({onBusyChange,onOpened}:{onBusyChange:(busy:boolean)=>void;onOpened:()=>void}){
 const [phase,setPhase]=useState<'idle'|'requesting'|'recording'|'finishing'|'opening'>('idle')
 const [mode,setMode]=useState<'melody'|'chords'>('melody')
 const [sensitivity,setSensitivity]=useState(.55),[minimum,setMinimum]=useState(.075)
 const [view,setView]=useState<View>(empty),[notes,setNotes]=useState<NoteEvent[]>([]),[status,setStatus]=useState('')
 const session=useRef<Session|null>(null)
 const transport=useStore(s=>s.transport)
 const busy=phase!=='idle'
 const setState=(p:typeof phase)=>{setPhase(p);onBusyChange(p!=='idle')}
 const fail=(s:Session,message:string)=>{if(session.current!==s)return;session.current=null;dispose(s);setState('idle');setStatus(message)}
 const stop=()=>{
  const s=session.current;if(!s||s.finishing)return
  if(!s.worker||!s.node){fail(s,'Microphone request cancelled.');return}
  s.finishing=true;releaseMic(s);setState('finishing');setStatus('Finalizing MIDI note lengths…')
  s.worker.postMessage({kind:'finish',time:s.lastTime+.02})
  s.finishTimer=setTimeout(()=>fail(s,'Could not finalize the recording.'),10000)
 }
 useEffect(()=>{
  const hidden=()=>{if(document.hidden)stop()}
  document.addEventListener('visibilitychange',hidden)
  return()=>{document.removeEventListener('visibilitychange',hidden);const s=session.current;session.current=null;if(s)dispose(s)}
  // The handler accesses only the current session ref.
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[])
 const start=async()=>{
  if(session.current||busy||transport==='playing')return
  if(!navigator.mediaDevices?.getUserMedia||!window.AudioWorkletNode){setStatus('Live microphone MIDI requires a secure page and a browser with AudioWorklet support.');return}
  let s:Session|undefined
  try{
   const ctx=new AudioContext()
   s={ctx,lastTime:0,finishing:false};session.current=s
   const mine=s
   setState('requesting');setStatus('Waiting for microphone permission…')
   setNotes([]);setView(empty)
   const resume=ctx.resume();void resume.catch(()=>{})
   const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:false,noiseSuppression:false,autoGainControl:false},video:false})
   if(session.current!==mine){stream.getTracks().forEach(t=>t.stop());return}
   mine.stream=stream
   await resume
   await ctx.audioWorklet.addModule('/mic-midi-worklet.js')
   if(session.current!==mine)return
   mine.worker=new Worker(new URL('../musicAnalysis/liveMidi.worker.ts',import.meta.url),{type:'module'})
   mine.worker.onmessage=(event:MessageEvent<Reply>)=>{
    if(session.current!==mine)return
    const m=event.data
    if(m.kind==='error'){fail(mine,m.message);return}
    if(m.kind==='live'){setView(m);return}
    session.current=null;dispose(mine);setNotes(m.notes);setView(v=>({...v,active:null,activeNotes:[],count:m.notes.length,recent:m.notes.slice(-32),rms:0}));setState('idle')
    setStatus(m.notes.length?m.notes.length+' notes captured. Review or open them in NoteFall.':'No sustained pitched notes detected. Try singing or playing closer to the mic.')
   }
   mine.worker.onerror=()=>fail(mine,'Microphone note detector stopped unexpectedly.')
   mine.worker.postMessage({kind:'init',sensitivity,minimum,mode})
   mine.source=ctx.createMediaStreamSource(stream)
   mine.node=new AudioWorkletNode(ctx,'nf-mic-midi',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1],channelCount:1,processorOptions:{chords:mode==='chords'}})
   mine.mute=ctx.createGain();mine.mute.gain.value=0
   mine.node.port.onmessage=e=>{
    if(session.current!==mine||mine.finishing)return
    const frame=e.data as {pcm:Float32Array;time:number;rate:number}
    mine.lastTime=frame.time
    mine.worker?.postMessage({kind:'frame',...frame},[frame.pcm.buffer])
   }
   mine.source.connect(mine.node);mine.node.connect(mine.mute);mine.mute.connect(ctx.destination)
   stream.getAudioTracks().forEach(t=>t.addEventListener('ended',()=>{if(session.current===mine&&!mine.finishing)stop()},{once:true}))
   mine.timer=setTimeout(stop,600000)
   setState('recording');setStatus('Listening for musical notes. Stop to save MIDI.')
  }catch(e){
   if(s)fail(s,e instanceof Error?e.message:'Microphone unavailable.')
   else{setState('idle');setStatus(String(e))}
  }
 }
 const file=()=>new File([serializeMidi(transcriptionSong(notes,'Microphone recording'),{preserveTracks:true})],'Microphone recording.mid',{type:'audio/midi'})
 const download=()=>{if(!notes.length)return;const url=URL.createObjectURL(file());const a=document.createElement('a');a.href=url;a.download='Microphone recording.mid';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
 const load=async()=>{if(!notes.length)return;setState('opening');try{const r=await openProjectFromFile(file());if(r.kind==='ok')onOpened();else if(r.kind==='error')setStatus(r.message)}catch(e){setStatus(String(e))}finally{setState('idle')}}
 const shown=[...view.recent,...view.activeNotes]
 const right=Math.max(4,view.elapsed+.2,...shown.map(n=>n.time+n.duration)),left=Math.max(0,right-12)
 const low=Math.min(60,...shown.map(n=>n.midi))-2,high=Math.max(72,...shown.map(n=>n.midi))+2
 return <div className="grid gap-3">
  <p className="text-ink-muted">Sing or play an instrument. Choose melody or experimental chord recognition. Each MIDI note grows while its pitch is sustained and ends when you stop. Microphone audio is analyzed on this device; only MIDI notes are retained. Ask permission before recording near other people.</p>
  <StudioSelect label="Recognition mode" value={mode} onChange={v=>setMode(v==='chords'?'chords':'melody')} disabled={busy} options={[{value:'melody',label:'Single pitch · fast'},{value:'chords',label:'Multiple pitches · experimental'}]}/>
  <StudioRange label="Pitch sensitivity" min={0} max={1} step={.05} value={sensitivity} disabled={busy} display={Math.round(sensitivity*100)+'%'} onChange={setSensitivity}/>
  <StudioRange label="Minimum note duration" min={.05} max={.3} step={.025} value={minimum} disabled={busy} display={Math.round(minimum*1000)+' ms'} onChange={setMinimum}/>
  <div className="grid gap-2 rounded-field border border-glass-edge bg-fill-field p-3">
   <div className="flex items-center justify-between gap-2"><span className="flex items-center gap-2">{phase==='recording'&&<span aria-hidden="true" className="size-2 rounded-full bg-red-500"/>}{phase==='recording'?'MIC ON':phase==='requesting'?'Permission required':'Microphone off'}</span><span className="tabular-nums">{fmt(view.elapsed)}</span></div>
   <div className="flex items-end justify-between gap-2"><strong className="text-2xl tabular-nums">{view.activeNotes.length?view.activeNotes.map(n=>name(n.midi)).join(' + '):'—'}</strong><span className="text-ink-muted tabular-nums">{view.activeNotes.length?view.activeNotes.length+' active · '+Math.max(...view.activeNotes.map(n=>n.duration)).toFixed(2)+' s held':view.count+' notes'}</span></div>
   <div className="h-1.5 overflow-hidden rounded-round bg-fill-track" role="meter" aria-label="Microphone level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(1,view.rms*4)*100)}><div className="h-full rounded-round bg-emerald-500" style={{width:Math.min(100,view.rms*400)+'%'}}/></div>
   <svg viewBox="0 0 400 110" className="h-28 w-full" aria-label="Live MIDI piano roll">
    {Array.from({length:13},(_,i)=><line key={i} x1={i*400/12} y1={0} x2={i*400/12} y2={110} stroke="currentColor" opacity=".09"/>)}
    {shown.filter(n=>n.time+n.duration>=left).map(n=>{const x=Math.max(0,(n.time-left)/12*400),end=Math.min(400,(n.time+n.duration-left)/12*400),y=104-(n.midi-low)/Math.max(1,high-low)*100;return <rect key={n.id} x={x} y={y} width={Math.max(1,end-x)} height={5} rx={2} fill={n.id<0?'#34d399':'currentColor'} opacity={n.id<0?1:.68}/>})}
   </svg>
   <span className="text-caption text-ink-muted">Live pitch timeline · last 12 seconds · no audio monitoring</span>
  </div>
  {phase==='recording'||phase==='requesting'?<StudioButton primary onClick={stop}>{phase==='requesting'?'Cancel microphone request':'Stop recording'}</StudioButton>:<StudioButton primary disabled={busy||transport==='playing'} onClick={()=>void start()}>Start microphone recording</StudioButton>}
  {status&&<p role="status">{status}</p>}
  {notes.length>0&&!busy&&<div className="grid gap-1"><StudioButton primary disabled={transport==='playing'} onClick={()=>void load()}>Open editable MIDI in NoteFall</StudioButton><StudioButton onClick={download}>Download MIDI</StudioButton></div>}
  <p className="text-caption text-ink-muted">Stops when this tab is hidden or the 10-minute limit is reached. Experimental chord mode estimates up to six pitches using spectral peaks. Close intervals, octaves and noisy recordings may be misidentified; neural file conversion is another option.</p>
 </div>
}
