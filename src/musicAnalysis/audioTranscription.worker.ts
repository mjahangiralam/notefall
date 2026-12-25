import { transcribePCM, type TranscriptionOptions } from './audioTranscription'
import { transcribeNeural } from './neuralTranscription'
self.onmessage=async(event:MessageEvent<{pcm:Float32Array;rate:number;options:TranscriptionOptions}>)=>{
 try{
 const {pcm,rate,options}=event.data
 const progress=(progress:number)=>self.postMessage({kind:'progress',progress})
 const notes=options.mode==='neural'?await transcribeNeural(pcm,rate,options,progress,message=>self.postMessage({kind:'status',message})):transcribePCM(pcm,rate,options,progress)
 self.postMessage({kind:'done',notes})
 }catch(e){self.postMessage({kind:'error',message:(e instanceof Error?e.message:String(e))+' — try Fast melody or Fast spectral chords if the neural model is unavailable.'})}
}
