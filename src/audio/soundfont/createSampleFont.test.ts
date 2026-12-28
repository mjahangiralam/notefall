import {describe,it,expect} from 'vitest'
import {createSampleFont} from './createSampleFont'
import {parseSoundfont} from './parser'
describe('custom sample SoundFont',()=>{
 it('round-trips through the production SoundFont parser',async()=>{
  const wave=Float32Array.from({length:8000},(_,i)=>.4*Math.sin(2*Math.PI*440*i/16000))
  const file=await parseSoundfont(new Uint8Array(createSampleFont(wave,16000,69,'Test tone',true)))
  expect(file.presets[0].key).toBe('0:0')
  expect(file.instruments[0].zones[0].gens.sampleModes).toBe(1)
  expect(file.samples[0].originalPitch).toBe(69)
  expect(file.samples[0].data.length).toBeGreaterThan(100)
  expect(file.samples[0].data.some(x=>x!==0)).toBe(true)
 })
})
