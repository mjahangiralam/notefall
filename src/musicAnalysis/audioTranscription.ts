import type { NoteEvent, ParsedSong } from '../midi/types'
import type {CleanupMode} from './transcriptionCleanup'
export type TranscriptionMode = 'melody' | 'chords' | 'neural'
export type TranscriptionOptions = { mode: TranscriptionMode; minDuration: number; sensitivity: number; cleanup?:CleanupMode }
export const DEFAULT_TRANSCRIPTION: TranscriptionOptions = { mode:'melody', minDuration:0.10, sensitivity:0.5 }
type Pitch = { midi:number; confidence:number; velocity:number }
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v))
const pitchOf=(hz:number)=>69+12*Math.log2(hz/440)
/** YIN-style normalized difference; first sufficiently periodic minimum, not the strongest harmonic. */
export function detectMelody(frame:Float32Array,rate:number,sensitivity=0.5):Pitch[] {
 const maxLag=Math.min(Math.floor(rate/55),Math.floor(frame.length/2)), minLag=Math.max(2,Math.floor(rate/1760))
 const length=frame.length-maxLag
 if(length<32)return []
 let energy=0
 for(let i=0;i<frame.length;i++)energy+=frame[i]*frame[i]
 const rms=Math.sqrt(energy/frame.length)
 if(rms<0.004*(1.5-sensitivity))return []
 const d=new Float32Array(maxLag+1);let sum=0
 for(let lag=1;lag<=maxLag;lag++){
  let x=0;for(let i=0;i<length;i++){const a=frame[i]-frame[i+lag];x+=a*a}
  sum+=x;d[lag]=sum>1e-12?x*lag/sum:1
 }
 const threshold=0.12+0.15*sensitivity
 let lag=minLag
 while(lag<maxLag&&d[lag]>=threshold)lag++
 if(lag===maxLag)return []
 while(lag+1<=maxLag&&d[lag+1]<d[lag])lag++
 const a=d[Math.max(1,lag-1)],b=d[lag],c=d[Math.min(maxLag,lag+1)]
 const denom=a-2*b+c
 const delta=Math.abs(denom)>1e-8?clamp(0.5*(a-c)/denom,-0.5,0.5):0
 const midi=Math.round(pitchOf(rate/(lag+delta)))
 return midi>=33&&midi<=96?[{midi,confidence:1-b,velocity:clamp(Math.sqrt(rms)*1.3,0.15,1)}]:[]
}
/** Windowed FFT, local spectral peaks and harmonic suppression. Experimental for overlapping pitched instruments. */
export function detectChords(frame:Float32Array,rate:number,sensitivity=0.5):Pitch[] {
 const n=4096, re=new Float64Array(n), im=new Float64Array(n)
 let energy=0
 for(let i=0;i<frame.length;i++){const v=frame[i];energy+=v*v;re[i]=v*(0.5-0.5*Math.cos(2*Math.PI*i/Math.max(1,frame.length-1)))}
 const rms=Math.sqrt(energy/frame.length);if(rms<0.004*(1.5-sensitivity))return []
 for(let i=1,j=0;i<n;i++){let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){const t=re[i];re[i]=re[j];re[j]=t}}
 for(let len=2;len<=n;len*=2){const ang=-2*Math.PI/len;const wr=Math.cos(ang),wi=Math.sin(ang);for(let i=0;i<n;i+=len){let r=1,q=0;for(let j=0;j<len/2;j++){const a=i+j,b=a+len/2;const x=re[b]*r-im[b]*q,y=re[b]*q+im[b]*r;re[b]=re[a]-x;im[b]=im[a]-y;re[a]+=x;im[a]+=y;const next=r*wr-q*wi;q=r*wi+q*wr;r=next}}}
 const mag=Float64Array.from(re.subarray(0,n/2),(v,i)=>Math.hypot(v,im[i]))
 const peaks:{hz:number;amplitude:number;midi:number}[]=[]
 let strongest=0
 for(let k=Math.ceil(55*n/rate);k<Math.min(mag.length-1,Math.floor(1760*n/rate));k++){
  if(mag[k]<=mag[k-1]||mag[k]<mag[k+1])continue
  const a=Math.log(mag[k-1]+1e-9),b=Math.log(mag[k]+1e-9),c=Math.log(mag[k+1]+1e-9),den=a-2*b+c
  const hz=(k+(Math.abs(den)>1e-8?clamp(0.5*(a-c)/den,-0.5,0.5):0))*rate/n
  const midi=Math.round(pitchOf(hz));if(midi<33||midi>96)continue
  strongest=Math.max(strongest,mag[k]);peaks.push({hz,midi,amplitude:mag[k]})
 }
 if(strongest<=0)return []
 const selected:typeof peaks=[]
 const floor=strongest*(0.22-0.13*sensitivity)
 for(const p of peaks.filter(p=>p.amplitude>=floor).sort((a,b)=>a.hz-b.hz)){
  if(selected.some(q=>q.midi===p.midi))continue
  const harmonic=selected.some(q=>{const ratio=p.hz/q.hz,h=Math.round(ratio);return h>=2&&h<=8&&Math.abs(ratio-h)<0.045*h&&p.amplitude<q.amplitude*0.9})
  if(!harmonic)selected.push(p)
 }
 return selected.sort((a,b)=>b.amplitude-a.amplitude).slice(0,6).map(p=>({midi:p.midi,confidence:clamp(p.amplitude/strongest,0,1),velocity:clamp(Math.sqrt(rms*p.amplitude/strongest)*1.3,0.1,1)}))
}
export function transcribePCM(pcm:Float32Array,rate:number,options:TranscriptionOptions=DEFAULT_TRANSCRIPTION,onProgress?:(fraction:number)=>void):NoteEvent[]{
 if(!Number.isFinite(rate)||rate<8000||rate>48000)throw Error('Unsupported analysis sample rate')
 const window=options.mode==='chords'?2048:1024, hop=Math.round(rate*0.025)
 const minDuration=clamp(options.minDuration,0.05,0.5), sensitivity=clamp(options.sensitivity,0,1)
 const notes:NoteEvent[]=[]
 type Active={start:number;last:number;frames:number;velocity:number}
 const active=new Map<number,Active>()
 const duration=pcm.length/rate
 const frame=new Float32Array(window)
 const close=(midi:number,a:Active)=>{const end=Math.min(duration,a.last+hop/rate),length=end-a.start;if(length>=minDuration&&a.frames>=3)notes.push({id:0,midi,time:a.start,duration:length,velocity:clamp(a.velocity/a.frames,0.1,1),track:0});active.delete(midi)}
 for(let center=0;center<pcm.length;center+=hop){
  frame.fill(0);const start=center-(window>>1),from=Math.max(0,start),to=Math.min(pcm.length,start+window);frame.set(pcm.subarray(from,to),from-start)
  const time=center/rate
  const pitches=options.mode==='chords'?detectChords(frame,rate,sensitivity):detectMelody(frame,rate,sensitivity)
  const found=new Set(pitches.map(p=>p.midi))
  for(const [midi,a] of active){if(!found.has(midi)&&time-a.last>hop/rate*2.1)close(midi,a)}
  for(const p of pitches){const a=active.get(p.midi);if(a){a.last=time;a.frames++;a.velocity+=p.velocity}else active.set(p.midi,{start:Math.max(0,time-hop/rate/2),last:time,frames:1,velocity:p.velocity})}
  if(center%(hop*40)===0)onProgress?.(center/pcm.length)
 }
 for(const [midi,a] of active)close(midi,a)
 onProgress?.(1)
 return notes.sort((a,b)=>a.time-b.time||a.midi-b.midi).map((n,id)=>({...n,id}))
}
export function transcriptionSong(notes:NoteEvent[],name:string):ParsedSong{
 return {name,duration:notes.reduce((m,n)=>Math.max(m,n.time+n.duration),0),notes,pedals:[],controls:[],tracks:[{name:'Transcribed audio',hasNotes:notes.length>0,channel:0,program:0,instrumentName:'Acoustic Grand Piano',instrumentFamily:'piano',percussion:false}]}
}
