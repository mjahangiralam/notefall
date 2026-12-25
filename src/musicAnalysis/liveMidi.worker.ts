import {detectMelody} from './audioTranscription'
import {LiveMidiTracker} from './liveMidiTracker'
let tracker=new LiveMidiTracker(),sensitivity=.5,lastReport=-1
type Message={kind:'init';sensitivity:number;minimum:number}|{kind:'frame';pcm:Float32Array;rate:number;time:number}|{kind:'finish';time:number}
self.onmessage=(event:MessageEvent<Message>)=>{
 try{
  const m=event.data
  if(m.kind==='init'){tracker=new LiveMidiTracker(m.minimum);sensitivity=m.sensitivity;lastReport=-1;return}
  if(m.kind==='finish'){self.postMessage({kind:'done',notes:tracker.finish(m.time)});return}
  let energy=0
  for(const x of m.pcm)energy+=x*x
  const rms=Math.sqrt(energy/m.pcm.length)
  const pitch=detectMelody(m.pcm,m.rate,sensitivity)[0]??null
  tracker.push(m.time,pitch)
  if(m.time-lastReport>=.04){lastReport=m.time;self.postMessage({kind:'live',...tracker.snapshot(),rms})}
 }catch(e){self.postMessage({kind:'error',message:e instanceof Error?e.message:String(e)})}
}
