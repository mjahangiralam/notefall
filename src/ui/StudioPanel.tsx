import {useEffect,useMemo,useRef,useState} from 'react'
import {useStore} from '../store'
import {useSoundfont} from '../audio/soundfont/store'
import {currentPianoSource} from '../audio/soundfont/sync'
import {gmProgramName} from '../audio/localGM'
import {trackMix,type TrackMix} from '../audio/trackMixer'
import {analyzeSong} from '../musicAnalysis/analyzeSong'
import {recognizeChords,addAccompaniment} from '../musicAnalysis/harmony'
import {cinematicPins,type DirectorStyle} from '../musicAnalysis/cinematicDirector'
import {scoreMusicXml} from '../scene/musicXml'
import {songExpressionAt} from '../midi/expressionMap'
import {renderStemZip,wavBytes} from '../export/studioExport'
import {renderSongAudio,type UserAudioTrack} from '../export/renderAudio'
import {audioConfigFor,computeVideoBitrateKbps,exportSongToVideo,videoSize,type VideoResolutionId,type VideoFps} from '../export/exportVideo'
import {VIDEO_CODECS} from '../export/codec/codecs'
import {videoEncoderConfig} from '../export/codec/video'
import type {VideoCodec} from '../export/codec/types'
import {triggerDownload,defaultExportFileName} from '../export/download'
import {useUserAudio} from '../audio/userAudio'
import {isExporting} from '../scene/previewQuality'
type Job={id:number;kind:'mix'|'stems'|'video';resolution:VideoResolutionId;fps:VideoFps;codec:VideoCodec;state:'queued'|'running'|'done'|'failed'|'cancelled';message?:string}
const ctl='rounded border border-white/20 bg-slate-800 p-1.5 text-xs text-white'
const btn='rounded bg-sky-700 px-3 py-1.5 text-xs font-semibold disabled:opacity-40'
const MAX_QUEUE=12
export function StudioPanel(){
 const [open,setOpen]=useState(false),[tab,setTab]=useState<'mix'|'director'|'music'|'export'>('mix')
 const song=useStore(s=>s.song),settings=useStore(s=>s.settings),transport=useStore(s=>s.transport),loadStatus=useStore(s=>s.loadStatus.state)
 const file=useSoundfont(s=>s.file)
 const [style,setStyle]=useState<DirectorStyle>('concert'),[resolution,setResolution]=useState<VideoResolutionId>('1080p'),[fps,setFps]=useState<VideoFps>(60),[codec,setCodec]=useState<VideoCodec>('h264')
 const [jobs,setJobs]=useState<Job[]>([]),[running,setRunning]=useState(false),[status,setStatus]=useState(''),[support,setSupport]=useState('')
 const nextId=useRef(1),abort=useRef<AbortController|null>(null)
 useEffect(()=>()=>abort.current?.abort(),[])
 const chords=useMemo(()=>song&&open&&tab==='music'?recognizeChords(song):[],[song,open,tab])
 const analysis=useMemo(()=>song&&open&&tab==='music'?analyzeSong(song):null,[song,open,tab])
 const stopped=transport!=='playing'&&loadStatus!=='loading'&&!running
 const commit=(patch:Partial<typeof settings>)=>{const s=useStore.getState();s.beginSettingsEdit();try{s.updateSettings(patch)}finally{s.endSettingsEdit()}}
 const changeMix=(track:number,patch:Partial<TrackMix>)=>{const s=useStore.getState();commit({trackMixer:{...s.settings.trackMixer,[String(track)]:{...trackMix(s.settings.trackMixer,track),...patch}}})}
 const setJob=(id:number,patch:Partial<Job>)=>setJobs(prev=>prev.map(j=>j.id===id?{...j,...patch}:j))
 const addJob=(kind:Job['kind'])=>{if(jobs.length>=MAX_QUEUE)return;setJobs(prev=>[...prev,{id:nextId.current++,kind,resolution,fps,codec,state:'queued'}])}
 const probe=async()=>{setSupport('Checking encoder…');try{if(typeof VideoEncoder==='undefined')throw Error('WebCodecs is not available');const {width,height}=videoSize('4k',settings.videoAspect);const r=await VideoEncoder.isConfigSupported(videoEncoderConfig(codec,width,height,60,computeVideoBitrateKbps('4k',60,'high',settings.videoAspect)));setSupport(r.supported?'4K60 video encoder supported on this browser. Actual render still required.':'This browser does not support the selected 4K60 encoder. Try another codec.')}catch(e){setSupport(String(e))}}
 const run=async()=>{
  const s=useStore.getState();if(!s.song||running||isExporting()||s.transport==='playing')return
  const snapshot=s.song,config=s.settings,source=currentPianoSource(),queue=jobs.filter(j=>j.state==='queued')
  const buffer=useUserAudio.getState().buffer
  const userAudio:UserAudioTrack|null=buffer?{buffer,offsetSec:config.userAudioOffsetSec,volume:config.userAudioVolume,trimStartSec:config.userAudioTrimStartSec,trimEndSec:config.userAudioTrimEndSec}:null
  const controller=new AbortController();abort.current=controller;setRunning(true);setStatus('')
  try{for(const job of queue){
   if(controller.signal.aborted)break
   if(useStore.getState().song!==snapshot||useStore.getState().settings!==config){setStatus('Project changed. Remaining jobs left queued.');break}
   setJob(job.id,{state:'running'});setStatus('Rendering '+job.kind)
   try{
    if(job.kind==='stems'){const data=await renderStemZip(snapshot,config,source,controller.signal,setStatus,userAudio);if(!controller.signal.aborted)triggerDownload(new Blob([data],{type:'application/zip'}),defaultExportFileName(snapshot.name,'stems.zip'),30000)}
    else if(job.kind==='mix'){const audio=await renderSongAudio(snapshot,config,48000,p=>{if(p.phase==='rendering')setStatus('Audio '+Math.round(p.progress*100)+'%')},controller.signal,userAudio,source);if(!controller.signal.aborted)triggerDownload(new Blob([wavBytes(audio)],{type:'audio/wav'}),defaultExportFileName(snapshot.name,'wav'),30000)}
    else {const {width,height}=videoSize(job.resolution,config.videoAspect),audio=await audioConfigFor(job.codec);const result=await exportSongToVideo(snapshot,config,{codec:job.codec,width,height,fps:job.fps,videoBitrateKbps:computeVideoBitrateKbps(job.resolution,job.fps,'high',config.videoAspect),audio,userAudio,pianoSource:source,signal:controller.signal,fileName:defaultExportFileName(snapshot.name,job.resolution+'-'+job.fps+'.'+VIDEO_CODECS[job.codec].config.ext),onProgress:p=>setStatus(p.phase==='rendering'?'Video '+Math.round(p.progress*100)+'%':p.phase)});if(result.kind!=='ok')throw Error(result.kind==='error'?result.message:result.kind)}
    setJob(job.id,{state:controller.signal.aborted?'cancelled':'done'})
   }catch(e){setJob(job.id,{state:controller.signal.aborted?'cancelled':'failed',message:String(e)})}
  }}finally{abort.current=null;setRunning(false);setStatus(controller.signal.aborted?'Queue cancelled.':'Queue stopped. Review job results.')}
 }
 return <div className="relative"><button type="button" className="rounded px-2 py-1 text-xs hover:bg-white/15" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>Studio</button>
 {open&&<section aria-label="NoteFall Studio" className="absolute left-0 top-full mt-2 grid max-h-[70vh] w-[min(520px,90vw)] gap-3 overflow-auto rounded-xl border border-white/20 bg-[#111827] p-4 text-xs text-white shadow-xl" onWheel={e=>e.stopPropagation()} onPointerDown={e=>e.stopPropagation()}>
 <div className="flex items-center justify-between"><strong className="text-sm">NoteFall Studio</strong><button aria-label="Close Studio" onClick={()=>setOpen(false)}>✕</button></div>
 <div className="flex flex-wrap gap-1">{(['mix','director','music','export'] as const).map(t=><button key={t} className={ctl+(tab===t?' bg-sky-700':'')} onClick={()=>setTab(t)}>{({mix:'Mixer',director:'Director',music:'Music & Score',export:'Render Queue'})[t]}</button>)}</div>
 {tab==='mix'&&<><label className="flex items-center gap-2"><input type="checkbox" checked={settings.studioLocalBank} disabled={!stopped} onChange={e=>commit({studioLocalBank:e.target.checked})}/> Use local synthesized GM bank (128 programs + drums)</label><p className="text-white/70">No sample CDN required with the local bank. Imported SF2 takes precedence; the original sampled piano is optional. Local instruments are synthesized, not recordings.</p><label className="flex gap-2"><input type="checkbox" checked={settings.multiInstrument} disabled={!stopped} onChange={e=>commit({multiInstrument:e.target.checked})}/> Route MIDI programs to individual instruments</label>
 {song?.tracks.map((track,i)=>{if(!track.hasNotes)return null;const m=trackMix(settings.trackMixer,i),activeFile=settings.soundfontActive&&file?file:null;return <div key={i} className="grid gap-2 rounded border border-white/15 p-2"><div className="flex items-center justify-between"><strong>{track.name}</strong><span>{track.instrumentName??gmProgramName(track.program??0)}</span></div>
 <select aria-label={'Instrument for '+track.name} className={ctl} disabled={!stopped||!settings.multiInstrument} value={settings.trackPresets[String(i)]??''} onChange={e=>{const assignments={...settings.trackPresets};if(e.target.value)assignments[String(i)]=e.target.value;else delete assignments[String(i)];commit({trackPresets:assignments})}}><option value="">Auto</option>{activeFile?activeFile.presets.map(p=><option key={p.key} value={p.key}>{p.name}</option>):<>{Array.from({length:128},(_,n)=><option key={n} value={'0:'+n}>{n+1}. {gmProgramName(n)}</option>)}<option value="128:0">Drum kit</option></>}</select>
 <div className="grid grid-cols-2 gap-2">{([{key:'gain',label:'Volume',min:0,max:1.5,step:.01},{key:'pan',label:'Pan',min:-1,max:1,step:.01},{key:'bass',label:'Bass EQ',min:-12,max:12,step:1},{key:'treble',label:'Treble EQ',min:-12,max:12,step:1}] as const).map(c=><label key={c.key}>{c.label} {m[c.key].toFixed(2)}<input aria-label={c.label+' '+track.name} type="range" min={c.min} max={c.max} step={c.step} value={m[c.key]} disabled={running} onChange={e=>changeMix(i,{[c.key]:Number(e.target.value)})} className="w-full"/></label>)}</div>
 <div className="flex gap-2"><button className={ctl} aria-pressed={m.mute} disabled={running} onClick={()=>changeMix(i,{mute:!m.mute})}>{m.mute?'Muted':'Mute'}</button><button className={ctl} aria-pressed={m.solo} disabled={running} onClick={()=>changeMix(i,{solo:!m.solo})}>{m.solo?'Solo on':'Solo'}</button><button className={ctl} disabled={running} onClick={()=>changeMix(i,{gain:1,pan:0,bass:0,treble:0,mute:false,solo:false})}>Reset</button></div></div>})}{!song&&<p>Open MIDI to mix tracks.</p>}</>}
 {tab==='director'&&<><p>Rule-based cinematic direction analyzes intensity and musical events to create editable timeline pins. Existing pins are replaced.</p><select value={style} className={ctl} onChange={e=>setStyle(e.target.value as DirectorStyle)}><option value="concert">Concert hall</option><option value="dream">Dreamlike</option><option value="dramatic">Dramatic</option></select><button className={btn} disabled={!song||!stopped} onClick={()=>{if(!song)return;useStore.setState({editingKeyframeTime:null});commit({settingsKeyframes:cinematicPins(song,settings,style),studioDirector:true,cameraFollowEnabled:false});setStatus('Cinematic timeline generated.')}}>Generate cinematic direction</button><button className={ctl} disabled={!stopped} onClick={()=>{commit({studioDirector:false,settingsKeyframes:[]});setStatus('Director pins removed.')}}>Clear direction</button><label><input type="checkbox" checked={settings.studioDirector} disabled={!stopped} onChange={e=>commit({studioDirector:e.target.checked})}/> Direct 3D orchestra camera and stage lighting</label><p>Switch to 3D Space for the orchestra stage, or Piano for the falling-note cinematic.</p></>}
 {tab==='music'&&<>{song&&analysis?<><div className="grid grid-cols-2 gap-2"><span>{song.notes.length} notes</span><span>{song.tracks.filter(t=>t.hasNotes).length} parts</span><span>{Math.round(song.notation?.bpm??120)} initial BPM</span><span>{analysis.climaxTime===null?'No detected climax':('Climax '+analysis.climaxTime.toFixed(1)+' s')}</span></div>
 <div className="max-h-32 overflow-auto rounded border border-white/15 p-2">{analysis.events.map((e,i)=><div key={i}>{e.time.toFixed(1)} s · {e.kind} · {Math.round(e.confidence*100)}%</div>)}</div>
 <strong>Estimated harmony</strong><div className="max-h-36 overflow-auto">{chords.length?chords.map((c,i)=><div key={i}>{c.time.toFixed(1)}–{c.end.toFixed(1)} s · {c.label} · {Math.round(c.confidence*100)}% fit</div>):<p>No reliable chords found.</p>}</div><div className="flex flex-wrap gap-2">{(['bass','strings'] as const).map(type=><button key={type} className={btn} disabled={!stopped||!chords.length} onClick={()=>{useStore.getState().applySongEdit(prev=>addAccompaniment(prev,chords,type));setStatus('Added editable '+type+' accompaniment.')}}>Arrange {type}</button>)}<button className={ctl} onClick={()=>triggerDownload(new Blob([scoreMusicXml(song)],{type:'application/vnd.recordare.musicxml+xml'}),defaultExportFileName(song.name,'musicxml'))}>Export MusicXML score</button></div><p>Harmony and arrangement are estimates. MusicXML is quantized using the first tempo and meter.</p><p>CC11 expression at start: {Math.round(songExpressionAt(song,0)*100)}%. Edit the curve in the timeline.</p></>:<p>Open MIDI or convert an audio file to analyze its music.</p>}</>}
 {tab==='export'&&<><div className="grid grid-cols-3 gap-2"><select aria-label="Resolution" className={ctl} value={resolution} onChange={e=>setResolution(e.target.value as VideoResolutionId)}>{(['720p','1080p','4k'] as const).map(v=><option key={v}>{v}</option>)}</select><select aria-label="Frame rate" className={ctl} value={fps} onChange={e=>setFps(Number(e.target.value) as VideoFps)}><option value="30">30 fps</option><option value="60">60 fps</option></select><select aria-label="Video codec" className={ctl} value={codec} onChange={e=>setCodec(e.target.value as VideoCodec)}><option value="h264">MP4 / H.264</option><option value="vp9">WebM / VP9</option><option value="av1">WebM / AV1</option></select></div><button className={ctl} onClick={()=>void probe()}>Check 4K60 encoder support</button>{support&&<p>{support}</p>}
 <div className="flex flex-wrap gap-2">{(['video','mix','stems'] as const).map(k=><button key={k} className={btn} disabled={!song||running||jobs.length>=MAX_QUEUE} onClick={()=>addJob(k)}>Queue {k==='mix'?'WAV mix':k==='stems'?'WAV stems ZIP':'video'}</button>)}</div>
 <div className="max-h-44 overflow-auto">{jobs.map(j=><div key={j.id} className="border-b border-white/15 py-2"><div className="flex items-center justify-between"><span>{j.kind==='video'?j.resolution+' '+j.fps+'fps '+j.codec:j.kind} · {j.state}</span>{!running&&<button className={ctl} onClick={()=>setJobs(prev=>prev.filter(p=>p.id!==j.id))}>Remove</button>}</div>{j.message&&<p className="break-words text-red-300">{j.message}</p>}</div>)}</div>
 <div className="flex gap-2"><button className={btn} disabled={!song||!stopped||!jobs.some(j=>j.state==='queued')} onClick={()=>void run()}>Run queue</button><button className={ctl} disabled={!running} onClick={()=>abort.current?.abort()}>Cancel</button></div><p>Jobs render the current song sequentially in this tab. Do not edit or close the project while rendering. Video export requires supported WebCodecs and sufficient memory.</p></>}
 {status&&<p role="status" className="text-sky-200">{status}</p>}
 </section>}</div>
}
