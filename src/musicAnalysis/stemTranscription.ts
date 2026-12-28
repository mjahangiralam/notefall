import type {NoteEvent,ParsedSong,TrackInfo} from '../midi/types'
export type StemRole='vocals'|'bass'|'piano'|'guitar'|'other'|'drums'|'no_vocals'
export type Difficulty='original'|'easy'|'medium'|'hard'|'impossible'
export const STEM_ROLES:StemRole[]=['vocals','bass','piano','guitar','other','drums','no_vocals']
export const STEM_META:Record<StemRole,{label:string;program:number;channel:number;family:string}> = {
 vocals:{label:'Vocal melody',program:53,channel:0,family:'ensemble'},
 bass:{label:'Bass',program:33,channel:1,family:'bass'},
 piano:{label:'Piano',program:0,channel:2,family:'piano'},
 guitar:{label:'Guitar',program:24,channel:3,family:'guitar'},
 other:{label:'Other accompaniment (piano approximation)',program:0,channel:4,family:'piano'},
 drums:{label:'Estimated percussion',program:0,channel:9,family:'percussion'},
 no_vocals:{label:'Instrumental mix (piano approximation)',program:0,channel:5,family:'piano'},
}
export function inferStemRole(name:string):StemRole|undefined{
 const base=name.toLowerCase().replace(/\.[^.]+$/,'').replace(/[^a-z0-9]+/g,'_')
 if(/(?:^|_)no_vocals(?:_|$)|(?:^|_)instrumental(?:_|$)/.test(base))return 'no_vocals'
 return STEM_ROLES.find(r=>new RegExp('(?:^|_)'+r+'(?:_|$)').test(base))
}
export function validateStemRoles(roles:readonly StemRole[]):string|null{
 if(!roles.length)return 'Choose at least one stem.'
 if(new Set(roles).size!==roles.length)return 'Assign each stem a different role.'
 if(roles.includes('no_vocals')&&roles.some(r=>r!=='no_vocals'&&r!=='vocals'))return 'Use vocals + no_vocals OR separate instrument stems, not both. Otherwise accompaniment is duplicated.'
 return null
}
/** Keep independent attacks; select a dominant non-overlapping melody from vocal/bass candidates.
 * No pitch changes and no quantization. Suppress weaker simultaneous harmonics. */
export function dominantLine(input:readonly NoteEvent[]):NoteEvent[]{
 const notes=input.slice().sort((a,b)=>a.time-b.time||b.velocity-a.velocity||b.duration-a.duration)
 const out:NoteEvent[]=[]
 for(const n of notes){
  const prev=out[out.length-1]
  if(!prev||n.time>=prev.time+prev.duration-.004){if(prev&&prev.time+prev.duration>n.time)prev.duration=n.time-prev.time;out.push({...n});continue}
  if(n.time-prev.time<.065){
   if(n.velocity*Math.sqrt(Math.min(n.duration,.5))>prev.velocity*Math.sqrt(Math.min(prev.duration,.5))*1.12){out[out.length-1]={...n}}
   continue
  }
  // A real same-pitch attack is kept, not merged. A new strong pitch can change the melody.
  if(n.midi===prev.midi||n.velocity>=prev.velocity*.85){
   const remaining=n.time-prev.time
   if(remaining<.045)continue
   prev.duration=remaining;out.push({...n})
  }
 }
 return out.filter(n=>n.duration>=.025)
}
export type StemResult={role:StemRole;notes:NoteEvent[];duration:number;detected:number}
export function buildStemSong(results:readonly StemResult[],name:string):ParsedSong{
 const error=validateStemRoles(results.map(r=>r.role));if(error)throw Error(error)
 const tracks:TrackInfo[]=results.map(r=>{const m=STEM_META[r.role];return {name:m.label,hasNotes:r.notes.length>0,program:m.program,channel:m.channel,percussion:r.role==='drums',instrumentFamily:m.family}})
 let id=0
 const notes=results.flatMap((r,track)=>r.notes.map(n=>({...n,track,id:id++}))).sort((a,b)=>a.time-b.time||a.id-b.id)
 return {name,notes,tracks,pedals:[],controls:[],duration:Math.max(0,...results.map(r=>r.duration))}
}
/** A playable piano reduction, prioritizing the vocal line, then bass and harmony.
 * This is an arrangement, not a transcription correction. Keep original onset/pitch.
 * Avoid simultaneous duplicate piano pitches across separate source stems. */
