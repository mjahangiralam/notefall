import { describe, it, expect } from 'vitest'
import { trackPresetKey, planTrackPresets } from './trackSoundfonts'
import type { SoundfontFile } from './soundfont/types'
const file: SoundfontFile = {samples:[],instruments:[],presets:[{key:'0:0',bank:0,program:0,name:'Grand',zones:[]},{key:'0:40',bank:0,program:40,name:'Violin',zones:[]},{key:'128:0',bank:128,program:0,name:'Drums',zones:[]}]}
describe('GM SoundFont routing',()=>{
 it('routes violin, percussion and overrides independently',()=>{
  expect(trackPresetKey(file,{name:'Violin',hasNotes:true,program:40},undefined,'0:0')).toBe('0:40')
  expect(trackPresetKey(file,{name:'Drum',hasNotes:true,channel:9},undefined,'0:0')).toBe('128:0')
  expect(trackPresetKey(file,{name:'Drum',hasNotes:true,channel:9},'0:40','0:0')).toBe('0:40')
 })
 it('maps named EDM, 808 and electric drums and triangle lead without changing note numbers',()=>{
  const kits={...file,presets:[...file.presets,...[24,25,26].map(program=>({key:'128:'+program,bank:128,program,name:'Kit '+program,zones:[]})),{key:'119:80',bank:119,program:80,name:'Triangle',zones:[]}]}
  for(const [name,program,expected] of [['EDM Kit (E)',0,26],['808 Drum Kit 2',0,25],['Electric Drum Kit',118,24]] as const)expect(trackPresetKey(kits,{name,hasNotes:true,channel:9,program},undefined,'0:0')).toBe('128:'+expected)
  expect(trackPresetKey(kits,{name:'8-Bit Triangle',hasNotes:true,program:80},undefined,'0:0')).toBe('119:80')
  expect(trackPresetKey(kits,{name:'808 Drum Kit',hasNotes:true,channel:9,program:0},'128:0','0:0')).toBe('128:0')
 })
 it('retains single-instrument behavior when disabled',()=>{
  expect(planTrackPresets({name:'demo',duration:0,notes:[],pedals:[],tracks:[]},{kind:'sf2',file,presetKey:'0:0'},false,{}).size).toBe(0)
 })
})
