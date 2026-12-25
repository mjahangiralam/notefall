import {describe,it,expect} from 'vitest'
import {buildPracticeSteps,PracticeMatcher} from './practice'
describe('wait-for-note practice',()=>{
 const notes=[{id:0,midi:60,time:0,duration:.5,velocity:.5,track:0},{id:1,midi:64,time:.01,duration:.5,velocity:.5,track:0},{id:2,midi:60,time:1,duration:.5,velocity:.5,track:0}]
 it('groups chords and extracts the highest note for mic mode',()=>{
 const o={track:-1,melody:false,transpose:0,start:0,end:2}
 expect(buildPracticeSteps(notes,o)).toEqual([{time:0,pitches:[60,64]},{time:1,pitches:[60]}])
 expect(buildPracticeSteps(notes,{...o,melody:true})).toEqual([{time:0,pitches:[64]},{time:1,pitches:[60]}])
 })
 it('does not advance on wrong notes, requires chord pitches held together, and requires a fresh repeated press',()=>{
 const m=new PracticeMatcher();m.begin([60,64])
 expect(m.input(61,true)).toBe('wrong');expect(m.input(60,true)).toBe('partial');m.input(60,false);expect(m.input(64,true)).toBe('partial');expect(m.input(60,true)).toBe('correct')
 m.begin([60]);expect(m.matched()).toEqual([]);m.input(60,false);expect(m.input(60,true)).toBe('correct')
 expect(m.mistakes).toBe(1)
 })
})
