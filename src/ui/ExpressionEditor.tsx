import { useState } from 'react'
import { useStore } from '../store'
import { audioEngine } from '../audio/engine'
import { normalizeExpressionPoints, expressionAt, type ExpressionPoint } from '../midi/expressionMap'
export function ExpressionEditor() {
 const song = useStore(s=>s.song)
 const [expanded,setExpanded] = useState(false)
 const [value,setValue] = useState(0.8)
 if (!song) return null
 const points = normalizeExpressionPoints(song.expressions ?? (song.controls ?? []).filter(c=>c.number===11))
 const commit = (next: ExpressionPoint[]) => useStore.getState().applySongEdit(s=>({...s,expressions:undefined,controls:[...(s.controls??[]).filter(c=>c.number!==11),...normalizeExpressionPoints(next).map(p=>({number:11,...p}))].sort((a,b)=>a.time-b.time)}))
 return <div className="mt-1 text-xs text-ink">
 <button type="button" onClick={()=>setExpanded(v=>!v)} aria-expanded={expanded}>Expression (CC11) · {points.length} points {expanded?'▴':'▾'}</button>
 {expanded && <div className="space-y-1 pt-1"><svg viewBox="0 0 600 44" preserveAspectRatio="none" className="h-11 w-full rounded bg-black/20" aria-label="Expression curve"><polyline fill="none" stroke="#38bdf8" strokeWidth="2" points={Array.from({length:101},(_,i)=>`${i*6},${42-40*expressionAt(points,(song.duration||1)*i/100)}`).join(' ')} />{points.map((p,i)=><circle key={i} cx={600*p.time/Math.max(song.duration,.01)} cy={42-40*p.value} r="3" fill="#7dd3fc"/>)}</svg>
 <div className="flex flex-wrap items-center gap-2"><label>Value <input type="range" min={0} max={1} step={.01} value={value} onChange={e=>setValue(Number(e.target.value))}/></label><span>{Math.round(value*100)}%</span><button type="button" onClick={()=>commit([...points,{time:Math.max(0,audioEngine.currentMidiTime()),value}])}>Add at playhead</button><button type="button" onClick={()=>commit([])}>Clear</button></div>
 <div className="max-h-24 overflow-auto">{points.map((p,i)=><div key={i} className="flex items-center gap-2"><span>{p.time.toFixed(2)}s · {Math.round(p.value*100)}%</span><button type="button" aria-label={`Delete expression point ${i+1}`} onClick={()=>commit(points.filter((_,j)=>i!==j))}>Delete</button></div>)}</div></div>}
 </div>
}
