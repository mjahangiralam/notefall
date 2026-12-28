import { transcribePCM, type TranscriptionOptions } from './audioTranscription'
import { transcribeNeural } from './neuralTranscription'
import {cleanupTranscription} from './transcriptionCleanup'
self.onmessage=async(event:MessageEvent<{pcm:Float32Array;rate:number;options:TranscriptionOptions}>)=>{
 try{
 const {pcm,rate,options}=event.data
 const progress=(progress:number)=>self.postMessage({kind:'progress',progress})
 const detected=options.mode==='neural'?await transcribeNeural(pcm,rate,options,p=>progress(p*.96),message=>self.postMessage({kind:'status',message})):transcribePCM(pcm,rate,{...options,minDuration:.05},p=>progress(p*.96))
 self.postMessage({kind:'status',message:'Checking sustained notes and repeated attacks…'})
 const notes=cleanupTranscription(detected,pcm,rate,options.cleanup??'balanced',options.minDuration)
 progress(1)
 self.postMessage({kind:'done',notes,detected:detected.length})
 }catch(e){self.postMessage({kind:'error',message:(e instanceof Error?e.message:String(e))+' — try Fast melody or Fast spectral chords if the neural model is unavailable.'})}
}
