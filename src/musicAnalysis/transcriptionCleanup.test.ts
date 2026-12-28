import {describe,it,expect} from 'vitest'
import {cleanupTranscription,clipChunkNotes} from './transcriptionCleanup'
import type {NoteEvent} from '../midi/types'
const rate=22050
const tone=(envelope:(t:number)=>number,duration=2)=>Float32Array.from({length:Math.round(rate*duration)},(_,i)=>.3*envelope(i/rate)*Math.sin(2*Math.PI*440*i/rate))
const note=(time:number,duration:number,midi=69):NoteEvent=>({id:0,time,duration,midi,velocity:.7,track:0})
describe('anti-stutter transcription cleanup',()=>{
 it('joins several short missing detections into one sustained note without moving its attack',()=>{
  const pcm=tone(()=>1)
  const r=cleanupTranscription([note(.1,.4),note(.56,.35),note(.96,.7)],pcm,rate,'balanced',.1)
  expect(r).toHaveLength(1);expect(r[0].time).toBe(.1);expect(r[0].duration).toBeCloseTo(1.56)
 })
 it('preserves repeated notes separated by real silence',()=>{
  const pcm=tone(t=>t<.5||t>.56?1:0)
  const r=cleanupTranscription([note(.1,.4),note(.56,.5)],pcm,rate,'balanced',.1)
  expect(r).toHaveLength(2);expect(r[1].time).toBe(.56)
 })
 it('preserves a strong re-attack without a silent gap',()=>{
  const pcm=tone(t=>t<.5?.15:1)
  const r=cleanupTranscription([note(.1,.4),note(.5,.6)],pcm,rate,'balanced',.1)
  expect(r).toHaveLength(2)
 })
 it('preserves long rests, independent chord pitches and minimal-cleanup repeated notes',()=>{
  const pcm=tone(()=>1)
  expect(cleanupTranscription([note(0,.3),note(.65,.3)],pcm,rate,'sustain',.1)).toHaveLength(2)
  expect(cleanupTranscription([note(0,.3),note(.1,.4,72)],pcm,rate,'balanced',.1)).toHaveLength(2)
  expect(cleanupTranscription([note(0,.3),note(.34,.3)],pcm,rate,'raw',.1)).toHaveLength(2)
 })
 it('clips chunk ownership by interval and stitches the sustained seam',()=>{
  const first=clipChunkNotes([note(.2,1.2)],0,1)
  const next=clipChunkNotes([note(.7,.9)],1,2)
  expect(first[0].time+first[0].duration).toBe(1);expect(next[0].time).toBe(1)
  const r=cleanupTranscription([...first,...next],tone(()=>1),rate,'balanced',.1)
  expect(r).toHaveLength(1);expect(r[0].time+r[0].duration).toBeCloseTo(1.6)
 })
 it('removes same-pitch overlap in raw mode while retaining the second attack',()=>{
  const r=cleanupTranscription([note(0,.8),note(.5,.5)],tone(()=>1),rate,'raw',.1)
  expect(r).toHaveLength(2);expect(r[0].time+r[0].duration).toBeLessThan(r[1].time)
 })
})
