// Captures short analysis windows only; never plays or stores microphone audio.
class NoteFallMicMidi extends AudioWorkletProcessor {
 constructor(){
  super();
  this.stride=Math.max(1,Math.round(sampleRate/11025));
  this.rate=sampleRate/this.stride;
  this.window=new Float32Array(1024);
  this.hop=Math.round(this.rate*.02);
  this.count=0;this.sum=0;this.n=0;
 }
 process(inputs,outputs){
  const out=outputs[0];if(out)for(const c of out)c.fill(0);
  const input=inputs[0]?.[0];if(!input)return true;
  for(let i=0;i<input.length;i++){
   this.sum+=input[i];this.n++;
   if(this.n===this.stride){
    this.window[this.count%1024]=this.sum/this.stride;this.sum=0;this.n=0;this.count++;
    if(this.count>=1024&&(this.count-1024)%this.hop===0){
     const pcm=new Float32Array(1024),p=this.count%1024;
     pcm.set(this.window.subarray(p));pcm.set(this.window.subarray(0,p),1024-p);
     this.port.postMessage({pcm,rate:this.rate,time:(this.count-512)/this.rate},[pcm.buffer]);
    }
   }
  }
  return true;
 }
}
registerProcessor('nf-mic-midi',NoteFallMicMidi);
