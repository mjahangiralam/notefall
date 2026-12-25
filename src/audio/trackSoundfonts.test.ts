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
 it('retains single-instrument behavior when disabled',()=>{
  expect(planTrackPresets({name:'demo',duration:0,notes:[],pedals:[],tracks:[]},{kind:'sf2',file,presetKey:'0:0'},false,{}).size).toBe(0)
 })
})
