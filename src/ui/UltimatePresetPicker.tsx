import {useEffect,useMemo,useState} from 'react'
import {auditionPreset,stopPresetAudition} from '../audio/presetAudition'
import {useStore} from '../store'
import type {SoundfontFile} from '../audio/soundfont/types'
import {presetCategory,presetKind} from '../audio/ultimateBank'
import {StudioButton} from './StudioControls'
const PAGE=24
export function UltimatePresetPicker({file,value,onChange,disabled=false,autoLabel}:{file:SoundfontFile|null;value:string;onChange:(v:string)=>void;disabled?:boolean;autoLabel?:string}){
 const [open,setOpen]=useState(false),[query,setQuery]=useState(''),[category,setCategory]=useState('All'),[page,setPage]=useState(0)
 const [auditionError,setAuditionError]=useState('')
 useEffect(()=>{if(disabled||!open)stopPresetAudition();return ()=>{if(open)stopPresetAudition()}},[disabled,open])
 const presets=file?.presets
 const categories=useMemo(()=>Array.from(new Set((presets??[]).map(presetCategory))).sort(),[presets])
 const filtered=useMemo(()=>{const q=query.toLowerCase().trim();return (presets??[]).filter(p=>(category==='All'||presetCategory(p)===category)&&(!q||(p.name+' '+p.key+' '+presetKind(p)+' '+presetCategory(p)).toLowerCase().includes(q)))},[presets,query,category])
 const selected=presets?.find(p=>p.key===value)
 const choose=(key:string)=>{onChange(key);setOpen(false)}
 const lastPage=Math.max(0,Math.ceil(filtered.length/PAGE)-1),currentPage=Math.min(page,lastPage)
 return <div className="grid gap-2">
 <StudioButton disabled={disabled||!file} onClick={()=>setOpen(v=>!v)} aria-expanded={open}>{value==='auto'?(autoLabel??'Auto'):selected?.name??value} ▾</StudioButton>
 {open&&<div className="grid gap-2 rounded-field border border-glass-edge bg-fill-field p-2">
 <input aria-label="Search instruments" placeholder="Search instruments, presets, bank..." value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}} className="w-full rounded-field bg-canvas p-2 text-ink"/>
 <select aria-label="Instrument category" value={category} onChange={e=>{setCategory(e.target.value);setPage(0)}} className="rounded-field bg-canvas p-2 text-ink"><option>All</option>{categories.map(c=><option key={c}>{c}</option>)}</select>
 <div className="text-caption text-ink-muted">{filtered.length.toLocaleString()} matching presets · {presets?.length.toLocaleString()??'0'} total</div>
 {autoLabel&&<StudioButton disabled={disabled} onClick={()=>choose('auto')}>{autoLabel}</StudioButton>}
 <div className="grid max-h-64 gap-1 overflow-auto">{filtered.slice(currentPage*PAGE,(currentPage+1)*PAGE).map(p=><div key={p.key} className="flex items-center gap-1"><StudioButton disabled={disabled} pressed={p.key===value} onClick={()=>choose(p.key)} className="!justify-start !whitespace-normal !text-left"><span className="grid text-left"><span>{p.name}</span><span className="text-caption text-ink-muted">{presetKind(p)} · {presetCategory(p)}</span></span></StudioButton><StudioButton aria-label={'Audition '+p.name} disabled={disabled} onClick={()=>{if(file){setAuditionError('');void auditionPreset(file,p.key,useStore.getState().settings.volume).catch(e=>setAuditionError(String(e)))}}}>▶</StudioButton></div>)}</div>
 {auditionError&&<p role="status">{auditionError}</p>}
 <div className="flex items-center justify-between"><StudioButton disabled={currentPage===0} onClick={()=>setPage(currentPage-1)}>Previous</StudioButton><span className="text-caption">{currentPage+1} / {lastPage+1}</span><StudioButton disabled={currentPage===lastPage} onClick={()=>setPage(currentPage+1)}>Next</StudioButton></div>
 </div>}
 </div>
}
