import type {NoteEvent} from '../midi/types'
import {clipChunkNotes} from './transcriptionCleanup'
export type NeuralEvent={startTimeSeconds:number;durationSeconds:number;pitchMidi:number;amplitude:number}
type Runtime={
 BasicPitch:new(url:string)=>{model:Promise<unknown>;evaluateModel(pcm:Float32Array,onBatch:(f:number[][],o:number[][],c:number[][])=>void,onProgress:(p:number)=>void):Promise<void>}
 setBackend(name:string):Promise<boolean>
 ready():Promise<void>
 engine():{startScope():void;endScope():void}
 outputToNotesPoly(frames:number[][],onsets:number[][],onset:number,frame:number,minLen:number,inferOnsets:boolean,maxFreq:number|null,minFreq:number|null):unknown[]
 noteFramesToTime(notes:unknown[]):NeuralEvent[]
}
const clamp=(v:number,a:number,b:number)=>Math.min(b,Math.max(a,v))
export function normalizeNeuralNotes(events:NeuralEvent[],duration:number,minDuration:number,offset=0):NoteEvent[]{
 return events.filter(e=>Number.isFinite(e.startTimeSeconds)&&Number.isFinite(e.durationSeconds)&&Number.isFinite(e.amplitude)&&Number.isInteger(e.pitchMidi)&&e.pitchMidi>=21&&e.pitchMidi<=108).map(e=>{
 const start=clamp(e.startTimeSeconds+offset,0,duration),end=clamp(e.startTimeSeconds+e.durationSeconds+offset,start,duration)
 return {id:0,midi:e.pitchMidi,time:start,duration:end-start,velocity:clamp(e.amplitude,.05,1),track:0}
 }).filter(n=>n.duration>=minDuration).sort((a,b)=>a.time-b.time||a.midi-b.midi).map((n,id)=>({...n,id}))
}
export function tidyTranscription(notes:NoteEvent[]):NoteEvent[]{
 // Merge only near-identical overlaps of the same pitch; preserve separate attacks.
 const byPitch=new Map<number,NoteEvent[]>()
 for(const n of notes){const group=byPitch.get(n.midi)??[];group.push({...n});byPitch.set(n.midi,group)}
 const result:NoteEvent[]=[]
 for(const group of byPitch.values()){
  group.sort((a,b)=>a.time-b.time)
  let prev:NoteEvent|undefined
  for(const n of group){if(prev&&n.time-prev.time<.055&&n.time<prev.time+prev.duration){prev.duration=Math.max(prev.time+prev.duration,n.time+n.duration)-prev.time;prev.velocity=Math.max(prev.velocity,n.velocity)}else{result.push(n);prev=n}}
 }
 return result.sort((a,b)=>a.time-b.time||a.midi-b.midi).map((n,id)=>({...n,id}))
}
export async function transcribeNeural(pcm:Float32Array,rate:number,options:{minDuration:number;sensitivity:number},progress:(p:number)=>void,status:(s:string)=>void):Promise<NoteEvent[]>{
 if(rate!==22050)throw Error('Neural transcription requires 22.05 kHz mono audio.')
 if(pcm.length<rate*.1)return []
 status('Loading neural transcription model…')
 const url=new URL('/neural-transcription/runtime.mjs',self.location.origin).href
 const tf=await import(/* @vite-ignore */ url) as Runtime
 // CPU is supported in workers without relying on an additional WebGL context.
 if(!await tf.setBackend('cpu'))throw Error('Neural CPU backend unavailable.')
 await tf.ready()
 const model=new tf.BasicPitch(new URL('/neural-transcription/model.json',self.location.origin).href)
 await model.model
 const duration=pcm.length/rate,chunk=30*rate,overlap=2*rate,all:NoteEvent[]=[]
 const sensitivity=clamp(options.sensitivity,0,1),onset=.70-.32*sensitivity,frame=.43-.24*sensitivity
 // Keep short candidate fragments until global cleanup; minimum duration is applied after stitching.
 const minDuration=Math.min(.035,clamp(options.minDuration,.025,.5))
 for(let pos=0;pos<pcm.length;pos+=chunk){
  const start=Math.max(0,pos-overlap),end=Math.min(pcm.length,pos+chunk+overlap),frames:number[][]=[],onsets:number[][]=[]
  status('Neural transcription · segment '+(Math.floor(pos/chunk)+1)+' / '+Math.ceil(pcm.length/chunk))
  tf.engine().startScope()
  try{
   await model.evaluateModel(pcm.subarray(start,end),(f,o)=>{frames.push(...f);onsets.push(...o)},p=>progress(Math.min(.97,(pos+p*Math.min(chunk,pcm.length-pos))/pcm.length*.97)))
   if(frames.length){
    const events=tf.noteFramesToTime(tf.outputToNotesPoly(frames,onsets,onset,frame,Math.max(3,Math.round(minDuration*22050/256)),true,null,null))
    // Use central time ownership, not onset ownership: carry notes across each seam.
    const lower=pos/rate,upper=Math.min(pcm.length,pos+chunk)/rate
    all.push(...clipChunkNotes(normalizeNeuralNotes(events,duration,minDuration,start/rate),lower,upper))
   }
  }finally{tf.engine().endScope()}
 }
 progress(1)
 return all
}
