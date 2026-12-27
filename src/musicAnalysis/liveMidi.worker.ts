import {detectMelody,detectChords} from './audioTranscription'
import {LiveMidiTracker} from './liveMidiTracker'
import {PolyphonicLiveTracker} from './polyphonicLiveTracker'
let mono=new LiveMidiTracker(),poly=new PolyphonicLiveTracker(),mode:'melody'|'chords'='melody',sensitivity=.5,lastReport=-1
type Message={kind:'init';sensitivity:number;minimum:number;mode?:'melody'|'chords'}|{kind:'frame';pcm:Float32Array;rate:number;time:number}|{kind:'finish';time:number}
self.onmessage=(event:MessageEvent<Message>)=>{
 try{
  const m=event.data
  if(m.kind==='init'){mono=new LiveMidiTracker(m.minimum);poly=new PolyphonicLiveTracker(m.minimum);mode=m.mode??'melody';sensitivity=m.sensitivity;lastReport=-1;return}
  if(m.kind==='finish'){self.postMessage({kind:'done',notes:mode==='chords'?poly.finish(m.time):mono.finish(m.time)});return}
  let energy=0;for(const x of m.pcm)energy+=x*x
  const rms=Math.sqrt(energy/m.pcm.length)
  if(mode==='chords')poly.push(m.time,detectChords(m.pcm,m.rate,sensitivity))
  else mono.push(m.time,detectMelody(m.pcm,m.rate,sensitivity)[0]??null)
  if(m.time-lastReport>=.04){lastReport=m.time;const s=mono.snapshot();self.postMessage({kind:'live',...(mode==='chords'?poly.snapshot():{...s,activeNotes:s.active?[s.active]:[]}),rms})}
 }catch(e){self.postMessage({kind:'error',message:e instanceof Error?e.message:String(e)})}
}
