import {describe,it,expect} from 'vitest'
import {dampTc} from './pedalDepth'
describe('piano decay under pedal',()=>{
 it('retains existing sustain for other instruments and decays looped piano voices',()=>{
  expect(dampTc(1,.06)).toBe(Infinity)
  expect(dampTc(1,.06,3)).toBe(3)
  expect(dampTc(.5,.06,3)).toBeLessThan(3)
  expect(dampTc(0,.06,3)).toBe(.06)
 })
})
