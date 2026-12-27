// Captures short analysis windows only; never plays or stores microphone audio.
class NoteFallMicMidi extends AudioWorkletProcessor {
 constructor(options){
  super();
  this.stride=Math.max(1,Math.round(sampleRate/11025));
  this.rate=sampleRate/this.stride;
  this.size=options?.processorOptions?.chords?2048:1024;
  this.window=new Float32Array(this.size);
  this.hop=Math.round(this.rate*.02);
  this.count=0;this.sum=0;this.n=0;
 }
 process(inputs,outputs){
  const out=outputs[0];if(out)for(const c of out)c.fill(0);
  const input=inputs[0]?.[0];if(!input)return true;
  for(let i=0;i<input.length;i++){
   this.sum+=input[i];this.n++;
   if(this.n===this.stride){
    this.window[this.count%this.size]=this.sum/this.stride;this.sum=0;this.n=0;this.count++;
    if(this.count>=this.size&&(this.count-this.size)%this.hop===0){
     const pcm=new Float32Array(this.size),p=this.count%this.size;
     pcm.set(this.window.subarray(p));pcm.set(this.window.subarray(0,p),this.size-p);
     this.port.postMessage({pcm,rate:this.rate,time:(this.count-this.size/2)/this.rate},[pcm.buffer]);
    }
   }
  }
  return true;
 }
}
registerProcessor('nf-mic-midi',NoteFallMicMidi);
