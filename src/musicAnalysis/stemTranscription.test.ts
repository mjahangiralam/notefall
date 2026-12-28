import {describe,it,expect} from 'vitest'
import {inferStemRole,validateStemRoles,dominantLine,buildStemSong,arrangeStemSong,transcribeDrums,type StemResult} from './stemTranscription'
import {serializeMidi} from '../midi/serialize'
import {parseMidi} from '../midi/parse'
import type {NoteEvent} from '../midi/types'
const n=(id:number,midi:number,time:number,duration:number,velocity=.7):NoteEvent=>({id,midi,time,duration,velocity,track:0})
describe('stem transcription',()=>{
 it('recognizes separated stems and prevents duplicate instrumental mix',()=>{
  expect(inferStemRole('song_no_vocals.wav')).toBe('no_vocals');expect(inferStemRole('song_vocals.wav')).toBe('vocals')
  expect(inferStemRole('piano.flac')).toBe('piano');expect(validateStemRoles(['vocals','no_vocals'])).toBeNull()
  expect(validateStemRoles(['no_vocals','bass'])).not.toBeNull();expect(validateStemRoles(['vocals','vocals'])).not.toBeNull()
 })
 it('keeps repeated melody attacks and reduces weaker simultaneous harmonics',()=>{
  const r=dominantLine([n(0,60,0,.3),n(1,72,0,.2,.2),n(2,60,.2,.25)])
  expect(r.map(x=>x.midi)).toEqual([60,60]);expect(r[0].duration).toBeCloseTo(.2);expect(r[1].time).toBe(.2)
 })
 it('creates distinct MIDI channels and correct percussion channel',async()=>{
  const results:StemResult[]=[{role:'vocals',notes:[n(0,60,0,.4)],duration:2,detected:1},{role:'bass',notes:[n(0,36,0,.4)],duration:2,detected:1},{role:'drums',notes:[n(0,36,.1,.1)],duration:2,detected:1}]
  const song=buildStemSong(results,'Test')
  expect(new Set(song.notes.map(n=>n.id)).size).toBe(3)
  const parsed=await parseMidi(serializeMidi(song,{preserveTracks:true}),'Test')
  expect(parsed.notes.length).toBe(3);expect(parsed.tracks.some(t=>t.channel===9&&t.percussion)).toBe(true)
  expect(arrangeStemSong(song,results,'easy').notes.map(n=>n.midi)).toEqual([60])
  expect(arrangeStemSong(song,results,'medium').notes.map(n=>n.midi)).toEqual([60,36])
  expect(arrangeStemSong(song,results,'impossible').notes.length).toBe(2)
 })
 it('keeps silence free of percussion notes',()=>{expect(transcribeDrums(new Float32Array(22050),22050)).toEqual([])})
})
