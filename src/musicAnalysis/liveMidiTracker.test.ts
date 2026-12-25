import {describe,it,expect} from 'vitest'
import {LiveMidiTracker} from './liveMidiTracker'
import {detectMelody,transcriptionSong} from './audioTranscription'
import {serializeMidi} from '../midi/serialize'
import {parseMidi} from '../midi/parse'
const pitch=(midi:number)=>({midi,velocity:.65,confidence:.95})
describe('live microphone MIDI durations',()=>{
 it('extends one held pitch, ignores a short dropout and closes at silence onset',()=>{
 const t=new LiveMidiTracker()
 for(let i=0;i<50;i++)t.push(i*.02,i===12?null:pitch(69))
 expect(t.snapshot().active?.duration).toBeGreaterThan(.95)
 for(let i=50;i<55;i++)t.push(i*.02,null)
 const n=t.finish(1.1)
 expect(n).toHaveLength(1);expect(n[0].midi).toBe(69);expect(n[0].duration).toBeCloseTo(.99,2)
 })
 it('creates a new note on a confirmed change and finalizes a sustained note at stop',async()=>{
 const t=new LiveMidiTracker()
 for(let i=0;i<100;i++)t.push(i*.02,pitch(i<40?60:64))
 const n=t.finish(2)
 expect(n.map(x=>x.midi)).toEqual([60,64]);expect(n[0].duration).toBeCloseTo(.79,2);expect(n[1].duration).toBeCloseTo(1.21,2)
 const parsed=await parseMidi(serializeMidi(transcriptionSong(n,'Live test'),{preserveTracks:true}),'Live test')
 expect(parsed.notes.map(x=>x.midi)).toEqual([60,64]);expect(parsed.notes[1].duration).toBeCloseTo(1.21,2)
 })
 it('rejects isolated false detections, low confidence and silence',()=>{
 const t=new LiveMidiTracker()
 t.push(.02,pitch(60));t.push(.04,null)
 for(let i=3;i<20;i++)t.push(i*.02,{midi:60,velocity:.8,confidence:.3})
 expect(t.finish(.4)).toEqual([])
 })
 it('detects a real generated 440 Hz audio window',()=>{
 const pcm=Float32Array.from({length:1024},(_,i)=>.2*Math.sin(2*Math.PI*440*i/12000))
 expect(detectMelody(pcm,12000)[0]?.midi).toBe(69)
 })
})
