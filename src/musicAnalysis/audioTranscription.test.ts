import { describe, expect, it } from 'vitest'
import { detectMelody, detectChords, transcribePCM, transcriptionSong } from './audioTranscription'
import { serializeMidi } from '../midi/serialize'
import { parseMidi } from '../midi/parse'
const rate=11025
function tones(hz:number[],seconds:number){return Float32Array.from({length:Math.floor(rate*seconds)},(_,i)=>hz.reduce((sum,f)=>sum+0.3*Math.sin(2*Math.PI*f*i/rate),0)/Math.max(1,hz.length))}
describe('audio transcription',()=>{
 it('detects A4 and rejects silence',()=>{expect(detectMelody(tones([440],1024/rate),rate)[0]?.midi).toBe(69);expect(detectMelody(new Float32Array(1024),rate)).toEqual([])})
 it('detects non-harmonic chord pitches',()=>{const result=detectChords(tones([261.626,329.628,391.995],2048/rate),rate).map(n=>n.midi);expect(result).toEqual(expect.arrayContaining([60,64,67]))})
 it('segments notes and round trips a real MIDI file',async()=>{const pcm=new Float32Array(rate*2);pcm.set(tones([440],0.6),Math.round(rate*0.1));pcm.set(tones([523.251],0.6),rate);const notes=transcribePCM(pcm,rate);expect(notes.map(n=>n.midi)).toEqual([69,72]);expect(notes[0].duration).toBeGreaterThan(0.4);const song=transcriptionSong(notes,'Test');const parsed=await parseMidi(serializeMidi(song,{preserveTracks:true}),'Test');expect(parsed.notes.map(n=>n.midi)).toEqual([69,72])})
})
