import {describe,it,expect} from 'vitest'
import {scoreTime} from './importMusicXml'
describe('score beat timing',()=>{it('converts across tempo changes',()=>expect(scoreTime(8,[{beat:0,bpm:120},{beat:4,bpm:60}])).toBeCloseTo(6))})
