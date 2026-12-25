import {useState} from 'react'
import {useStore,type Settings} from '../store'
import {audioEngine} from '../audio/engine'
import {StudioButton,StudioSelect,StudioRange} from './StudioControls'
import {Divider} from './kit'
import {triggerDownload} from '../export/download'
import {makeStudioPreset,parseStudioPreset} from '../presets/studioPreset'
import {getResolvedSettings} from '../scene/automatedSettings'
import {setPreviewQuality} from '../scene/previewQuality'
const SHOTS:Record<string,{cameraPos:[number,number,number];cameraLookAt:[number,number,number];cameraFov:number}>={wide:{cameraPos:[0,2,15],cameraLookAt:[0,0,0],cameraFov:42},side:{cameraPos:[6,2,11],cameraLookAt:[0,0,0],cameraFov:36},close:{cameraPos:[0,1,8],cameraLookAt:[0,0,0],cameraFov:30},overhead:{cameraPos:[0,9,10],cameraLookAt:[0,0,0],cameraFov:43}}
export function CreativeTools({disabled}:{disabled:boolean}){
 const settings=useStore(s=>s.settings),song=useStore(s=>s.song)
 const [shot,setShot]=useState('wide'),[transition,setTransition]=useState(2),[status,setStatus]=useState('')
 function commit(patch:Partial<Settings>){const s=useStore.getState();s.beginSettingsEdit();try{useStore.setState({editingKeyframeTime:null});s.updateSettings(patch)}finally{s.endSettingsEdit()}}
 const add=()=>{const t=Math.max(0,audioEngine.currentSongTime()),end=t+transition,live=getResolvedSettings(),start={cameraPos:live.cameraPos,cameraLookAt:live.cameraLookAt,cameraFov:live.cameraFov};const k=settings.settingsKeyframes.filter(k=>Math.abs(k.time-t)>.001&&Math.abs(k.time-end)>.001);commit({studioDirector:true,settingsKeyframes:[...k,{time:t,settings:start,curvature:-.2},{time:end,settings:SHOTS[shot]}].sort((a,b)=>a.time-b.time)});setStatus('Camera transition added at '+t.toFixed(2)+'s.')}
 return <div className="grid gap-3"><Divider/><strong className="text-heading">Camera & environments</strong><StudioSelect label="Orchestra environment" value={settings.studioStage} disabled={disabled} onChange={v=>commit({studioStage:v as Settings['studioStage']})} options={[{value:'concert',label:'Concert hall'},{value:'studio',label:'Minimal studio'},{value:'space',label:'Space stage'}]}/>
 <StudioSelect label="Camera shot" value={shot} onChange={setShot} options={Object.keys(SHOTS).map(v=>({value:v,label:v[0].toUpperCase()+v.slice(1)}))}/><StudioRange label="Transition seconds" min={.25} max={6} step={.25} value={transition} onChange={setTransition}/>
 <StudioButton primary disabled={disabled||!song} onClick={add}>Insert camera transition at playhead</StudioButton>
 <div className="max-h-32 overflow-auto">{settings.settingsKeyframes.map((p,i)=><div key={i} className="flex items-center justify-between border-b border-glass-edge py-1"><span>{p.time.toFixed(2)}s · {p.settings.cameraPos?'Camera / look':'Look'}</span><StudioButton disabled={disabled} onClick={()=>audioEngine.seek(p.time)}>Seek</StudioButton><StudioButton disabled={disabled} onClick={()=>commit({settingsKeyframes:settings.settingsKeyframes.filter((_,j)=>i!==j)})}>Remove</StudioButton></div>)}</div>
 <Divider/><strong className="text-heading">Shareable look presets</strong><StudioButton onClick={()=>triggerDownload(new Blob([JSON.stringify(makeStudioPreset(settings),null,2)],{type:'application/json'}),'notefall-look.json',30000)}>Download look preset</StudioButton>
 <label className="grid gap-1 text-ink-muted">Import look preset<input type="file" accept=".json,application/json" disabled={disabled} className="rounded-field bg-fill-field p-1 text-ink file:rounded-field file:border-0 file:bg-fill-selected file:text-ink" onChange={async e=>{const file=e.target.files?.[0];if(!file)return;try{if(file.size>65536)throw Error('Preset is too large');commit(parseStudioPreset(JSON.parse(await file.text())));setStatus('Look preset applied.')}catch(err){setStatus(String(err))}finally{e.target.value=''}}}/></label>
 <Divider/><strong className="text-heading">Preview performance</strong><div className="flex gap-1"><StudioButton onClick={()=>{setPreviewQuality({dprCap:1,adaptive:false});setStatus('Fast preview selected. Export resolution unchanged.')}}>Fast</StudioButton><StudioButton onClick={()=>{setPreviewQuality({dprCap:1.5,adaptive:false});setStatus('Balanced preview selected.')}}>Balanced</StudioButton><StudioButton onClick={()=>{setPreviewQuality({dprCap:2,adaptive:false});setStatus('High quality preview selected.')}}>High</StudioButton></div>
 <p role="status" className="text-ink-muted">{status}</p></div>
}
