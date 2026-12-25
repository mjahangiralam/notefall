import {describe,it,expect} from 'vitest'
import {parseLyrics,lyricIndex,lyricPanels,sanitizeLyrics} from './lyrics'
describe('synchronized lyric display',()=>{
 it('loads LRC and preserves word timestamps',()=>{const c=parseLyrics('[00:01.00]<00:01.00>Rise <00:02.00>again\n[00:04.00]Day',8);expect(c[0]).toMatchObject({start:1,end:4,text:'Rise again',words:[{time:1,text:'Rise '},{time:2,text:'again'}]});expect(lyricIndex(c,3)).toBe(0);expect(lyricIndex(c,4)).toBe(1)})
 it('parses SRT gaps and distributes plain text',()=>{expect(parseLyrics('1\n00:00:01,500 --> 00:00:03,000\nOriginal line')[0]).toMatchObject({start:1.5,end:3});expect(parseLyrics('First\nSecond',8).map(x=>x.start)).toEqual([0,4])})
 it('sanitizes malformed cues and keeps both panels within export dimensions',()=>{expect(sanitizeLyrics([{start:0,end:-1,text:'bad'}])).toEqual([]);expect(lyricPanels(1920,1080,'stack',.5).piano).toEqual({x:0,y:540,w:1920,h:540});expect(lyricPanels(1920,1080,'side',.5).piano.w).toBe(960)})
})
