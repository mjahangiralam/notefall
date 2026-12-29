import {useEffect,useRef,useState} from 'react'
import {StudioButton,StudioSelect} from './StudioControls'
import {Progress} from './kit'
import {approvedEndpoint,DEMO_URL,HOSTED_ENDPOINT,HOSTED_MAX_SECONDS,MODEL_SIZES,StreamNotes,describePCM,waveFile,inspectEndpoint,transcribeMuscriptor,type ModelSize,type StreamEvent} from '../musicAnalysis/muscriptor'
import {MuscriptorStage} from './MuscriptorStage'
import {MusicDescriptor} from './MusicDescriptor'
import {parseMidi} from '../midi/parse'
import {openProjectFromFile} from '../projects/actions'
import {triggerDownload,defaultExportFileName} from '../export/download'
import {useStore} from '../store'
const ENDPOINTS:Record<ModelSize,string|null>={hosted:HOSTED_ENDPOINT,small:approvedEndpoint(import.meta.env.VITE_MUSCRIPTOR_SMALL_URL),medium:approvedEndpoint(import.meta.env.VITE_MUSCRIPTOR_MEDIUM_URL),large:approvedEndpoint(import.meta.env.VITE_MUSCRIPTOR_LARGE_URL)}
const sleep=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms))
export function MuscriptorToMidi({onBusyChange,onOpened}:{onBusyChange:(b:boolean)=>void;onOpened:()=>void}){
 const [model,setModel]=useState<ModelSize>('hosted'),[file,setFile]=useState<File|null>(null),[consent,setConsent]=useState(false),[descriptor,setDescriptor]=useState(''),[analysis,setAnalysis]=useState(''),[hints,setHints]=useState(''),[status,setStatus]=useState(''),[busy,setBusy]=useState(false),[progress,setProgress]=useState(0),[count,setCount]=useState(0),[phase,setPhase]=useState<'idle'|'running'|'returning'>('idle'),[duration,setDuration]=useState(0),[result,setResult]=useState<File|null>(null)
 const [descriptorVersion,setDescriptorVersion]=useState(0)
 const stream=useRef(new StreamNotes()),controller=useRef<AbortController|null>(null),generation=useRef(0)
 const transport=useStore(s=>s.transport),endpoint=ENDPOINTS[model]
 useEffect(()=>()=>{generation.current++;controller.current?.abort()},[])
 const reset=()=>{setDescriptorVersion(v=>v+1);setDescriptor('');setHints('');setResult(null);setConsent(false);setStatus('');setAnalysis('');setCount(0);setProgress(0);stream.current=new StreamNotes();setPhase('idle')}
 const begin=()=>{const mine=++generation.current;setBusy(true);onBusyChange(true);setResult(null);setCount(0);setProgress(0);stream.current=new StreamNotes();setPhase('running');return mine}
 const finish=async(mine:number)=>{if(mine!==generation.current)return;setPhase('returning');await sleep(window.matchMedia('(prefers-reduced-motion: reduce)').matches?0:1900);if(mine!==generation.current)return;setPhase('idle');setBusy(false);onBusyChange(false)}
 const cancel=()=>{controller.current?.abort();controller.current=null;const mine=++generation.current;setStatus('Cancelled. The remote server may still finish its job.');void finish(mine)}
 const run=async()=>{
  if(!file||!endpoint||!consent||busy)return
  const mine=begin(),abort=new AbortController();controller.current=abort
  const timeout=setTimeout(()=>abort.abort(),10*60*1000)
  try{
   if(file.size>100*1024*1024)throw Error('Choose audio or video under 100 MiB.')
   setStatus('Checking model server and instrument vocabulary…')
   const allowed=await inspectEndpoint(endpoint,abort.signal)
   const groups=[...new Set(hints.split(',').map(x=>x.trim()).filter(Boolean))]
   if(groups.some(g=>!allowed.includes(g)))throw Error('Unknown instrument group. Available: '+allowed.join(', '))
   setStatus('Extracting audio and preparing local descriptor…')
   const ctx=new AudioContext();let decoded:AudioBuffer
   try{decoded=await ctx.decodeAudioData(await file.arrayBuffer())}finally{await ctx.close().catch(()=>{})}
   if(mine!==generation.current)return
   if(model==='hosted'&&decoded.duration>HOSTED_MAX_SECONDS)throw Error('Official hosted research mode currently accepts audio up to 90 seconds. Trim a copy of your recording or use another conversion engine.')
   if(!decoded.duration||decoded.duration>600)throw Error('Audio duration must be between 0 and 10 minutes. Video container decoding depends on the browser; extract WAV if decoding fails.')
   const rate=16000,offline=new OfflineAudioContext(1,Math.ceil(decoded.duration*rate),rate),src=offline.createBufferSource()
   src.buffer=decoded;src.connect(offline.destination);src.start()
   const mono=await offline.startRendering()
   if(mine!==generation.current)return
   const pcm=mono.getChannelData(0),summary=describePCM(pcm,rate,decoded.numberOfChannels)
   setAnalysis(summary.description);setDuration(summary.duration)
   setStatus('Sending converted WAV to the authorized model endpoint…')
   let lastCount=0,lastUpdate=0
   const onEvent=(e:StreamEvent)=>{
    if(mine!==generation.current)return
    const now=performance.now();stream.current.apply(e,now)
    if(e.type==='progress'){setProgress(Math.min(.99,e.completed/e.total));setStatus('Transcribing segment '+e.completed+' / '+e.total)}
    if(now-lastUpdate>150&&stream.current.notes.size!==lastCount){lastUpdate=now;lastCount=stream.current.notes.size;setCount(lastCount)}
   }
   const bytes=await transcribeMuscriptor(endpoint,waveFile(pcm,rate),groups,abort.signal,onEvent)
   if(mine!==generation.current)return
   const name=file.name.replace(/\.[^.]+$/,'')+' — MuScriptor '+model
   const parsed=await parseMidi(bytes,name)
   if(!parsed.notes.length)throw Error('The server returned a MIDI with no notes.')
   if(mine!==generation.current)return
   setResult(new File([bytes],defaultExportFileName(name,'mid'),{type:'audio/midi'}));setCount(parsed.notes.length);setProgress(1);setStatus('Complete · '+parsed.notes.length+' notes · '+parsed.tracks.filter(t=>t.hasNotes).length+' tracks')
  }catch(e){if(mine===generation.current)setStatus(abort.signal.aborted?'Request cancelled or timed out.':String(e)+' — try the official demo or another conversion engine.')}
  finally{clearTimeout(timeout);if(controller.current===abort)controller.current=null;await finish(mine)}
 }
 const replay=async(input:File)=>{
  if(busy)return
  const mine=begin()
  try{
   if(input.size>10*1024*1024)throw Error('Choose MIDI under 10 MiB.')
   const parsed=await parseMidi(await input.arrayBuffer(),input.name)
   if(mine!==generation.current)return
   if(!parsed.notes.length||parsed.notes.length>100000)throw Error('MIDI must contain 1–100,000 notes.')
   setDuration(parsed.duration);setStatus('MIDI replay preview — not live model inference.')
   const notes=parsed.notes.slice().sort((a,b)=>a.time-b.time),batch=Math.max(1,Math.ceil(notes.length/100))
   for(let offset=0;offset<notes.length;offset+=batch){
    if(mine!==generation.current)return
    const now=performance.now()
    for(const n of notes.slice(offset,offset+batch)){stream.current.notes.set(n.id,{id:n.id,pitch:n.midi,start:n.time,end:n.time+n.duration,instrument:parsed.tracks[n.track]?.name??'Piano',received:now})}
    setCount(stream.current.notes.size);setProgress(Math.min(1,(offset+batch)/notes.length));await sleep(45)
   }
   if(mine!==generation.current)return
   setResult(input);setStatus('Replay complete · '+notes.length+' notes. Original MIDI unchanged.')
  }catch(e){if(mine===generation.current)setStatus(String(e))}
  finally{await finish(mine)}
 }
 const open=async()=>{if(!result||busy)return;setBusy(true);onBusyChange(true);try{const r=await openProjectFromFile(result);if(r.kind==='ok'){useStore.getState().updateSettings({multiInstrument:true,visualizationMode:'piano'});onOpened()}else if(r.kind==='error')setStatus(r.message)}catch(e){setStatus(String(e))}finally{setBusy(false);onBusyChange(false)}}
 return <div className="grid gap-3">
  <div className="grid gap-1"><strong>MuScriptor · streaming transcription (research mode)</strong><p>Kyutai + Mirelo · CC BY-NC 4.0 model weights. Non-commercial use only, and only recordings you have rights to transcribe.</p><a href={DEMO_URL} target="_blank" rel="noreferrer" className="underline">Official free demo (external)</a></div>
  <StudioSelect label="MuScriptor model" value={model} disabled={busy} onChange={v=>{setModel(v as ModelSize);reset()}} options={MODEL_SIZES.map(m=>({value:m,label:({hosted:'Official hosted model · size unspecified',small:'Small · 103M · fast',medium:'Medium · 307M · balanced',large:'Large · 1.4B · highest accuracy'}[m])+(ENDPOINTS[m]?'':' · endpoint not configured')}))}/>
  {model==='hosted'&&<p className="text-caption text-ink-muted">Official hosted research service · up to 90 seconds · shared capacity · no automatic retries. This mode uses the server’s deployed model; its size is not specified.</p>}
  {!endpoint&&<p role="status" className="text-ink-muted">No authorized streaming endpoint configured for this model. Use the official demo, then replay its downloaded MIDI below. Automatic uploads are disabled until a server is configured.</p>}
  <label className="grid gap-1">Audio or video (browser-supported)<input type="file" accept="audio/*,video/mp4,.wav,.mp3,.flac,.m4a,.ogg" disabled={busy} onChange={e=>{setFile(e.target.files?.[0]??null);reset()}}/></label>
  <MusicDescriptor key={descriptorVersion} endpoint={endpoint} disabled={busy} hasFile={!!file} onApply={(description,groups)=>{setDescriptor(description);setHints(groups.join(','));setConsent(false)}}/>
  <label className="grid gap-1">Music description (local reference)<textarea className="rounded-field bg-fill-field p-2" maxLength={1000} value={descriptor} disabled={busy} onChange={e=>setDescriptor(e.target.value)} placeholder="Describe the arrangement, mood, tempo or instruments…"/></label>
  <label className="grid gap-1">Instrument group hints (optional, comma-separated)<input className="rounded-field bg-fill-field p-2" value={hints} maxLength={400} disabled={busy} onChange={e=>setHints(e.target.value)} placeholder="e.g. acoustic_piano,acoustic_bass"/></label>
  <p className="text-caption text-ink-muted">MuScriptor accepts instrument groups, not a free-text prompt. The description and acoustic summary stay local; only audio and valid selected instrument groups are sent.</p>
  {endpoint&&<label className="flex items-start gap-2"><input type="checkbox" checked={consent} disabled={busy||!file} onChange={e=>setConsent(e.target.checked)}/><span>I authorize sending this recording to {model==='hosted'?DEMO_URL+' via the NoteFall server':endpoint} for non-commercial transcription. I have the necessary rights; the recording contains no private or identifying audio.</span></label>}
  {busy?<><Progress label="Transcription or replay progress" value={progress}/><StudioButton onClick={cancel}>Cancel</StudioButton></>:<StudioButton primary disabled={!file||!endpoint||!consent||transport==='playing'} onClick={()=>void run()}>Analyze and transcribe</StudioButton>}
  <MuscriptorStage stream={stream.current} phase={phase} duration={duration}/>
  <p role="status">{status||'Ready'} · {count.toLocaleString()} notes</p>
  {analysis&&<p className="text-caption text-ink-muted">{analysis}</p>}
  <label className="grid gap-1">Replay an existing MIDI (animation test, no upload)<input type="file" accept=".mid,.midi,audio/midi" disabled={busy||transport==='playing'} onChange={e=>{const input=e.target.files?.[0];e.target.value='';if(input)void replay(input)}}/></label>
  {result&&<div className="flex gap-2"><StudioButton primary disabled={busy||transport==='playing'} onClick={()=>void open()}>Open in NoteFall</StudioButton><StudioButton disabled={busy} onClick={()=>triggerDownload(result,result.name,30000)}>Download MIDI</StudioButton></div>}
 </div>
}
