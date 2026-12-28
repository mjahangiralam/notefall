import {describe,it,expect} from 'vitest'
import {orchestrateSong} from './harmony'
import type {ParsedSong} from '../midi/types'
describe('ensemble arrangement',()=>{it('preserves original notes and produces independent instruments',()=>{const s:ParsedSong={name:'Test',duration:4,tracks:[{name:'Original',hasNotes:true}],notes:[{id:0,midi:60,time:0,duration:1,velocity:.6,track:0}],pedals:[]};const c=[{time:0,end:2,root:0,quality:'',label:'C',confidence:1},{time:2,end:4,root:7,quality:'',label:'G',confidence:1}];const r=orchestrateSong(s,c,'cinematic');expect(r.tracks.length).toBe(5);expect(r.notes.find(n=>n.id===0)).toEqual(s.notes[0]);expect(new Set(r.notes.map(n=>n.id)).size).toBe(r.notes.length);expect(r.notes.filter(n=>n.track>0).length).toBe(7)})})
