import { AudioToMidi } from './AudioToMidi'
import { StudioPanel } from './StudioPanel'
import { useStore, type VisualizationMode } from '../store'
const modes: {id: VisualizationMode; label: string}[] = [{id:'piano',label:'Piano'},{id:'sheet',label:'Sheet music'},{id:'space3d',label:'3D Space'}]
export function VisualizationModePicker() {
 const mode = useStore(s => s.settings.visualizationMode)
 const update = useStore(s => s.updateSettings)
 const transport = useStore(s => s.transport)
 return <div className="absolute left-3 top-3 z-20 flex gap-1 rounded-lg bg-black/75 p-1 text-white" role="group" aria-label="Visualization mode">{modes.map(m=><button key={m.id} type="button" disabled={transport === 'playing'} aria-pressed={mode===m.id} onClick={()=>update({visualizationMode:m.id})} className={`rounded px-2 py-1 text-xs ${mode===m.id?'bg-sky-600':'hover:bg-white/15'} disabled:opacity-50`}>{m.label}</button>)}<AudioToMidi /><StudioPanel /></div>
}
