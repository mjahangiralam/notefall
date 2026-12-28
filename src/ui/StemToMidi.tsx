import {useEffect,useRef,useState} from 'react'
import {StudioButton,StudioRange,StudioSelect,StudioSwitch} from './StudioControls'
import {Progress} from './kit'
import {inferStemRole,validateStemRoles,STEM_ROLES,STEM_META,buildStemSong,arrangeStemSong,type StemRole,type StemResult,type Difficulty} from '../musicAnalysis/stemTranscription'
import type {CleanupMode} from '../musicAnalysis/transcriptionCleanup'
import type {NoteEvent} from '../midi/types'
import {serializeMidi} from '../midi/serialize'
import {openProjectFromFile} from '../projects/actions'
import {triggerDownload,defaultExportFileName} from '../export/download'
import {useStore} from '../store'
import {DEMUCS_PAGE,HOSTED_LIMIT,separateHosted} from '../musicAnalysis/hostedDemucs'
type Input={file:File;role:StemRole}
type Message={kind:'progress';progress:number}|{kind:'status';message:string}|{kind:'done';notes:NoteEvent[];detected:number}|{kind:'error';message:string}
const LIMIT=200*1024*1024,MAX_SECONDS=600
export function StemToMidi({onBusyChange,onOpened}:{onBusyChange:(busy:boolean)=>void;onOpened:()=>void}){
 const [inputs,setInputs]=useState<Input[]>([]),[title,setTitle]=useState('Separated song'),[status,setStatus]=useState(''),[progress,setProgress]=useState(0),[busy,setBusy]=useState(false),[loading,setLoading]=useState(false)
 const [cleanup,setCleanup]=useState<CleanupMode>('balanced'),[sensitivity,setSensitivity]=useState(.5),[minimum,setMinimum]=useState(.075),[mono,setMono]=useState(true),[drums,setDrums]=useState(false)
 const [results,setResults]=useState<StemResult[]>([]),[difficulty,setDifficulty]=useState<Difficulty>('original')
 const [method,setMethod]=useState<'hosted'|'manual'>('hosted'),[original,setOriginal]=useState<File|null>(null),[consent,setConsent]=useState(false)
 const hostedAbort=useRef<AbortController|null>(null)
 const generation=useRef(0),worker=useRef<Worker|null>(null),cancelPending=useRef<(()=>void)|null>(null),context=useRef<AudioContext|null>(null)
 const transport=useStore(s=>s.transport)
 const abort=()=>{generation.current++;hostedAbort.current?.abort();hostedAbort.current=null;cancelPending.current?.();cancelPending.current=null;worker.current?.terminate();worker.current=null;if(context.current){void context.current.close().catch(()=>{});context.current=null}}
 useEffect(()=>()=>{abort()},[])
 const cancel=()=>{abort();setBusy(false);onBusyChange(false);setStatus('Cancelled. No partial result exported.')}
 const choose=(files:FileList|null)=>{
  if(!files)return
  const all=Array.from(files).slice(0,7),used=new Set<StemRole>()
  const next=all.map(file=>{const role=inferStemRole(file.name)??STEM_ROLES.find(r=>!used.has(r))??'other';used.add(role);return {file,role}})
  setInputs(next);setResults([]);setStatus(all.length?'Assign each file to its source stem.':'')
 }
 const enabled=inputs.filter(i=>i.role!=='drums'||drums)
 const validation=validateStemRoles(enabled.map(i=>i.role))
 const run=async()=>{
  if(busy||loading||(method==='manual'?!!validation:!original||!consent))return
  const mine=++generation.current;setBusy(true);onBusyChange(true);setResults([]);setProgress(0)
  const collected:StemResult[]=[]
  try{
   let selected=enabled
   if(method==='hosted'){
    if(!original||!consent)throw Error('Choose audio and confirm the external upload.')
    if(original.size>HOSTED_LIMIT)throw Error('The hosted mode accepts audio files up to 50 MiB.')
    const controller=new AbortController();hostedAbort.current=controller
    const timeout=setTimeout(()=>controller.abort(),10*60*1000)
    try{selected=await separateHosted(original,controller.signal,s=>{if(mine===generation.current)setStatus(s)})}
    catch(e){if(controller.signal.aborted)throw Error('Separation was cancelled or exceeded the 10-minute request limit.');throw e}
    finally{clearTimeout(timeout);if(hostedAbort.current===controller)hostedAbort.current=null}
    if(mine!==generation.current)return
    setInputs(selected);setStatus('Stems received. Transcribing locally…')
   }
   for(let i=0;i<selected.length;i++){
    const item=selected[i];if(mine!==generation.current)return
    if(item.file.size>LIMIT)throw Error(item.file.name+' exceeds 200 MB.')
    setStatus('Decoding '+item.role+' ('+(i+1)+'/'+selected.length+')…')
    const ctx=new AudioContext();context.current=ctx
    let audio:AudioBuffer
    try{audio=await ctx.decodeAudioData(await item.file.arrayBuffer())}finally{if(ctx.state!=='closed')await ctx.close().catch(()=>{});if(context.current===ctx)context.current=null}
    if(mine!==generation.current)return
    if(!audio.duration||audio.duration>MAX_SECONDS)throw Error('Use aligned stems up to 10 minutes.')
    if(collected.length&&Math.abs(audio.duration-collected[0].duration)>.25)throw Error('Stem lengths differ by more than 250 ms. Use stems separated from the same original audio.')
    const rate=22050,offline=new OfflineAudioContext(1,Math.ceil(audio.duration*rate),rate),source=offline.createBufferSource()
    source.buffer=audio;source.connect(offline.destination);source.start()
    const rendered=await offline.startRendering()
    if(mine!==generation.current)return
    const pcm=new Float32Array(rendered.getChannelData(0))
    const result=await new Promise<{notes:NoteEvent[];detected:number}>((resolve,reject)=>{
     const w=new Worker(new URL('../musicAnalysis/stemTranscription.worker.ts',import.meta.url),{type:'module'});worker.current=w
     const finish=()=>{w.terminate();if(worker.current===w)worker.current=null;cancelPending.current=null}
     cancelPending.current=()=>{finish();reject(Error('Cancelled'))}
     w.onmessage=(e:MessageEvent<Message>)=>{const m=e.data;if(mine!==generation.current)return
      if(m.kind==='progress'){setProgress((i+Math.max(0,Math.min(1,m.progress)))/selected.length);return}
      if(m.kind==='status'){setStatus(item.role+' ('+(i+1)+'/'+selected.length+') · '+m.message);return}
      finish();if(m.kind==='error')reject(Error(item.role+': '+m.message));else resolve(m)
     }
     w.onerror=()=>{finish();reject(Error('Stem worker failed: '+item.role))}
     w.postMessage({pcm,rate,role:item.role,minDuration:minimum,sensitivity,cleanup,mono:mono&&(item.role==='vocals'||item.role==='bass')},[pcm.buffer])
    })
    if(mine!==generation.current)return
    collected.push({role:item.role,duration:audio.duration,...result});setProgress((i+1)/selected.length)
   }
   if(!collected.some(r=>r.notes.length))throw Error('No reliable notes found in the selected stems.')
   setResults(collected);setStatus('Completed '+collected.length+' stems. Review the tracks and select an output.')
  }catch(e){if(mine===generation.current)setStatus(String(e))}
  finally{if(mine===generation.current){setBusy(false);onBusyChange(false)}}
 }
 const output=()=>arrangeStemSong(buildStemSong(results,title.trim()||'Separated song'),results,difficulty)
 const download=()=>{try{const song=output();if(!song.notes.length)throw Error('No notes in this arrangement. Choose original or another difficulty.');triggerDownload(new Blob([serializeMidi(song,{preserveTracks:true})],{type:'audio/midi'}),defaultExportFileName(song.name,'mid'),30000)}catch(e){setStatus(String(e))}}
 const load=async()=>{setLoading(true);onBusyChange(true);try{const song=output();if(!song.notes.length)throw Error('No notes in this arrangement. Choose original or another difficulty.');const f=new File([serializeMidi(song,{preserveTracks:true})],defaultExportFileName(song.name,'mid'),{type:'audio/midi'});const r=await openProjectFromFile(f);if(r.kind==='ok'){useStore.getState().updateSettings({multiInstrument:difficulty==='original'});onOpened()}else if(r.kind==='error')setStatus(r.message)}catch(e){setStatus(String(e))}finally{setLoading(false);onBusyChange(false)}}
 const disabled=busy||loading
 const preview=results.length?output():null
 return <div className="grid gap-3">
  <div className="rounded-field border border-glass-edge p-3 grid gap-2"><strong>High Accuracy · Demucs + Basic Pitch</strong><StudioSelect label="Separation method" value={method} disabled={disabled} onChange={v=>{setMethod(v==='hosted'?'hosted':'manual');setResults([]);setStatus('');setConsent(false)}} options={[{value:'hosted',label:'Automatic · Hugging Face (free public demo)'},{value:'manual',label:'Import separated stems · private / offline separation'}]}/>
 {method==='hosted'?<><p>Upload one song. The public <a className="underline" href={DEMUCS_PAGE} target="_blank" rel="noreferrer">Hugging Face Demucs Space</a> separates vocals and instrumental audio. Basic Pitch then transcribes both on this device. No Python installation required.</p>
 <label className="grid gap-1">Audio file (up to 50 MiB)<input aria-label="Original audio" type="file" accept="audio/*,.wav,.mp3,.m4a,.flac,.ogg,.aac,.aiff" disabled={disabled} onChange={e=>{const file=e.target.files?.[0]??null;setOriginal(file);setConsent(false);setInputs([]);setResults([]);setStatus('');if(file)setTitle(file.name.replace(/\.[^.]+$/,''))}}/></label>
 <label className="flex items-start gap-2"><input type="checkbox" checked={consent} disabled={disabled||!original} onChange={e=>setConsent(e.target.checked)}/><span>I agree to send this audio to the third-party public Space for processing. Use only audio you have permission to share; avoid private recordings or identifiable voices. The provider may retain uploads or outputs. <a className="underline" href="https://huggingface.co/privacy" target="_blank" rel="noreferrer">Privacy policy</a>.</span></label>
 <p className="text-caption text-ink-muted">Experimental public endpoint. Free GPU quotas, queues and downtime apply; no paid API key or automatic retry. Cancel stops NoteFall waiting, but may not stop work already submitted to the provider.</p></>:<><p>Import aligned stems directly. No audio is uploaded. Four- and six-source Demucs outputs are supported.</p><a className="underline" href="/tools/notefall-separate.py" download>Optional local Demucs helper (.py)</a><a className="underline" href="/tools/notefall-demucs-guide.txt" target="_blank" rel="noreferrer">Setup instructions</a></>}</div>
  <label className="grid gap-1">Song name<input className="rounded-field bg-fill-field p-2" value={title} onChange={e=>setTitle(e.target.value)} disabled={disabled} maxLength={100}/></label>
  {method==='manual'&&<><label className="grid gap-1">Choose aligned stems (up to seven files)<input aria-label="Choose separated stems" type="file" multiple accept="audio/*,.wav,.flac,.mp3,.m4a,.ogg" disabled={disabled} onChange={e=>choose(e.target.files)}/></label>
  {inputs.map((s,i)=><div key={i} className="grid gap-1 rounded-field border border-glass-edge p-2"><span className="break-all text-caption">{s.file.name} · {(s.file.size/1048576).toFixed(1)} MB</span><StudioSelect label={'Stem role '+(i+1)} value={s.role} options={STEM_ROLES.map(r=>({value:r,label:STEM_META[r].label}))} disabled={disabled} onChange={v=>{setInputs(prev=>prev.map((p,j)=>j===i?{...p,role:v as StemRole}:p));setResults([])}}/><StudioButton disabled={disabled} onClick={()=>{setInputs(prev=>prev.filter((_,j)=>j!==i));setResults([])}}>Remove</StudioButton></div>)}
  <StudioSwitch label="Include estimated kick, snare and hi-hat (experimental)" selected={drums} disabled={disabled} onChange={v=>{setDrums(v);setResults([])}}/>
  </>}
  {method==='hosted'&&inputs.length>0&&<p className="text-caption">Received {inputs.length} stems. Switch to manual mode to reuse them without uploading again.</p>}
  <StudioSwitch label="Extract a single vocal and bass melody" selected={mono} disabled={disabled} onChange={v=>{setMono(v);setResults([])}}/>
  <StudioSelect label="Note continuity" value={cleanup} disabled={disabled} onChange={v=>{setCleanup(v as CleanupMode);setResults([])}} options={[{value:'balanced',label:'Balanced · preserve attacks'},{value:'raw',label:'Minimal cleanup · repeated notes'},{value:'sustain',label:'Sustained · stronger smoothing'}]}/>
  <StudioRange label="Sensitivity" min={0} max={1} step={.05} value={sensitivity} display={Math.round(sensitivity*100)+'%'} disabled={disabled} onChange={v=>{setSensitivity(v);setResults([])}}/>
  <StudioRange label="Minimum note length" min={.05} max={.3} step={.025} value={minimum} display={Math.round(minimum*1000)+' ms'} disabled={disabled} onChange={v=>{setMinimum(v);setResults([])}}/>
  {method==='manual'&&inputs.length>0&&validation&&<p role="alert">{validation}</p>}
  {busy?<><Progress label="All stems" value={progress}/><StudioButton onClick={cancel}>Cancel</StudioButton></>:<StudioButton primary disabled={disabled||(method==='manual'?!!validation:!original||!consent)} onClick={()=>void run()}>{method==='hosted'?'Separate and transcribe':'Transcribe stems'}</StudioButton>}
  {status&&<p role="status">{status}</p>}
  {results.length>0&&<div className="grid gap-2 rounded-field border border-glass-edge p-2"><strong>Transcribed tracks</strong>{results.map(r=><div key={r.role} className="flex justify-between gap-2 text-caption"><span>{STEM_META[r.role].label}</span><span>{r.notes.length} notes</span></div>)}
   <StudioSelect label="Output arrangement" value={difficulty} disabled={loading} onChange={v=>setDifficulty(v as Difficulty)} options={[{value:'original',label:'Original · separate instrument tracks'},{value:'easy',label:'Easy · single piano melody'},{value:'medium',label:'Medium · melody + bass'},{value:'hard',label:'Hard · up to 4 keys'},{value:'impossible',label:'Impossible · all detected pitched notes'}]}/>
   <p className="text-caption text-ink-muted">{preview?.notes.length??0} output notes. Piano reductions omit drums and may simplify or collapse simultaneous unisons; they do not correct undetected notes.</p><StudioButton primary disabled={loading||transport==='playing'||!preview?.notes.length} onClick={()=>void load()}>Open editable MIDI</StudioButton><StudioButton disabled={loading||!preview?.notes.length} onClick={download}>Download MIDI</StudioButton></div>}
  <p className="text-caption text-ink-muted">Separation and pitch detection remain estimates. The other/instrumental stem can contain multiple instruments; its assigned piano timbre is an approximation. Do not trim or offset individual stems before import. Audio must be aligned at time zero.</p>
 </div>
}
