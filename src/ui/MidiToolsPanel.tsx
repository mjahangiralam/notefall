import {useState,useMemo} from 'react'
import {useStore} from '../store'
import {StudioButton,StudioSelect,StudioRange} from './StudioControls'
import {editMidi,duplicateTrack} from '../musicAnalysis/midiTools'
import {Divider} from './kit'
export function MidiToolsPanel({disabled}:{disabled:boolean}){
 const song=useStore(s=>s.song),selection=useStore(s=>s.selection)
 const [track,setTrack]=useState('all'),[grid,setGrid]=useState('4'),[strength,setStrength]=useState(1),[velocity,setVelocity]=useState(1),[length,setLength]=useState(1)
 const [start,setStart]=useState(0)
 const notes=useMemo(()=>song?.notes.filter(n=>track==='all'||String(n.track)===track)??[],[song,track])
 if(!song)return null
 const end=Math.min(song.duration,start+8),span=Math.max(.1,end-start)
 const visible=notes.filter(n=>n.time<end&&n.time+n.duration>start).slice(0,2500)
 const low=Math.max(0,Math.min(48,...visible.map(n=>n.midi))),high=Math.min(127,Math.max(84,...visible.map(n=>n.midi))),range=Math.max(1,high-low+1)
 const scope=()=>new Set(notes.filter(n=>selection.size===0||selection.has(n.id)).map(n=>n.id))
 const change=(edit:Parameters<typeof editMidi>[2])=>useStore.getState().applySongEdit(s=>editMidi(s,scope(),edit))
 return <div className="grid gap-3"><Divider/><strong className="text-heading">MIDI editing</strong><StudioSelect label="Track to edit" value={track} onChange={v=>{setTrack(v);setStart(0)}} options={[{value:'all',label:'All tracks'},...song.tracks.map((t,i)=>({value:String(i),label:t.name}))]}/>
 <div className="rounded-field border border-glass-edge bg-fill-field p-2"><svg viewBox="0 0 600 180" className="w-full" role="img" aria-label="Piano roll of current notes">{Array.from({length:9},(_,i)=><line key={i} x1={i*75} x2={i*75} y1={0} y2={180} stroke="currentColor" opacity=".12"/>)}{visible.map(n=><rect key={n.id} x={Math.max(0,(n.time-start)/span*600)} width={Math.max(1,(Math.min(end,n.time+n.duration)-Math.max(start,n.time))/span*600)} y={(high-n.midi)/range*180} height={Math.max(2,180/range-1)} rx="1" fill="currentColor" opacity={selection.has(n.id)?1:.4+n.velocity*.4}/>)}</svg><div className="flex items-center justify-between text-caption text-ink-muted"><StudioButton disabled={start===0} onClick={()=>setStart(v=>Math.max(0,v-8))}>Previous</StudioButton>{start.toFixed(1)}–{end.toFixed(1)}s<StudioButton disabled={end>=song.duration} onClick={()=>setStart(v=>v+8)}>Next</StudioButton></div></div>
 <p className="text-ink-muted">{scope().size} notes in edit scope. If notes are selected in the main editor, only those notes are changed.</p>
 <div className="grid grid-cols-2 gap-2"><StudioSelect label="Quantization grid" value={grid} onChange={setGrid} options={[{value:'1',label:'Quarter note'},{value:'2',label:'Eighth note'},{value:'3',label:'Triplet'},{value:'4',label:'Sixteenth note'}]}/><StudioRange label="Quantize strength" min={0} max={1} step={.05} value={strength} onChange={setStrength}/></div>
 <div className="flex flex-wrap gap-1"><StudioButton primary disabled={disabled||!scope().size} onClick={()=>change({quantize:60/(song.notation?.bpm??120)/Number(grid),strength})}>Quantize</StudioButton><StudioButton disabled={disabled} onClick={()=>change({transpose:-12})}>Octave down</StudioButton><StudioButton disabled={disabled} onClick={()=>change({transpose:12})}>Octave up</StudioButton></div>
 <StudioRange label="Velocity multiplier" min={.1} max={2} step={.05} value={velocity} onChange={setVelocity}/><StudioRange label="Length multiplier" min={.25} max={2} step={.05} value={length} onChange={setLength}/>
 <div className="flex flex-wrap gap-1"><StudioButton disabled={disabled} onClick={()=>change({velocityScale:velocity,durationScale:length})}>Apply dynamics & length</StudioButton><StudioButton disabled={disabled||track==='all'} onClick={()=>useStore.getState().applySongEdit(s=>duplicateTrack(s,Number(track)))}>Duplicate track</StudioButton></div>
 </div>
}
