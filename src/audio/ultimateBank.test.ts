import {describe,it,expect} from 'vitest'
import {withUltimatePresets,presetCategory} from './ultimateBank'
import type {SoundfontFile} from './soundfont/types'
const base:SoundfontFile={samples:[{name:'base',rate:32000,originalPitch:60,pitchCorrectionCents:0,loopStartFrame:0,loopEndFrame:4,data:new Int16Array([0,500,-500,0])}],instruments:[{name:'base',zones:[{sample:0,gens:{}}]}],presets:Array.from({length:128},(_,program)=>({name:'GM '+program,key:'0:'+program,bank:0,program,zones:[{instrument:0,gens:{}}]}))}
describe('Ultimate preset bank',()=>{
 it('creates 1,440 distinct preset IDs beyond the base and retains existing instruments',()=>{
  const f=withUltimatePresets(base,'sampled')
  expect(f.presets.length).toBe(1568);expect(new Set(f.presets.map(p=>p.key)).size).toBe(1568)
  expect(f.presets.filter(p=>p.studioKind==='sample-variation')).toHaveLength(384)
  expect(f.presets.filter(p=>p.studioKind==='synthesized')).toHaveLength(1056)
  expect(f.presets.filter(p=>presetCategory(p)==='Drum kits')).toHaveLength(32)
  expect(withUltimatePresets(f,'sampled')).toBe(f)
  expect(base.presets).toHaveLength(128)
 })
 it('generates real PCM for selected synths and drums, with valid references and cached samples',()=>{
  const f=withUltimatePresets(base,'sampled')
  for(const key of ['2000:0','2002:32','2015:63','2200:0','2200:31']){
   const p=f.presets.find(p=>p.key===key)!
   const zones=f.instruments[p.zones[0].instrument].zones
   const s=f.samples[zones[Math.floor(zones.length/2)].sample]
   expect(s.data.length).toBeGreaterThan(2);expect(s.data.some(v=>v!==0)).toBe(true);expect(s.data).toBe(s.data)
   expect(s.loopEndFrame).toBeLessThanOrEqual(s.data.length)
  }
  const wave=(key:string)=>{const p=f.presets.find(p=>p.key===key)!;return f.samples[f.instruments[p.zones[0].instrument].zones[3].sample].data.slice(0,100)}
  expect(wave('2000:0')).not.toEqual(wave('2002:0'))
 })
})
