import {transcribeNeural} from './neuralTranscription'
import {cleanupTranscription,type CleanupMode} from './transcriptionCleanup'
import {dominantLine,transcribeDrums,type StemRole} from './stemTranscription'
self.onmessage=async(e:MessageEvent<{pcm:Float32Array;rate:number;role:StemRole;minDuration:number;sensitivity:number;cleanup:CleanupMode;mono:boolean}>)=>{
 try{
  const {pcm,rate,role,minDuration,sensitivity,cleanup,mono}=e.data
  const progress=(progress:number)=>self.postMessage({kind:'progress',progress})
  let peak=0;for(const x of pcm)peak=Math.max(peak,Math.abs(x))
  if(peak<.0003){self.postMessage({kind:'done',notes:[],detected:0});return}
  if(role==='drums'){const notes=transcribeDrums(pcm,rate,sensitivity);self.postMessage({kind:'done',notes,detected:notes.length});return}
  // Preserve source timing, but help quiet isolated stems reach the model's input range.
  const gain=Math.min(5,.85/peak)
  if(gain>1)for(let i=0;i<pcm.length;i++)pcm[i]*=gain
  const raw=await transcribeNeural(pcm,rate,{minDuration,sensitivity},p=>progress(p*.95),message=>self.postMessage({kind:'status',message}))
  self.postMessage({kind:'status',message:'Checking note continuity…'})
  const cleaned=cleanupTranscription(raw,pcm,rate,cleanup,minDuration)
  const notes=mono?dominantLine(cleaned):cleaned
  progress(1);self.postMessage({kind:'done',notes,detected:raw.length})
 }catch(e){self.postMessage({kind:'error',message:e instanceof Error?e.message:String(e)})}
}
