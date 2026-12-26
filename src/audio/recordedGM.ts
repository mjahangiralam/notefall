import {parseSoundfont} from './soundfont/parser'
import {withStudioSynthPresets} from './studioSynthPresets'
import {withUltimatePresets} from './ultimateBank'
import type {PianoSource} from './pianoSource'
type Bank=Extract<PianoSource,{kind:'sf2'}>
let bank:Bank|null=null,loading:Promise<Bank>|null=null
export const cachedRecordedGM=()=>bank
export async function loadRecordedGM():Promise<Bank>{
 if(bank)return bank
 if(!loading)loading=(async()=>{
  const response=await fetch('/studio-assets/GeneralUser-GS.sf2')
  if(!response.ok)throw Error('Sampled instrument bank could not load (HTTP '+response.status+').')
  const bytes=new Uint8Array(await response.arrayBuffer())
  if(bytes.length<1000000||String.fromCharCode(...bytes.subarray(0,4))!=='RIFF'||String.fromCharCode(...bytes.subarray(8,12))!=='sfbk')throw Error('Invalid recorded instrument bank')
  const file=await parseSoundfont(bytes)
  if(!Array.from({length:128},(_,i)=>file.presets.some(p=>p.bank===0&&p.program===i)).every(Boolean)||!file.presets.some(p=>p.bank===128))throw Error('Incomplete GM bank')
  bank={kind:'sf2',file:withUltimatePresets(withStudioSynthPresets(file),'sampled'),presetKey:'0:0'}
  return bank
 })().finally(()=>{loading=null})
 return loading
}
