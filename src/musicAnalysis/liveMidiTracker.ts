import type { NoteEvent } from '../midi/types'
export type LivePitch = {midi:number;velocity:number;confidence:number}
type Held={midi:number;start:number;last:number;sum:number;count:number}
type Pending={midi:number|null;start:number;count:number;sum:number}
/** Frame-clocked monophonic transcription. Brief missed detections never
 * divide a sustained note; confirmed note changes are backdated to onset. */
export class LiveMidiTracker {
 private active:Held|null=null
 private pending:Pending|null=null
 private notes:NoteEvent[]=[]
 private lastTime=0
 constructor(private readonly minimum=.075){}
 private close(end:number){
  const a=this.active;this.active=null
  if(!a)return
  const duration=Math.max(0,end-a.start)
  if(duration>=this.minimum)this.notes.push({id:this.notes.length,midi:a.midi,time:a.start,duration,velocity:Math.min(1,Math.max(.05,a.sum/a.count)),track:0})
 }
 push(time:number,pitch:LivePitch|null){
  if(!Number.isFinite(time)||time<this.lastTime)return
  this.lastTime=time
  const good=pitch&&Number.isInteger(pitch.midi)&&pitch.midi>=0&&pitch.midi<=127&&Number.isFinite(pitch.velocity)&&pitch.confidence>=.68?pitch:null
  const midi=good?.midi??null
  if(this.active&&midi===this.active.midi&&good){
   this.pending=null;this.active.last=time;this.active.sum+=good.velocity;this.active.count++;return
  }
  if(!this.active&&midi===null){this.pending=null;return}
  if(this.pending?.midi!==midi)this.pending={midi,start:Math.max(0,time-.01),count:0,sum:0}
  const p=this.pending
  p.count++;p.sum+=good?.velocity??0
  const confirmed=midi===null?p.count>=4&&time-p.start>=.06:p.count>=2
  if(!confirmed)return
  this.close(p.start)
  if(good)this.active={midi:good.midi,start:p.start,last:time,sum:p.sum,count:p.count}
  this.pending=null
 }
 snapshot(){
  const a=this.active
  return {count:this.notes.length,recent:this.notes.slice(-32),active:a?{id:-1,midi:a.midi,time:a.start,duration:Math.max(0,this.lastTime-a.start+.01),velocity:a.sum/a.count,track:0}:null,elapsed:this.lastTime}
 }
 finish(time:number){
  const end=Math.max(this.lastTime,Math.min(Number.isFinite(time)?time:this.lastTime,this.lastTime+.075))
  this.close(this.pending?.start??end);this.pending=null
  return this.notes.map(n=>({...n}))
 }
}
