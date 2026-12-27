import {useEffect,useState} from 'react'
import {audioEngine} from '../audio/engine'
import {useStore} from '../store'
export function SustainMonitor(){
 const enabled=useStore(s=>s.settings.sustainMonitor)
 const [state,setState]=useState(()=>audioEngine.getSustainStatus())
 useEffect(()=>{if(!enabled)return;const update=()=>{const v=audioEngine.getSustainStatus();setState(prev=>Object.keys(v).every(k=>prev[k as keyof typeof v]===v[k as keyof typeof v])?prev:v)};update();const t=setInterval(update,80);return()=>clearInterval(t)},[enabled])
 if(!enabled)return null
 return <div className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-field bg-black/65 px-3 py-1.5 text-caption text-white tabular-nums"><span className={state.pedal>0?'text-emerald-300':'text-white/60'}>Sustain {Math.round(state.pedal*100)}%</span> · {state.keys} held · {state.sustained} sustained pitches · {state.voices} voices</div>
}
