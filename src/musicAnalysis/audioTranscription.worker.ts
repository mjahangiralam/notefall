import { transcribePCM, type TranscriptionOptions } from './audioTranscription'
self.onmessage=(event:MessageEvent<{pcm:Float32Array;rate:number;options:TranscriptionOptions}>)=>{
 try{const {pcm,rate,options}=event.data;const notes=transcribePCM(pcm,rate,options,progress=>self.postMessage({kind:'progress',progress}));self.postMessage({kind:'done',notes})}
 catch(e){self.postMessage({kind:'error',message:e instanceof Error?e.message:String(e)})}
}
