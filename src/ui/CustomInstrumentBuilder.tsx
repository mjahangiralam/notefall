import {useState} from 'react'
import {StudioButton,StudioSwitch} from './StudioControls'
import {createSampleFont} from '../audio/soundfont/createSampleFont'
import {useSoundfont} from '../audio/soundfont/store'
import {realtimeAudioContext} from '../audio/startContext'
import {useStore} from '../store'
import {triggerDownload} from '../export/download'
export function CustomInstrumentBuilder({disabled}:{disabled:boolean}){
 const [open,setOpen]=useState(false),[file,setFile]=useState<File|null>(null),[name,setName]=useState('My instrument'),[root,setRoot]=useState(60),[loop,setLoop]=useState(false),[status,setStatus]=useState(''),[busy,setBusy]=useState(false),[font,setFont]=useState<ArrayBuffer|null>(null)
 const create=async()=>{
  if(!file||busy)return;setBusy(true);setFont(null)
  try{
   if(file.size>30_000_000)throw Error('Choose a recording smaller than 30 MB.')
   const ctx=realtimeAudioContext();const audio=await ctx.decodeAudioData(await file.arrayBuffer())
   const length=Math.min(audio.length,Math.floor(audio.sampleRate*12)),mono=new Float32Array(length)
   for(let c=0;c<audio.numberOfChannels;c++){const channel=audio.getChannelData(c);for(let i=0;i<length;i++)mono[i]+=channel[i]/audio.numberOfChannels}
   const data=createSampleFont(mono,audio.sampleRate,root,name,loop);setFont(data);setStatus('SoundFont created. Download it or replace the active instrument bank.'+(audio.duration>12?' First 12 seconds used.':''))
  }catch(e){setStatus(String(e))}finally{setBusy(false)}
 }
 return <div className="grid gap-2 rounded-field border border-glass-edge p-3"><StudioButton onClick={()=>setOpen(v=>!v)} disabled={disabled}>Custom instrument creator {open?'▴':'▾'}</StudioButton>{open&&<>
 <p className="text-caption text-ink-muted">Use your own or licensed single-note recording. A single sample is pitch-shifted across the keyboard. Looping can click unless the source has a clean steady tone.</p>
 <input aria-label="Instrument sample" type="file" accept="audio/*,.wav,.mp3,.ogg" disabled={disabled||busy} onChange={e=>{setFile(e.target.files?.[0]??null);setFont(null)}}/>
 <label>Name <input aria-label="Instrument name" className="bg-canvas rounded-field p-1" value={name} maxLength={19} onChange={e=>{setName(e.target.value);setFont(null)}}/></label>
 <label>Original MIDI pitch (C4 = 60) <input aria-label="Original MIDI pitch" type="number" min={0} max={127} value={root} onChange={e=>{setRoot(Math.max(0,Math.min(127,Number(e.target.value))));setFont(null)}} className="w-20 bg-canvas rounded-field p-1"/></label>
 <StudioSwitch label="Loop sample while held" selected={loop} onChange={v=>{setLoop(v);setFont(null)}}/>
 <StudioButton primary disabled={!file||disabled||busy} onClick={()=>void create()}>{busy?'Building…':'Build SoundFont'}</StudioButton>
 {font&&<div className="flex flex-wrap gap-2"><StudioButton onClick={()=>triggerDownload(new Blob([font],{type:'application/octet-stream'}),(name||'custom')+'.sf2',30000)}>Download SF2</StudioButton><StudioButton disabled={disabled||busy} onClick={()=>{if(!window.confirm('Replace the active imported SoundFont with this instrument?'))return;setBusy(true);void useSoundfont.getState().setFromFile(new File([font],(name||'custom')+'.sf2')).then(()=>{useStore.getState().updateSettings({soundfontActive:true,multiInstrument:false});setStatus('Custom instrument loaded.')}).catch(e=>setStatus(String(e))).finally(()=>setBusy(false))}}>Load instrument</StudioButton></div>}
 {status&&<p role="status">{status}</p>}
 </>}</div>
}
