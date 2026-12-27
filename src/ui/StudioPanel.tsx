import { Dialog, SegmentedControl, Divider } from './kit'
import { MidiToolsPanel } from './MidiToolsPanel'
import {UltimatePresetPicker} from './UltimatePresetPicker'
import { CreativeTools } from './CreativeTools'
import { pickAndImportSoundfont } from '../projects/actions'
import { StudioButton, StudioRange, StudioSelect, StudioSwitch } from './StudioControls'
import {useEffect,useMemo,useRef,useState} from 'react'
import {useStore} from '../store'
import {useSoundfont} from '../audio/soundfont/store'
import {currentPianoSource} from '../audio/soundfont/sync'
import {gmProgramName,localGMSource} from '../audio/localGM'
import {cachedRecordedGM,loadRecordedGM} from '../audio/recordedGM'
import {trackPresetKey} from '../audio/trackSoundfonts'
import type {SoundfontFile} from '../audio/soundfont/types'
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

const MAX_QUEUE=12
export function StudioPanel(){
 const [open,setOpen]=useState(false),[tab,setTab]=useState<'mix'|'director'|'music'|'export'>('mix')
 const song=useStore(s=>s.song),settings=useStore(s=>s.settings),transport=useStore(s=>s.transport),loadStatus=useStore(s=>s.loadStatus.state)
 const file=useSoundfont(s=>s.file)
 const [studioBank,setStudioBank]=useState<SoundfontFile|null>(()=>cachedRecordedGM()?.file??null)
 useEffect(()=>{if(!open||tab!=='mix'||!settings.studioLocalBank)return;let live=true;void loadRecordedGM().then(bank=>{if(live)setStudioBank(bank.file)}).catch(()=>{if(live)setStatus('Sample bank could not load; check network or choose an imported SoundFont.')});return()=>{live=false}},[open,tab,settings.studioLocalBank])
 const [style,setStyle]=useState<DirectorStyle>('concert'),[resolution,setResolution]=useState<VideoResolutionId>('1080p'),[fps,setFps]=useState<VideoFps>(60),[codec,setCodec]=useState<VideoCodec>('h264')
 const [jobs,setJobs]=useState<Job[]>([]),[running,setRunning]=useState(false),[status,setStatus]=useState(''),[support,setSupport]=useState('')
 const nextId=useRef(1),abort=useRef<AbortController|null>(null)
 useEffect(()=>()=>abort.current?.abort(),[])
 const chords=useMemo(()=>song&&open&&tab==='music'?recognizeChords(song):[],[song,open,tab])
 const analysis=useMemo(()=>song&&open&&tab==='music'?analyzeSong(song):null,[song,open,tab])
 const library=settings.soundfontActive&&file?file:settings.studioLocalBank?studioBank:open&&tab==='mix'?localGMSource().file:null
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
 return <><StudioButton aria-expanded={open} onClick={()=>setOpen(true)}>Studio</StudioButton>
 <Dialog title="Studio" isOpen={open} onOpenChange={setOpen} width={620} dismissable={!running} actions={<StudioButton disabled={running} onClick={()=>setOpen(false)}>Close</StudioButton>}>
 <SegmentedControl aria-label="Studio section" value={tab} onChange={setTab} options={[{value:'mix',label:'Mixer'},{value:'director',label:'Director'},{value:'music',label:'Music & score'},{value:'export',label:'Render queue'}]}/>
 <div className="grid gap-3">
 {tab==='mix'&&<><StudioSwitch label="Ultimate library · sampled GM + synthesized presets" selected={settings.studioLocalBank} disabled={!stopped} onChange={v=>commit({studioLocalBank:v})}/><p className="text-ink-muted">GeneralUser GS 2.0.3 provides the recorded foundation. Ultimate adds 1,024 original synthesized patches, 384 GM variations and 32 synthesized drum kits. These are playable presets, not independently recorded instruments. Named EDM, electric and 808 tracks select matching available kit families. Custom drum maps and original DAW patches may differ. Imported SF2 takes precedence. Turn this off to use the synthesized fallback. <a href="/studio-assets/GeneralUser-LICENSE.txt" target="_blank" rel="noreferrer" className="underline">SoundFont license</a>.</p><StudioButton disabled={!stopped} onClick={()=>void pickAndImportSoundfont().then(r=>{if(r.kind==='error')setStatus(r.message);else if(r.kind==='ok')setStatus('Sampled SoundFont imported.')})}>Import sampled SoundFont (.sf2)</StudioButton>{library&&<div className="grid gap-2 rounded-field border border-glass-edge p-3"><strong>{library.presets.length.toLocaleString()} available presets</strong><span className="text-caption text-ink-muted">Live keyboard / default instrument</span><UltimatePresetPicker file={library} value={settings.soundfontActive&&file?settings.soundfontPreset??'0:0':settings.studioPresetKey} disabled={!stopped} onChange={v=>commit(settings.soundfontActive&&file?{soundfontPreset:v}:{studioPresetKey:v})}/></div>}<StudioSwitch label="Multi-instrument MIDI" selected={settings.multiInstrument} disabled={!stopped} onChange={v=>commit({multiInstrument:v})}/><Divider/>
 {song?.tracks.map((track,i)=>{if(!track.hasNotes)return null;const m=trackMix(settings.trackMixer,i),activeFile=library;const auto=activeFile?trackPresetKey(activeFile,track,undefined,'0:0'):null;const resolved=activeFile?.presets.find(p=>p.key===(settings.trackPresets[String(i)]||auto));return <div key={i} className="grid gap-2 rounded-field border border-glass-edge p-2"><div className="flex items-center justify-between"><strong>{track.name}</strong><span className="text-right text-caption text-ink-muted">{resolved?.name??(track.percussion?'Percussion (bank loading)':track.instrumentName??gmProgramName(track.program??0))}</span></div>
 <UltimatePresetPicker file={activeFile} disabled={!stopped||!settings.multiInstrument} value={settings.trackPresets[String(i)]||'auto'} autoLabel={'Auto · '+(activeFile?.presets.find(p=>p.key===auto)?.name??'Original MIDI instrument')} onChange={v=>{const assignments={...settings.trackPresets};if(v!=='auto')assignments[String(i)]=v;else delete assignments[String(i)];commit({trackPresets:assignments})}}/>
 <div className="grid grid-cols-2 gap-2">{([{key:'gain',label:'Volume',min:0,max:1.5,step:.01},{key:'pan',label:'Pan',min:-1,max:1,step:.01},{key:'bass',label:'Bass EQ',min:-12,max:12,step:1},{key:'treble',label:'Treble EQ',min:-12,max:12,step:1}] as const).map(c=><StudioRange key={c.key} label={c.label} value={m[c.key]} min={c.min} max={c.max} step={c.step} disabled={running} onChange={v=>changeMix(i,{[c.key]:v})}/>)}</div>
 <div className="flex gap-2"><StudioButton  pressed={m.mute} disabled={running} onClick={()=>changeMix(i,{mute:!m.mute})}>{m.mute?'Muted':'Mute'}</StudioButton><StudioButton  pressed={m.solo} disabled={running} onClick={()=>changeMix(i,{solo:!m.solo})}>{m.solo?'Solo on':'Solo'}</StudioButton><StudioButton  disabled={running} onClick={()=>changeMix(i,{gain:1,pan:0,bass:0,treble:0,mute:false,solo:false})}>Reset</StudioButton></div></div>})}{!song&&<p>Open MIDI to mix tracks.</p>}</>}
 {tab==='director'&&<><StudioSwitch label="Audio-reactive glow and stage lighting" selected={settings.reactiveGlow} onChange={v=>commit({reactiveGlow:v,bloomEnabled:v?true:settings.bloomEnabled})}/><StudioRange label="Reactive glow intensity" min={0} max={3} step={.1} value={settings.reactiveGlowStrength} onChange={v=>commit({reactiveGlowStrength:v})}/><StudioRange label="Audio sensitivity" min={.1} max={3} step={.1} value={settings.reactiveGlowSensitivity} onChange={v=>commit({reactiveGlowSensitivity:v})}/><p className="text-caption text-ink-muted">Reacts to the actual output mix; video exports with sound use the rendered PCM. Silent exports have no audio-driven boost.</p><p>Rule-based cinematic direction analyzes intensity and musical events to create editable timeline pins. Existing pins are replaced.</p><StudioSelect label="Cinematic style" value={style} onChange={v=>setStyle(v as DirectorStyle)} options={[{value:'concert',label:'Concert hall'},{value:'dream',label:'Dreamlike'},{value:'dramatic',label:'Dramatic'}]}/><StudioButton primary disabled={!song||!stopped} onClick={()=>{if(!song)return;useStore.setState({editingKeyframeTime:null});commit({settingsKeyframes:cinematicPins(song,settings,style),studioDirector:true,cameraFollowEnabled:false});setStatus('Cinematic timeline generated.')}}>Generate cinematic direction</StudioButton><StudioButton  disabled={!stopped} onClick={()=>{commit({studioDirector:false,settingsKeyframes:[]});setStatus('Director pins removed.')}}>Clear direction</StudioButton><StudioSwitch label="Direct 3D orchestra camera and stage lighting" selected={settings.studioDirector} disabled={!stopped} onChange={v=>commit({studioDirector:v})}/><p>Switch to Orchestra for the stage, or Piano for the falling-note cinematic. Four externally authored GLB assets are supported: grand piano, violin, cello and French horn. Other instruments use procedural models. <a href="/studio-assets/manifest.json" target="_blank" rel="noreferrer" className="underline">Asset credits</a>.</p><CreativeTools disabled={!stopped}/></>}
 {tab==='music'&&<>{song&&analysis?<><div className="grid grid-cols-2 gap-2"><span>{song.notes.length} notes</span><span>{song.tracks.filter(t=>t.hasNotes).length} parts</span><span>{Math.round(song.notation?.bpm??120)} initial BPM</span><span>{analysis.climaxTime===null?'No detected climax':('Climax '+analysis.climaxTime.toFixed(1)+' s')}</span></div>
 <div className="max-h-32 overflow-auto rounded-field border border-glass-edge p-2">{analysis.events.map((e,i)=><div key={i}>{e.time.toFixed(1)} s · {e.kind} · {Math.round(e.confidence*100)}%</div>)}</div>
 <strong>Estimated harmony</strong><div className="max-h-36 overflow-auto">{chords.length?chords.map((c,i)=><div key={i}>{c.time.toFixed(1)}–{c.end.toFixed(1)} s · {c.label} · {Math.round(c.confidence*100)}% fit</div>):<p>No reliable chords found.</p>}</div><div className="flex flex-wrap gap-2">{(['bass','strings'] as const).map(type=><StudioButton key={type} primary disabled={!stopped||!chords.length} onClick={()=>{useStore.getState().applySongEdit(prev=>addAccompaniment(prev,chords,type));setStatus('Added editable '+type+' accompaniment.')}}>Arrange {type}</StudioButton>)}<StudioButton  onClick={()=>triggerDownload(new Blob([scoreMusicXml(song)],{type:'application/vnd.recordare.musicxml+xml'}),defaultExportFileName(song.name,'musicxml'))}>Export MusicXML score</StudioButton></div><p>Harmony and arrangement are estimates. MusicXML is quantized using the first tempo and meter.</p><p>CC11 expression at start: {Math.round(songExpressionAt(song,0)*100)}%. Edit the curve in the timeline.</p><MidiToolsPanel disabled={!stopped}/></>:<p>Open MIDI or convert an audio file to analyze its music.</p>}</>}
 {tab==='export'&&<><p className="text-ink-muted">WebCodecs uses the browser's available encoder. Prefer supported hardware acceleration when available; actual speed depends on your device.</p><div className="grid grid-cols-3 gap-2"><StudioSelect label="Resolution" value={resolution} onChange={v=>setResolution(v as VideoResolutionId)} options={['720p','1080p','4k'].map(v=>({value:v,label:v}))}/><StudioSelect label="Frame rate" value={String(fps)} onChange={v=>setFps(Number(v) as VideoFps)} options={[{value:'30',label:'30 fps'},{value:'60',label:'60 fps'}]}/><StudioSelect label="Video codec" value={codec} onChange={v=>setCodec(v as VideoCodec)} options={[{value:'h264',label:'MP4 / H.264'},{value:'vp9',label:'WebM / VP9'},{value:'av1',label:'WebM / AV1'}]}/></div><StudioButton  onClick={()=>void probe()}>Check 4K60 encoder support</StudioButton>{support&&<p>{support}</p>}
 <div className="flex flex-wrap gap-2">{(['video','mix','stems'] as const).map(k=><StudioButton key={k} primary disabled={!song||running||jobs.length>=MAX_QUEUE} onClick={()=>addJob(k)}>Queue {k==='mix'?'WAV mix':k==='stems'?'WAV stems ZIP':'video'}</StudioButton>)}</div>
 <div className="max-h-44 overflow-auto">{jobs.map(j=><div key={j.id} className="border-b border-glass-edge py-2"><div className="flex items-center justify-between"><span>{j.kind==='video'?j.resolution+' '+j.fps+'fps '+j.codec:j.kind} · {j.state}</span>{!running&&<StudioButton  onClick={()=>setJobs(prev=>prev.filter(p=>p.id!==j.id))}>Remove</StudioButton>}</div>{j.message&&<p className="break-words text-danger">{j.message}</p>}</div>)}</div>
 <div className="flex gap-2"><StudioButton primary disabled={!song||!stopped||!jobs.some(j=>j.state==='queued')} onClick={()=>void run()}>Run queue</StudioButton><StudioButton  disabled={!running} onClick={()=>abort.current?.abort()}>Cancel</StudioButton></div><p>Jobs render the current song sequentially in this tab. Do not edit or close the project while rendering. Video export requires supported WebCodecs and sufficient memory.</p></>}
 {status&&<p role="status" className="text-ink-muted">{status}</p>}
 </div></Dialog></>
}