export function arrangeStemSong(song:ParsedSong,results:readonly StemResult[],difficulty:Difficulty):ParsedSong{
 if(difficulty==='original')return song
 const chosen=results.findIndex(r=>r.role==='vocals'&&r.notes.length>0)
 const lead=chosen>=0?chosen:results.findIndex(r=>r.role==='piano'&&r.notes.length>0)
 const melody=lead>=0?lead:results.findIndex(r=>r.role!=='drums'&&r.role!=='bass'&&r.notes.length>0)
 const bass=results.findIndex(r=>r.role==='bass'&&r.notes.length>0)
 const level=difficulty==='easy'?1:difficulty==='medium'?2:difficulty==='hard'?4:Infinity
 const leadNotes=dominantLine(song.notes.filter(n=>n.track===melody))
 const leadIds=new Set(leadNotes.map(n=>n.id))
 const candidates=(difficulty==='impossible'?song.notes.filter(n=>!song.tracks[n.track]?.percussion):[...leadNotes,...song.notes.filter(n=>!song.tracks[n.track]?.percussion&&!leadIds.has(n.id)&&((level===2&&n.track===bass)||(level===4&&n.track!==melody)))])
 .slice().sort((a,b)=>a.time-b.time||((b.track===melody?2:b.track===bass?1:0)-(a.track===melody?2:a.track===bass?1:0))||b.velocity-a.velocity)
 const out:NoteEvent[]=[],active:NoteEvent[]=[],lastByPitch=new Map<number,NoteEvent>()
 let lastLead=-Infinity
 for(const src of candidates){
  const isLead=src.track===melody
  if(level===1&&(!isLead||src.time-lastLead<.16))continue
  if(level===2&&src.track===bass&&src.duration<.08)continue
  const last=lastByPitch.get(src.midi)
  // Near-synchronous unison across stems is one piano key. Separate
  // attacks on the same key get a shortened release, never a long merge.
  if(last&&src.time-last.time<.028)continue
  for(let i=active.length-1;i>=0;i--)if(active[i].time+active[i].duration<=src.time+.001)active.splice(i,1)
  const n={...src,track:0,duration:src.duration}
  if(last&&last.time+last.duration>n.time){
   last.duration=Math.max(.008,n.time-last.time-.002)
   const index=active.indexOf(last);if(index>=0)active.splice(index,1)
  }
  if(active.length>=level){
   if(!isLead)continue
   const victim=active.findIndex(a=>a.id!==n.id&&!leadIds.has(a.id)&&n.time-a.time>=.04)
   if(victim<0)continue
   active[victim].duration=Math.max(.008,n.time-active[victim].time-.002);active.splice(victim,1)
  }
  out.push(n);active.push(n);lastByPitch.set(n.midi,n)
  if(isLead)lastLead=n.time
 }
 return {...song,name:song.name+' — '+difficulty,tracks:[{name:'Piano reduction',program:0,channel:0,hasNotes:out.length>0,instrumentFamily:'piano'}],notes:out.map((n,id)=>({...n,id}))}
}
/** Approximate kick/snare/hat events from isolated drums: multiband
 * onset flux, adaptive threshold, and a 55 ms refractory interval.
 * This is not drum source separation or a trained drum transcription model. */
export function transcribeDrums(pcm:Float32Array,rate:number,sensitivity=.5):NoteEvent[]{
 const hop=Math.max(32,Math.round(rate*.01)),lowAlpha=1-Math.exp(-2*Math.PI*160/rate),midAlpha=1-Math.exp(-2*Math.PI*2500/rate)
 const frames:{low:number;mid:number;high:number;flux:number}[]=[]
 let low=0,mid=0,prev=[0,0,0]
 for(let start=0;start<pcm.length;start+=hop){
  let a=0,b=0,c=0
  for(let i=start;i<Math.min(pcm.length,start+hop);i++){const x=pcm[i];low+=lowAlpha*(x-low);mid+=midAlpha*(x-mid);a+=low*low;b+=(mid-low)**2;c+=(x-mid)**2}
  const v=[Math.sqrt(a/hop),Math.sqrt(b/hop),Math.sqrt(c/hop)]
  const flux=v.reduce((s,x,i)=>s+Math.max(0,x-prev[i]),0)
  frames.push({low:v[0],mid:v[1],high:v[2],flux});prev=v
 }
 const notes:NoteEvent[]=[];let last=-Infinity,average=0
 for(let i=0;i<frames.length;i++){
  const f=frames[i],next=frames[i+1]?.flux??0
  const threshold=Math.max(.0025,average*(2.8-1.25*sensitivity))
  if(i-last>=6&&f.flux>=threshold&&f.flux>=next&&f.flux>=(frames[i-1]?.flux??0)){
   const total=f.low+f.mid+f.high,midi=f.low>f.mid*1.25&&f.low>f.high?36:f.high>f.mid*1.25&&f.high>f.low*2?42:38
   if(total>.006){const time=i*hop/rate,duration=Math.min(midi===36?.12:.065,pcm.length/rate-time);if(duration>.005){notes.push({id:notes.length,track:0,midi,time,duration,velocity:Math.min(1,Math.max(.18,Math.sqrt(total)*1.6))});last=i}}
  }
  average=.94*average+.06*f.flux
 }
 return notes
}
