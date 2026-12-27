import {describe,it,expect} from 'vitest'
import {PolyphonicLiveTracker} from './polyphonicLiveTracker'
import {detectChords} from './audioTranscription'
const p=(midi:number)=>({midi,velocity:.7,confidence:.8})
describe('independent chord note tracking',()=>{
 it('tracks separate note lengths, tolerates dropout and closes on silence',()=>{
  const t=new PolyphonicLiveTracker()
  for(let i=0;i<50;i++)t.push(i*.02,[p(60),...(i<25&&i!==12?[p(64)]:[]),...(i>=10?[p(67)]:[])])
  expect(t.snapshot().activeNotes.map(n=>n.midi)).toEqual([60,67])
  for(let i=50;i<56;i++)t.push(i*.02,[])
  const notes=t.finish(1.12)
  expect(notes.map(n=>n.midi)).toEqual([60,64,67])
  expect(notes.find(n=>n.midi===64)?.duration).toBeCloseTo(.49,1)
 })
 it('recognizes a clean synthetic C major triad',()=>{
  const frame=Float32Array.from({length:2048},(_,i)=>[261.626,329.628,391.995].reduce((s,hz)=>s+.14*Math.sin(2*Math.PI*hz*i/12000),0))
  const pitches=detectChords(frame,12000,.6).map(p=>p.midi)
  expect(pitches).toEqual(expect.arrayContaining([60,64,67]))
 })
})
