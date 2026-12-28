import type {NoteEvent} from '../midi/types'
export type CleanupMode='raw'|'balanced'|'sustain'
type Evidence={continuous:boolean;attack:boolean}
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v))
/** Hann-windowed amplitude of the fundamental and two partials. Local
 * pitch energy, rather than the whole mix's loudness, is used at a seam. */
function pitchEnergy(pcm:Float32Array,rate:number,midi:number,time:number,window=.028):number{
 const hz=440*2**((midi-69)/12),n=Math.max(32,Math.round(rate*window)),start=Math.round(time*rate)-Math.floor(n/2)
 let total=0
 for(let harmonic=1;harmonic<=3&&hz*harmonic<rate*.45;harmonic++){
  const step=2*Math.PI*hz*harmonic/rate,c=Math.cos(step),s=Math.sin(step)
  let x=1,y=0,re=0,im=0,weight=0
  for(let j=0;j<n;j++){
   const i=start+j,w=.5-.5*Math.cos(2*Math.PI*j/(n-1)),v=i>=0&&i<pcm.length?pcm[i]*w:0
   re+=v*x;im+=v*y;weight+=w
   const next=x*c-y*s;y=y*c+x*s;x=next
  }
  total+=(2*Math.hypot(re,im)/Math.max(1,weight))**2/harmonic
 }
 return Math.sqrt(total)
}
function seamEvidence(pcm:Float32Array,rate:number,a:NoteEvent,b:NoteEvent):Evidence{
 const end=a.time+a.duration,start=b.time,gap=start-end
 const pre=pitchEnergy(pcm,rate,a.midi,Math.max(a.time+.012,Math.min(end,start)-.035))
 const post=Math.max(pitchEnergy(pcm,rate,a.midi,start+.027),pitchEnergy(pcm,rate,a.midi,start+.052))
 const before=pitchEnergy(pcm,rate,a.midi,start-.024)
 const reference=Math.max(pre,post)
 // Sample inside the alleged dropout, using a shorter window for tight gaps.
 const count=Math.max(1,Math.ceil(Math.max(0,gap)/.025))
 let valley=Infinity
 for(let i=0;i<count;i++){
  const t=gap>0?end+gap*(i+.5)/count:start-.007
  valley=Math.min(valley,pitchEnergy(pcm,rate,a.midi,t,gap>0?clamp(gap*.7,.014,.028):.022))
 }
 const audible=reference>=.0015
 const silence=valley<Math.max(.00065,Math.min(pre,post)*.26)
 const attack=post>Math.max(.003,before*1.85)&&post-before>.002&&before<reference*.59
 return {continuous:audible&&!silence&&valley>=reference*.12,attack}
}
/** Join short dropouts only when the source supports continued pitch and
 * lacks a new attack. Never bridge long rests; keep pitch/track separate.
 * Raw mode keeps detected attacks, except impossible same-pitch overlaps. */
export function cleanupTranscription(input:readonly NoteEvent[],pcm:Float32Array,rate:number,mode:CleanupMode,minDuration:number):NoteEvent[]{
 const duration=pcm.length/rate
 const maxGap=mode==='sustain'?.24:mode==='balanced'?.12:0
 const groups=new Map<string,NoteEvent[]>()
 for(const n of input){
  if(!Number.isFinite(n.time)||!Number.isFinite(n.duration)||!Number.isInteger(n.midi)||n.midi<0||n.midi>127||!Number.isFinite(n.velocity)||n.duration<=0)continue
  const time=clamp(n.time,0,duration),end=clamp(n.time+n.duration,time,duration)
  if(end<=time)continue
  const key=n.track+':'+n.midi,g=groups.get(key)??[];g.push({...n,time,duration:end-time,velocity:clamp(n.velocity,.05,1)});groups.set(key,g)
 }
 const output:NoteEvent[]=[]
 for(const group of groups.values()){
  group.sort((a,b)=>a.time-b.time||b.duration-a.duration)
  let prev:NoteEvent|undefined
  for(const n of group){
   if(!prev){prev=n;continue}
   const end=prev.time+prev.duration,gap=n.time-end
   const duplicate=n.time-prev.time<.035&&gap<0
   let merge=duplicate
   if(!merge&&mode!=='raw'&&gap<=maxGap){
    const evidence=seamEvidence(pcm,rate,prev,n)
    merge=evidence.continuous&&!evidence.attack
   }
   if(merge){
    const length=Math.max(end,n.time+n.duration)-prev.time
    // Keep the original attack velocity instead of exaggerating every merged tail.
    prev={...prev,duration:length}
   }else{
    // Repeated notes must have an unambiguous note-off before the next note-on.
    if(gap<0)prev={...prev,duration:Math.max(0,n.time-prev.time-.002)}
    if(prev.duration+1e-7>=minDuration)output.push(prev)
    prev=n
   }
  }
  if(prev&&prev.duration+1e-7>=minDuration)output.push(prev)
 }
 return output.sort((a,b)=>a.time-b.time||a.midi-b.midi||a.track-b.track).map((n,id)=>({...n,id}))
}
/** Retain each chunk's central time interval, including notes which started
 * before it. Adjacent fragments are reconciled against the original audio. */
export function clipChunkNotes(notes:readonly NoteEvent[],lower:number,upper:number):NoteEvent[]{
 return notes.flatMap(n=>{const time=Math.max(lower,n.time),end=Math.min(upper,n.time+n.duration);return end>time?[{...n,time,duration:end-time}]:[]})
}
