import type {ParsedSong,NoteEvent} from '../midi/types'
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v))
export type MidiEdit={quantize?:number;strength?:number;transpose?:number;velocityScale?:number;durationScale?:number}
export function editMidi(song:ParsedSong,ids:ReadonlySet<number>,edit:MidiEdit):ParsedSong{
 const notes=song.notes.map(n=>{
  if(!ids.has(n.id))return n
  const grid=edit.quantize??0
  const time=grid>0?Math.max(0,n.time+(Math.round(n.time/grid)*grid-n.time)*clamp(edit.strength??1,0,1)):n.time
  return {...n,time,midi:clamp(n.midi+Math.round(edit.transpose??0),0,127),velocity:clamp(n.velocity*(edit.velocityScale??1),.01,1),duration:Math.max(.01,n.duration*(edit.durationScale??1))}
 }).sort((a,b)=>a.time-b.time||a.id-b.id)
 return {...song,notes,duration:notes.reduce((m,n)=>Math.max(m,n.time+n.duration),0)}
}
export function duplicateTrack(song:ParsedSong,index:number):ParsedSong{
 const track=song.tracks[index];if(!track?.hasNotes)return song
 const target=song.tracks.length,channel=Array.from({length:16},(_,i)=>i).find(i=>i!==9&&!song.tracks.some(t=>t.channel===i))??0
 let id=song.notes.reduce((m,n)=>Math.max(m,n.id),-1)+1
 const added:NoteEvent[]=song.notes.filter(n=>n.track===index).map(n=>({...n,id:id++,track:target}))
 return {...song,tracks:[...song.tracks,{...track,name:track.name+' copy',channel:track.percussion?9:channel}],notes:[...song.notes,...added].sort((a,b)=>a.time-b.time||a.id-b.id)}
}
