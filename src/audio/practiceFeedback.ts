/** A short unpitched double click; not a musical note the microphone might
 * mistake for the requested pitch. Respects the master volume. */
export function playPracticeError(ctx:AudioContext,volume:number):(()=>void)|undefined {
 if(ctx.state!=='running'||!Number.isFinite(volume)||volume<=0)return
 try{
  const duration=.14,buffer=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*duration),ctx.sampleRate),samples=buffer.getChannelData(0)
  // Two softly enveloped noise pulses, no pitched oscillator or stored audio asset.
  for(let i=0;i<samples.length;i++){
   const t=i/ctx.sampleRate,local=t<.06?t:t-.075
   const envelope=local>=0&&local<.055?Math.sin(Math.PI*local/.055)**2:0
   samples[i]=(Math.random()*2-1)*envelope
  }
  const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain()
  source.buffer=buffer;filter.type='bandpass';filter.frequency.value=1050;filter.Q.value=.55
  gain.gain.value=.12*Math.min(1,Math.max(0,volume))
  source.connect(filter);filter.connect(gain);gain.connect(ctx.destination)
  let ended=false
  source.onended=()=>{ended=true;source.disconnect();filter.disconnect();gain.disconnect()}
  source.start()
  return ()=>{if(!ended)try{source.stop()}catch{}}
 }catch{return undefined}
}
