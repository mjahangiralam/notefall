import {describe,it,expect} from 'vitest'
import {localGMSource} from './localGM'
import {trackGain,trackMix} from './trackMixer'
describe('local GM bank and mix',()=>{
 it('contains all 128 GM programs and one percussion bank with generated waveforms',()=>{const source=localGMSource();expect(source.file.presets).toHaveLength(1570);expect(source.file.presets.filter(p=>p.bank===0).map(p=>p.program)).toEqual(Array.from({length:128},(_,i)=>i));expect(source.file.presets[128].key).toBe('128:0');expect(source.file.presets[129].key).toBe('119:80');expect(source.file.samples.slice(0,10).every(s=>s.data.length>2)).toBe(true);expect(localGMSource()).toBe(source)})
 it('normalizes mixer controls and honors solo/mute',()=>{const m={'1':{solo:true,gain:.6,pan:3},'2':{gain:1}};expect(trackGain(m,1)).toBe(.6);expect(trackGain(m,2)).toBe(0);expect(trackMix(m,1).pan).toBe(1);expect(trackGain({'1':{solo:true,mute:true}},1)).toBe(0)})
})
