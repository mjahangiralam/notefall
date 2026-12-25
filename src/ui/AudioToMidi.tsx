import { useEffect, useRef, useState } from 'react'
import { DEFAULT_TRANSCRIPTION, transcriptionSong, type TranscriptionMode } from '../musicAnalysis/audioTranscription'
import type { NoteEvent } from '../midi/types'
import { serializeMidi } from '../midi/serialize'
import { openProjectFromFile } from '../projects/actions'
import { useStore } from '../store'
const RATE=11025
const MAX_SECONDS=600
type Result={notes:NoteEvent[];name:string}
type WorkerMessage={kind:'progress';progress:number}|{kind:'done';notes:NoteEvent[]}|{kind:'error';message:string}
export function AudioToMidi(){
 const [open,setOpen]=useState(false),[file,setFile]=useState<File|null>(null),[mode,setMode]=useState<TranscriptionMode>('melody')
 const [minDuration,setMinDuration]=useState(DEFAULT_TRANSCRIPTION.minDuration),[sensitivity,setSensitivity]=useState(DEFAULT_TRANSCRIPTION.sensitivity)
 const [busy,setBusy]=useState(false),[progress,setProgress]=useState(0),[status,setStatus]=useState(''),[result,setResult]=useState<Result|null>(null)
 const [loading,setLoading]=useState(false)
 const worker=useRef<Worker|null>(null), generation=useRef(0)
 const transport=useStore(s=>s.transport)
 const cancel=()=>{generation.current++;worker.current?.terminate();worker.current=null;setBusy(false);setStatus('Cancelled')}
 useEffect(()=>()=>{generation.current++;worker.current?.terminate()},[])
 const run=async()=>{
  if(!file||busy)return
  const mine=++generation.current;setBusy(true);setResult(null);setProgress(0);setStatus('Decoding audio…')
  let context:AudioContext|undefined
  try{
   if(file.size>200*1024*1024)throw Error('Choose an audio file smaller than 200 MB.')
   context=new AudioContext();const audio=await context.decodeAudioData(await file.arrayBuffer());await context.close();context=undefined
   if(mine!==generation.current)return
   if(!audio.duration||audio.duration>MAX_SECONDS)throw Error('Choose audio up to 10 minutes long.')
   setStatus('Preparing mono analysis…')
   const offline=new OfflineAudioContext(1,Math.ceil(audio.duration*RATE),RATE)
   const source=offline.createBufferSource();source.buffer=audio;source.connect(offline.destination);source.start(0)
   const mono=await offline.startRendering();if(mine!==generation.current)return
   const pcm=new Float32Array(mono.getChannelData(0))
   const w=new Worker(new URL('../musicAnalysis/audioTranscription.worker.ts',import.meta.url),{type:'module'});worker.current=w
   setStatus('Detecting notes…')
   w.onmessage=(event:MessageEvent<WorkerMessage>)=>{
    if(mine!==generation.current)return
    const message=event.data
    if(message.kind==='progress'){setProgress(message.progress);return}
    w.terminate();worker.current=null;setBusy(false)
    if(message.kind==='error'){setStatus(message.message);return}
    if(message.notes.length===0){setStatus('No reliable notes found. Try a cleaner recording or higher sensitivity.');return}
    setProgress(1);setResult({notes:message.notes,name:file.name.replace(/\.[^.]+$/,'')||'Transcription'});setStatus(message.notes.length+' notes detected. Review and edit the result.')
   }
   w.onerror=()=>{if(mine!==generation.current)return;w.terminate();worker.current=null;setBusy(false);setStatus('Transcription worker failed. Try a shorter recording.')}
   w.postMessage({pcm,rate:RATE,options:{mode,minDuration,sensitivity}},[pcm.buffer])
  }catch(e){if(context)void context.close().catch(()=>{});if(mine===generation.current){setBusy(false);setStatus(e instanceof Error?e.message:'Could not decode this audio file.')}}
 }
 const midiFile=()=>result?new File([serializeMidi(transcriptionSong(result.notes,result.name),{preserveTracks:true})],result.name+'.mid',{type:'audio/midi'}):null
 const download=()=>{const f=midiFile();if(!f)return;const url=URL.createObjectURL(f);const a=document.createElement('a');a.href=url;a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}
 const load=async()=>{const f=midiFile();if(!f)return;setLoading(true);try{const r=await openProjectFromFile(f);if(r.kind==='error')setStatus(r.message);else if(r.kind==='ok'){setStatus('MIDI opened in NoteFall.');setOpen(false)}}catch(e){setStatus(String(e))}finally{setLoading(false)}}
 return <div className="relative">
  <button type="button" className="rounded px-2 py-1 text-xs hover:bg-white/15" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>Audio → MIDI</button>
  {open&&<div role="region" aria-label="Audio to MIDI converter" className="absolute left-0 top-full mt-2 grid w-[min(340px,85vw)] max-h-[65vh] gap-3 overflow-auto rounded-xl border border-white/20 bg-[#111827] p-4 text-xs text-white shadow-xl" onWheel={e=>e.stopPropagation()} onPointerDown={e=>e.stopPropagation()}>
   <div className="flex items-center justify-between"><strong className="text-sm">Audio to MIDI</strong><button type="button" onClick={()=>setOpen(false)} aria-label="Close converter">✕</button></div>
   <p className="text-white/75">Local transcription. Melody mode works best with isolated voice or instruments; chord mode is experimental, not full orchestra separation. Your audio stays on this device.</p>
   <label className="grid gap-1">MP3, WAV, M4A, OGG, FLAC (browser-supported)<input aria-label="Audio file" type="file" accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac,.aac,.aiff" disabled={busy} className="w-full" onChange={e=>{setFile(e.target.files?.[0]??null);setResult(null);setStatus('')}}/></label>
   <label className="grid gap-1">Detection mode<select className="rounded bg-slate-700 p-2" value={mode} disabled={busy} onChange={e=>{setMode(e.target.value as TranscriptionMode);setResult(null)}}><option value="melody">Single melody (recommended)</option><option value="chords">Multiple pitches / chords (experimental)</option></select></label>
   <label>Sensitivity: {Math.round(sensitivity*100)}%<input type="range" className="w-full" min="0" max="1" step=".05" value={sensitivity} disabled={busy} onChange={e=>{setSensitivity(Number(e.target.value));setResult(null)}}/></label>
   <label>Minimum note length: {Math.round(minDuration*1000)} ms<input type="range" className="w-full" min=".05" max=".5" step=".025" value={minDuration} disabled={busy} onChange={e=>{setMinDuration(Number(e.target.value));setResult(null)}}/></label>
   {busy?<><progress className="w-full" value={progress} max="1"/><button type="button" className="rounded bg-slate-700 p-2" onClick={cancel}>Cancel conversion</button></>:<button type="button" disabled={!file||loading} className="rounded bg-sky-600 p-2 font-semibold disabled:opacity-40" onClick={()=>void run()}>Convert audio</button>}
   {status&&<p role="status">{status}</p>}
   {result&&<div className="grid gap-2"><button type="button" className="rounded bg-sky-600 p-2" disabled={loading||transport==='playing'} onClick={()=>void load()}>Open editable MIDI in NoteFall</button><button type="button" className="rounded border border-white/30 p-2" onClick={download}>Download .mid</button></div>}
  </div>}
 </div>
}
