import {describe,it,expect} from 'vitest'
import {editMidi,duplicateTrack} from './midiTools'
import {parseStudioPreset} from '../presets/studioPreset'
import type {ParsedSong} from '../midi/types'
const song:ParsedSong={name:'Demo',duration:1,tracks:[{name:'Piano',hasNotes:true}],pedals:[],notes:[{id:0,midi:60,time:.13,duration:.2,velocity:.8,track:0},{id:1,midi:64,time:.35,duration:.2,velocity:.7,track:0}]}
describe('creative tools',()=>{it('edits only scoped notes',()=>{const s=editMidi(song,new Set([0]),{quantize:.25,transpose:12,velocityScale:.5});expect(s.notes[0].time).toBe(.25);expect(s.notes[0].midi).toBe(72);expect(s.notes[0].velocity).toBe(.4);expect(s.notes[1]).toBe(song.notes[1])});it('duplicates with unique ids',()=>{const s=duplicateTrack(song,0);expect(s.tracks.length).toBe(2);expect(new Set(s.notes.map(n=>n.id)).size).toBe(4)});it('whitelists preset settings',()=>{const p=parseStudioPreset({format:'notefall-look-v1',settings:{cameraFov:999,backgroundColor:'#000000',volume:0,studioStage:'space'}});expect(p).toEqual({cameraFov:75,backgroundColor:'#000000',studioStage:'space'})})})
