import type {NoteEvent} from '../midi/types'
import type {LivePitch} from './liveMidiTracker'
type Held={start:number;last:number;sum:number;hits:number;confirmed:boolean}
/** Independent note clocks, with attack confirmation and dropout tolerance. */
export class PolyphonicLiveTracker {
 private pitches=new Map<number,Held>()
 private notes:NoteEvent[]=[]
 private time=0
 constructor(private minimum=.075){}
 private close(midi:number,h:Held,end:number){
  const duration=Math.max(0,end-h.start)
  if(h.confirmed&&duration>=this.minimum)this.notes.push({id:this.notes.length,midi,time:h.start,duration,velocity:Math.max(.05,Math.min(1,h.sum/h.hits)),track:0})
  this.pitches.delete(midi)
 }
 push(time:number,pitches:readonly LivePitch[]){
  if(!Number.isFinite(time)||time<this.time)return
  this.time=time
  const seen=new Set<number>()
  for(const p of pitches){
   if(!Number.isInteger(p.midi)||p.midi<0||p.midi>127||p.confidence<.1||!Number.isFinite(p.velocity)||seen.has(p.midi))continue
   seen.add(p.midi)
   const h=this.pitches.get(p.midi)
   if(h){h.last=time;h.hits++;h.sum+=p.velocity;h.confirmed=h.hits>=3}
   else this.pitches.set(p.midi,{start:Math.max(0,time-.01),last:time,sum:p.velocity,hits:1,confirmed:false})
  }
  for(const [m,h] of this.pitches)if(!seen.has(m)&&time-h.last>(h.confirmed?.075:.045))this.close(m,h,h.last+.01)
 }
 snapshot(){
  const activeNotes=[...this.pitches].filter(([,h])=>h.confirmed).map(([midi,h])=>({id:-midi-1,midi,time:h.start,duration:Math.max(0,this.time-h.start+.01),velocity:h.sum/h.hits,track:0})).sort((a,b)=>a.midi-b.midi)
  return {count:this.notes.length,recent:this.notes.slice(-32),active:activeNotes[0]??null,activeNotes,elapsed:this.time}
 }
 finish(time:number){
  const end=Math.max(this.time,Math.min(Number.isFinite(time)?time:this.time,this.time+.075))
  for(const [m,h] of this.pitches)this.close(m,h,Math.min(end,h.last+.025))
  return this.notes.slice().sort((a,b)=>a.time-b.time||a.midi-b.midi).map((n,id)=>({...n,id}))
 }
}
