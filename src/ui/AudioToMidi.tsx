import { Dialog, Progress, Button, SegmentedControl } from './kit'
import { MicrophoneToMidi } from './MicrophoneToMidi'
import {StemToMidi} from './StemToMidi'
import {MuscriptorToMidi} from './MuscriptorToMidi'
import { StudioRange, StudioSelect, StudioButton } from './StudioControls'
import { useEffect, useRef, useState } from 'react'
import { DEFAULT_TRANSCRIPTION, transcriptionSong, type TranscriptionMode } from '../musicAnalysis/audioTranscription'
import type { NoteEvent } from '../midi/types'
import type {CleanupMode} from '../musicAnalysis/transcriptionCleanup'
import { serializeMidi } from '../midi/serialize'
import { openProjectFromFile } from '../projects/actions'
import { useStore } from '../store'
const MAX_SECONDS=600
type Result={notes:NoteEvent[];name:string}
type WorkerMessage={kind:'status';message:string}|{kind:'progress';progress:number}|{kind:'done';notes:NoteEvent[];detected:number}|{kind:'error';message:string}
export function AudioToMidi(){
 const [open,setOpen]=useState(false),[file,setFile]=useState<File|null>(null),[mode,setMode]=useState<TranscriptionMode>('neural')
 const [source,setSource]=useState<'file'|'mic'|'stems'|'muscriptor'>('file'),[micBusy,setMicBusy]=useState(false)
 const [cleanup,setCleanup]=useState<CleanupMode>('balanced')
 const [inputBand,setInputBand]=useState('mix')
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
   const rate=mode==='neural'?22050:11025
   const offline=new OfflineAudioContext(1,Math.ceil(audio.duration*rate),rate)
   const source=offline.createBufferSource();source.buffer=audio
   if(inputBand==='side'||inputBand==='mid'){
    if(audio.numberOfChannels<2)throw Error('Stereo isolation needs a stereo recording.')
    const split=offline.createChannelSplitter(2),left=offline.createGain(),right=offline.createGain();left.gain.value=.5;right.gain.value=inputBand==='side'?-.5:.5;source.connect(split);split.connect(left,0);split.connect(right,1);left.connect(offline.destination);right.connect(offline.destination)
   }else if(inputBand==='bass'||inputBand==='lead'){
    const filter=offline.createBiquadFilter();filter.type=inputBand==='bass'?'lowpass':'bandpass';filter.frequency.value=inputBand==='bass'?250:900;filter.Q.value=inputBand==='bass'?.707:.55;source.connect(filter);filter.connect(offline.destination)
   }else source.connect(offline.destination)
   source.start(0)
   const mono=await offline.startRendering();if(mine!==generation.current)return
   const pcm=new Float32Array(mono.getChannelData(0))
   const w=new Worker(new URL('../musicAnalysis/audioTranscription.worker.ts',import.meta.url),{type:'module'});worker.current=w
   setStatus('Detecting notes…')
   w.onmessage=(event:MessageEvent<WorkerMessage>)=>{
    if(mine!==generation.current)return
    const message=event.data
    if(message.kind==='status'){setStatus(message.message);return}
    if(message.kind==='progress'){setProgress(message.progress);return}
    w.terminate();worker.current=null;setBusy(false)
    if(message.kind==='error'){setStatus(message.message);return}
    if(message.notes.length===0){setStatus('No reliable notes found. Try a cleaner recording or higher sensitivity.');return}
    setProgress(1);setResult({notes:message.notes,name:file.name.replace(/\.[^.]+$/,'')||'Transcription'});setStatus(message.notes.length+' notes retained'+(message.detected>message.notes.length?' · '+(message.detected-message.notes.length)+' fragments joined or filtered':'')+'. Review and edit the result.')
   }
   w.onerror=()=>{if(mine!==generation.current)return;w.terminate();worker.current=null;setBusy(false);setStatus('Transcription worker failed. Try a shorter recording.')}
   w.postMessage({pcm,rate,options:{mode,minDuration,sensitivity,cleanup}},[pcm.buffer])
  }catch(e){if(context)void context.close().catch(()=>{});if(mine===generation.current){setBusy(false);setStatus(e instanceof Error?e.message:'Could not decode this audio file.')}}
 }
 const midiFile=()=>result?new File([serializeMidi(transcriptionSong(result.notes,result.name),{preserveTracks:true})],result.name+'.mid',{type:'audio/midi'}):null
 const download=()=>{const f=midiFile();if(!f)return;const url=URL.createObjectURL(f);const a=document.createElement('a');a.href=url;a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}
 const load=async()=>{const f=midiFile();if(!f)return;setLoading(true);try{const r=await openProjectFromFile(f);if(r.kind==='error')setStatus(r.message);else if(r.kind==='ok'){setStatus('MIDI opened in NoteFall.');setOpen(false)}}catch(e){setStatus(String(e))}finally{setLoading(false)}}
 return <>
  <Button size="sm" aria-expanded={open} onPress={()=>setOpen(true)}>Audio → MIDI</Button>
  <Dialog title="Audio to MIDI" isOpen={open} onOpenChange={setOpen} width={source==='muscriptor'?820:460} dismissable={!busy&&!loading&&!micBusy} actions={<StudioButton disabled={busy||loading||micBusy} onClick={()=>setOpen(false)}>Close</StudioButton>}>
   <div className="grid gap-3">
   <SegmentedControl aria-label="Audio source" value={source} onChange={v=>{if(!busy&&!loading&&!micBusy)setSource(v)}} options={[{value:'file',label:'Audio file'},{value:'stems',label:'High Accuracy'},{value:'muscriptor',label:'MuScriptor'},{value:'mic',label:'Live microphone'}]}/>
   {source==='mic'?<MicrophoneToMidi onBusyChange={setMicBusy} onOpened={()=>setOpen(false)}/>:source==='stems'?<StemToMidi onBusyChange={setMicBusy} onOpened={()=>setOpen(false)}/>:source==='muscriptor'?<MuscriptorToMidi onBusyChange={setMicBusy} onOpened={()=>setOpen(false)}/>:<>
   <p className="text-ink-muted">Neural transcription uses Spotify Basic Pitch for overlapping pitches, chord recognition and note onsets. Fast melody and spectral modes work without the neural model. Audio stays on this device; a full orchestral mix is not automatically separated into instruments.</p>
   <label className="grid gap-1">MP3, WAV, M4A, OGG, FLAC (browser-supported)<input aria-label="Audio file" type="file" accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac,.aac,.aiff" disabled={busy} className="w-full rounded-field bg-fill-field text-ink file:mr-2 file:rounded-field file:border-0 file:bg-fill-selected file:px-3 file:py-2 file:text-ink" onChange={e=>{setFile(e.target.files?.[0]??null);setResult(null);setStatus('')}}/></label>
   <StudioSelect label="Input isolation" value={inputBand} disabled={busy} onChange={v=>{setInputBand(v);setResult(null)}} options={[{value:'mix',label:'Full mix'},{value:'mid',label:'Stereo center (estimate)'},{value:'side',label:'Stereo sides (estimate)'},{value:'bass',label:'Bass frequency band'},{value:'lead',label:'Midrange frequency band'}]}/><p className="text-ink-muted">Isolation uses stereo and frequency filters, not AI source separation.</p>
   <div className="grid gap-1"><span className="text-ink-muted">Detection mode</span><StudioSelect label="Detection mode" value={mode} disabled={busy} onChange={v=>{setMode(v as TranscriptionMode);setResult(null)}} options={[{value:'neural',label:'Neural polyphonic (recommended)'},{value:'melody',label:'Fast single melody'},{value:'chords',label:'Fast spectral chords (experimental)'}]}/></div>
   <StudioSelect label="Note continuity" value={cleanup} disabled={busy} onChange={v=>{setCleanup(v as CleanupMode);setResult(null)}} options={[{value:'balanced',label:'Balanced · reduce stuttering (recommended)'},{value:'sustain',label:'Sustained instruments / singing · stronger smoothing'},{value:'raw',label:'Minimal cleanup · fast repeated notes'}]}/>
   <p className="text-caption text-ink-muted">Joins short detection gaps only if the source pitch continues without a fresh attack. Stronger smoothing may join subtle re-attacks.</p>
   <StudioRange label="Sensitivity" display={Math.round(sensitivity*100)+'%'} min={0} max={1} step={.05} value={sensitivity} disabled={busy} onChange={v=>{setSensitivity(v);setResult(null)}}/>
   <StudioRange label="Minimum note length" display={Math.round(minDuration*1000)+' ms'} min={.05} max={.5} step={.025} value={minDuration} disabled={busy} onChange={v=>{setMinDuration(v);setResult(null)}}/>
   {busy?<><Progress label="Conversion progress" value={progress}/><StudioButton type="button"  onClick={cancel}>Cancel conversion</StudioButton></>:<StudioButton type="button" disabled={!file||loading} primary onClick={()=>void run()}>Convert audio</StudioButton>}
   {status&&<p role="status">{status}</p>}
   {mode==='neural'&&<p className="text-ink-muted">First use loads the neural runtime and model. CPU processing may be slower on long recordings. <a href="/neural-transcription/LICENSE.txt" target="_blank" rel="noreferrer" className="underline">Basic Pitch license</a>.</p>}
   {result&&<div className="grid gap-2"><div className="rounded-field border border-glass-edge p-2 text-ink-muted">{result.notes.length} editable notes · {result.notes.reduce((m,n)=>Math.max(m,n.time+n.duration),0).toFixed(1)} s · MIDI pitch {result.notes.reduce((m,n)=>Math.min(m,n.midi),127)}–{result.notes.reduce((m,n)=>Math.max(m,n.midi),0)}</div><StudioButton type="button" primary disabled={loading||transport==='playing'} onClick={()=>void load()}>Open editable MIDI in NoteFall</StudioButton><StudioButton type="button"  onClick={download}>Download .mid</StudioButton></div>}
  </>}
  </div></Dialog>
 </>
}
