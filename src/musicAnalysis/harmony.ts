import type { ParsedSong, NoteEvent } from '../midi/types'
export type Chord = {time:number;end:number;root:number;quality:string;label:string;confidence:number}
const NAMES=['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B']
const TYPES=[{label:'',pcs:[0,4,7]},{label:'m',pcs:[0,3,7]},{label:'dim',pcs:[0,3,6]},{label:'aug',pcs:[0,4,8]},{label:'sus2',pcs:[0,2,7]},{label:'sus4',pcs:[0,5,7]},{label:'7',pcs:[0,4,7,10]},{label:'maj7',pcs:[0,4,7,11]},{label:'m7',pcs:[0,3,7,10]}]
const pc=(n:number)=>((n%12)+12)%12
export function recognizeChords(song:ParsedSong):Chord[]{
 const beat=60/Math.max(20,Math.min(300,song.notation?.bpm??120)),step=beat*2
 const notes=song.notes.filter(n=>!song.tracks[n.track]?.percussion&&song.tracks[n.track]?.channel!==9).sort((a,b)=>a.time-b.time)
 const out:Chord[]=[];let cursor=0;let active:NoteEvent[]=[]
 for(let time=0;time<song.duration;time+=step){
  const end=Math.min(song.duration,time+step)
  active=active.filter(n=>n.time+n.duration>time)
  while(cursor<notes.length&&notes[cursor].time<end){const n=notes[cursor++];if(n.time+n.duration>time)active.push(n)}
  const weights=Array<number>(12).fill(0);let low=128
  for(const n of active){const overlap=Math.max(0,Math.min(end,n.time+n.duration)-Math.max(time,n.time));if(overlap<=0)continue;weights[pc(n.midi)]+=overlap*(.3+n.velocity*.7);low=Math.min(low,n.midi)}
  const total=weights.reduce((a,b)=>a+b,0);if(!total)continue
  const present=weights.filter(v=>v>total*.065).length;if(present<3)continue
  let best:Chord|undefined,score=-Infinity
  for(let root=0;root<12;root++)for(const type of TYPES){
   const tones=type.pcs.map(x=>(root+x)%12)
   if(tones.filter(x=>weights[x]>total*.065).length!==tones.length)continue
   const fit=tones.reduce((sum,x)=>sum+weights[x],0)/total
   const rank=fit+(pc(low)===root?.06:0)-.012*(tones.length-3)
   if(rank>score){score=rank;best={time,end,root,quality:type.label,label:NAMES[root]+type.label,confidence:Math.min(1,fit)}}
  }
  if(!best||best.confidence<.68)continue
  const last=out[out.length-1];if(last&&last.label===best.label&&Math.abs(last.end-time)<1e-6){last.end=end;last.confidence=Math.min(last.confidence,best.confidence)}else out.push(best)
 }
 return out
}
export function addAccompaniment(song:ParsedSong,chords:Chord[],style:'bass'|'strings'):ParsedSong{
 if(!chords.length)return song
 const track=song.tracks.length,program=style==='bass'?33:48,channel=Array.from({length:16},(_,i)=>i).find(i=>i!==9&&!song.tracks.some(t=>t.channel===i))??0
 let id=song.notes.reduce((m,n)=>Math.max(m,n.id),-1)+1
 const notes:NoteEvent[]=[]
 for(const c of chords){const length=c.end-c.time;if(length<.07)continue
  const root=(style==='bass'?36:48)+c.root
  const intervals=style==='bass'?[0]:TYPES.find(t=>t.label===c.quality)?.pcs??[0,4,7]
  for(const interval of intervals)notes.push({id:id++,track,time:c.time,duration:length*.93,midi:root+interval,velocity:style==='bass'?.55:.37})
 }
 if(!notes.length)return song
 return {...song,tracks:[...song.tracks,{name:style==='bass'?'Arranged bass':'Arranged strings',hasNotes:true,channel,program,instrumentName:style==='bass'?'Finger Bass':'String Ensemble 1',instrumentFamily:style==='bass'?'bass':'ensemble'}],notes:[...song.notes,...notes].sort((a,b)=>a.time-b.time||a.id-b.id)}
}

/** Editable four-section accompaniment. Original note tracks are not changed.
 * Conservative chord-based voicings, not a trained orchestration model. */
export function orchestrateSong(song:ParsedSong,chords:Chord[],style:'cinematic'|'chamber'):ParsedSong{
 if(!chords.length)return song
 const existing=song.tracks.length
 const sections=style==='cinematic'?[{name:'Orchestra bass',program:43,lo:36,hi:47,velocity:.57},{name:'Orchestra strings',program:48,lo:48,hi:71,velocity:.46},{name:'Orchestra horns',program:60,lo:55,hi:72,velocity:.43},{name:'Orchestra woodwinds',program:73,lo:67,hi:84,velocity:.34}]:[{name:'Chamber cello',program:42,lo:36,hi:55,velocity:.49},{name:'Chamber viola',program:41,lo:48,hi:67,velocity:.41},{name:'Chamber violin',program:40,lo:60,hi:81,velocity:.38},{name:'Chamber clarinet',program:71,lo:55,hi:76,velocity:.32}]
 let id=song.notes.reduce((m,n)=>Math.max(m,n.id),-1)+1
 const notes:NoteEvent[]=[],last=sections.map(x=>Math.round((x.lo+x.hi)/2))
 const choose=(pitch:number,section:number)=>{const s=sections[section];let best=s.lo,score=Infinity;for(let p=s.lo;p<=s.hi;p++)if(pc(p)===pc(pitch)&&Math.abs(p-last[section])<score){best=p;score=Math.abs(p-last[section])}last[section]=best;return best}
 for(const [i,c] of chords.entries()){
  const length=c.end-c.time;if(length<.15||c.confidence<.68)continue
  const ints=TYPES.find(t=>t.label===c.quality)?.pcs??[0,4,7],tones=[c.root,c.root+(ints[1]??4),c.root+(ints[2]??7),c.root+(ints[i%ints.length]??0)]
  sections.forEach((s,k)=>{if(k===3&&i%2===0)return;const delay=k===3?length*.5:0,span=(length-delay)*(k===2?.75:.94);if(span>.04)notes.push({id:id++,track:existing+k,time:c.time+delay,duration:span,midi:choose(tones[k],k),velocity:s.velocity})})
 }
 if(!notes.length)return song
 return {...song,tracks:[...song.tracks,...sections.map((s,k)=>({name:s.name,program:s.program,channel:[1,2,3,4][k],hasNotes:notes.some(n=>n.track===existing+k),percussion:false}))],notes:[...song.notes,...notes].sort((a,b)=>a.time-b.time||a.id-b.id)}
}
