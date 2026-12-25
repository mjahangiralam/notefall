import {describe,it,expect} from 'vitest'
import {recognizeChords,addAccompaniment} from './harmony'
import {scoreMusicXml} from '../scene/musicXml'
import {VIDEO_CODECS} from '../export/codec/codecs'
import type {ParsedSong} from '../midi/types'
const song:ParsedSong={name:'C & E',duration:4,notation:{bpm:120,numerator:4,denominator:4},notes:[60,64,67].map((midi,id)=>({id,midi,time:0,duration:3,velocity:.8,track:0})),pedals:[],tracks:[{name:'Piano',hasNotes:true,program:0}]}
describe('Studio features',()=>{
 it('recognizes a major chord and adds an independent accompaniment',()=>{const chords=recognizeChords(song);expect(chords[0].label).toBe('C');const arranged=addAccompaniment(song,chords,'bass');expect(arranged.tracks.length).toBe(2);expect(arranged.notes.some(n=>n.track===1&&n.midi===36)).toBe(true)})
 it('exports escaped MusicXML, measures and ties',()=>{const x=scoreMusicXml(song);expect(x).toContain('C &amp; E');expect(x).toContain('<measure number="2">');expect(x).toContain('<tie type="start"/>');expect(x).toContain('<tie type="stop"/>')})
 it('uses H264 level 5.2 for UHD60',()=>{expect(VIDEO_CODECS.h264.pickCodecString(3840,2160,60)).toBe('avc1.640034');expect(VIDEO_CODECS.h264.pickCodecString(3840,2160,30)).toBe('avc1.640033')})
})
