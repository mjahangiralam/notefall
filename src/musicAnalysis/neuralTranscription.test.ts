import {describe,it,expect} from 'vitest'
import {normalizeNeuralNotes,tidyTranscription} from './neuralTranscription'
describe('neural transcription event handling',()=>{
 it('validates pitches, clamps audio boundaries and rejects tiny events',()=>{
 const notes=normalizeNeuralNotes([{startTimeSeconds:-.02,durationSeconds:.3,pitchMidi:60,amplitude:.7},{startTimeSeconds:1.8,durationSeconds:1,pitchMidi:64,amplitude:1.4},{startTimeSeconds:.5,durationSeconds:.01,pitchMidi:65,amplitude:.5},{startTimeSeconds:0,durationSeconds:.5,pitchMidi:120,amplitude:.5}],2,.05)
 expect(notes.map(n=>n.midi)).toEqual([60,64]);expect(notes[0].time).toBe(0);expect(notes[1].time+notes[1].duration).toBe(2);expect(notes[1].velocity).toBe(1)
 })
 it('preserves distinct repeated attacks and merges near-identical overlapping detections',()=>{
 const events=[0,.02,.35].map(startTimeSeconds=>({startTimeSeconds,durationSeconds:.2,pitchMidi:60,amplitude:.7}))
 const notes=tidyTranscription(normalizeNeuralNotes(events,2,.05))
 expect(notes.length).toBe(2);expect(notes[1].time).toBe(.35)
 })
})
