/** Passive post-mix analyser. No additional audible signal is routed. */
type Tap={input:GainNode;analyzers:AnalyserNode[];samples:Float32Array<ArrayBuffer>}
const taps=new WeakMap<BaseAudioContext,Tap>()
let live:Tap|null=null,offline:AudioBuffer|null=null,level=0
export function connectReactiveAudio(source:AudioNode){
 const ctx=source.context
 if(typeof OfflineAudioContext!=='undefined'&&ctx instanceof OfflineAudioContext)return
 let tap=taps.get(ctx)
 if(!tap){
  const input=ctx.createGain(),split=ctx.createChannelSplitter(2),analyzers=[ctx.createAnalyser(),ctx.createAnalyser()]
  input.connect(split)
  analyzers.forEach((a,i)=>{a.fftSize=1024;split.connect(a,i)})
  tap={input,analyzers,samples:new Float32Array(1024)}
  taps.set(ctx,tap)
 }
 source.connect(tap.input);live=tap
}
export function setReactiveExportBuffer(buffer:AudioBuffer|null){offline=buffer;level=0}
export function reactiveLevel(time:number,dt:number,exporting:boolean,sensitivity:number):number{
 let energy=0,n=0
 if(exporting){
  if(offline){const end=Math.max(0,Math.min(offline.length,Math.round(time*offline.sampleRate))),start=Math.max(0,end-Math.round(.045*offline.sampleRate))
   for(let c=0;c<offline.numberOfChannels;c++){const data=offline.getChannelData(c);for(let i=start;i<end;i+=4){energy+=data[i]*data[i];n++}}
  }
 }else if(live&&live.input.context.state==='running'){
  for(const a of live.analyzers){a.getFloatTimeDomainData(live.samples);for(const v of live.samples){energy+=v*v;n++}}
 }
 const target=Math.min(1,Math.sqrt(energy/Math.max(1,n))*Math.max(0,sensitivity)*10)
 const step=Math.max(.001,Math.min(.2,dt))
 level+=(target-level)*(1-Math.exp(-step/(target>level?.035:.18)))
 return level
}
