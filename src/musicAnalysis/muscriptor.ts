/** MuScriptor's documented FastAPI protocol; only configured, authorized hosts.
 * Model choice maps to distinct server deployments, not an unsupported form field. */
export type ModelSize='hosted'|'small'|'medium'|'large'
export const MODEL_SIZES:ModelSize[]=['hosted','small','medium','large']
export const HOSTED_ENDPOINT='/api/muscriptor'
export const HOSTED_MAX_SECONDS=90
export const DEMO_URL='https://muscriptor.kyutai.org/'
export type StreamNote={id:number;pitch:number;start:number;end:number|null;instrument:string;received:number}
export type StreamEvent={type:'start';index:number;pitch:number;start_time:number;instrument:string}|{type:'end';start_event_index:number;end_time:number}|{type:'progress';completed:number;total:number}|{type:'transcription_complete';data:string}
const MAX_NOTES=100000,MAX_SECONDS=600
export function approvedEndpoint(value:unknown):string|null{
 if(typeof value!=='string'||!value.trim())return null
 try{const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.pathname!=='/')return null;return u.origin}catch{return null}
}
export function eventValue(value:unknown):StreamEvent|null{
 if(!value||typeof value!=='object')return null
 const e=value as Record<string,unknown>
 const num=(v:unknown,lo:number,hi:number)=>typeof v==='number'&&Number.isFinite(v)&&v>=lo&&v<=hi
 const idx=(v:unknown)=>num(v,0,MAX_NOTES*2)&&Number.isInteger(v)
 if(e.type==='start'&&idx(e.index)&&num(e.pitch,0,127)&&Number.isInteger(e.pitch)&&num(e.start_time,0,MAX_SECONDS+5)&&typeof e.instrument==='string'&&e.instrument.length<=80)return e as StreamEvent
 if(e.type==='end'&&idx(e.start_event_index)&&num(e.end_time,0,MAX_SECONDS+5))return e as StreamEvent
 if(e.type==='progress'&&num(e.completed,0,MAX_NOTES)&&num(e.total,1,MAX_NOTES))return e as StreamEvent
 if(e.type==='transcription_complete'&&typeof e.data==='string'&&e.data.length<=16*1024*1024)return e as StreamEvent
 return null
}
export class StreamNotes {
 notes=new Map<number,StreamNote>()
 apply(e:StreamEvent,received:number){
  if(e.type==='start'){
   if(this.notes.size>=MAX_NOTES)throw Error('Transcription note limit exceeded.')
   if(!this.notes.has(e.index))this.notes.set(e.index,{id:e.index,pitch:e.pitch,start:e.start_time,end:null,instrument:e.instrument,received})
  }else if(e.type==='end'){
   const n=this.notes.get(e.start_event_index)
   if(n&&e.end_time>n.start)n.end=e.end_time
  }
 }
}
export function midiBytes(data:string):ArrayBuffer{
 if(!/^[A-Za-z0-9+/]+={0,2}$/.test(data)||data.length%4!==0)throw Error('Invalid MIDI encoding.')
 const raw=atob(data)
 if(raw.length<14||raw.slice(0,4)!=='MThd')throw Error('The server did not return a MIDI file.')
 return Uint8Array.from(raw,c=>c.charCodeAt(0)).buffer
}
export async function consumeStream(response:Response,onEvent:(event:StreamEvent)=>void):Promise<ArrayBuffer>{
 if(!response.ok)throw Error('MuScriptor returned HTTP '+response.status+(response.status===503?' (server busy).':''))
 if(!response.body||!response.headers.get('content-type')?.includes('text/event-stream'))throw Error('Expected a streaming MuScriptor response.')
 const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='',midi:ArrayBuffer|null=null
 try{
  while(true){
   const {done,value}=await reader.read()
   buffer+=decoder.decode(value,{stream:!done})
   if(buffer.length>18*1024*1024)throw Error('Response exceeded the size limit.')
   let match:RegExpMatchArray|null
   while((match=buffer.match(/\r?\n\r?\n/))){
    const block=buffer.slice(0,match.index!),lines=block.split(/\r?\n/)
    buffer=buffer.slice(match.index!+match[0].length)
    const data=lines.filter(l=>l.startsWith('data:')).map(l=>l.slice(5).trimStart()).join('\n')
    if(!data)continue
    const e=eventValue(JSON.parse(data))
    if(!e)continue
    onEvent(e)
    if(e.type==='transcription_complete'){midi=midiBytes(e.data);return midi}
   }
   if(done)break
  }
  throw Error('MuScriptor ended the stream before returning a MIDI file.')
 }finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
}
export async function inspectEndpoint(endpoint:string,signal:AbortSignal):Promise<string[]>{
 const opts={signal,credentials:'omit' as const,referrerPolicy:'no-referrer' as const,redirect:'error' as const}
 const route=(action:string)=>endpoint===HOSTED_ENDPOINT?endpoint+'?action='+action:endpoint+'/'+action
 const health=await fetch(route('health'),opts)
 if(!health.ok||(await health.json()).status!=='ok')throw Error('Configured MuScriptor server is unavailable.')
 const instruments=await fetch(route('instruments'),opts)
 if(!instruments.ok)throw Error('Could not obtain supported instrument groups.')
 const value=(await instruments.json()).instruments
 if(!Array.isArray(value)||value.length>256||!value.every((v:unknown)=>typeof v==='string'&&/^[a-zA-Z0-9_ -]{1,80}$/.test(v)))throw Error('Invalid instrument list from configured server.')
 return value
}
export async function transcribeMuscriptor(endpoint:string,file:File,groups:string[],signal:AbortSignal,onEvent:(e:StreamEvent)=>void){
 if(endpoint===HOSTED_ENDPOINT){
  if(file.size>44+16000*2*HOSTED_MAX_SECONDS)throw Error('Hosted research mode accepts up to 90 seconds of WAV.')
  const bytes=new Uint8Array(await file.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384))
  const response=await fetch(HOSTED_ENDPOINT+'?action=transcribe',{method:'POST',body:JSON.stringify({audio:btoa(binary),instruments:groups,consent:true}),headers:{'Content-Type':'application/json'},signal,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'})
  return consumeStream(response,onEvent)
 }
 if(!approvedEndpoint(endpoint))throw Error('No approved model endpoint configured.')
 if(file.size<=0||file.size>50*1024*1024)throw Error('Upload limit is 50 MiB.')
 const form=new FormData();form.append('file',file,'input.wav')
 for(const group of groups)form.append('instruments',group)
 form.append('detect_tempo','best-effort')
 const response=await fetch(endpoint+'/transcribe',{method:'POST',body:form,signal,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'})
 return consumeStream(response,onEvent)
}
/** Local acoustic summary, not a genre classifier or LLM caption. */
export function describePCM(pcm:Float32Array,rate:number,originalChannels:number){
 let sum=0,peak=0,quiet=0,energy=0,previous=0,attacks=0
 const hop=Math.round(rate*.05)
 for(let i=0;i<pcm.length;i++){
  const x=pcm[i];sum+=x*x;peak=Math.max(peak,Math.abs(x));energy+=x*x
  if((i+1)%hop===0){const rms=Math.sqrt(energy/hop);if(rms<.005)quiet++;if(previous>.001&&rms>previous*2.2&&rms>.015)attacks++;previous=rms;energy=0}
 }
 const duration=pcm.length/rate,rms=Math.sqrt(sum/Math.max(1,pcm.length))
 return {duration,description:'Duration '+duration.toFixed(1)+' s; '+originalChannels+' source channel(s); average RMS '+(20*Math.log10(Math.max(1e-6,rms))).toFixed(1)+' dBFS; peak '+(20*Math.log10(Math.max(1e-6,peak))).toFixed(1)+' dBFS; '+Math.round(100*quiet/Math.max(1,Math.floor(pcm.length/hop)))+'% quiet windows; '+attacks+' coarse energy rises. Instrumentation and genre are not inferred.'}
}
export function waveFile(pcm:Float32Array,rate:number){
 const buffer=new ArrayBuffer(44+pcm.length*2),d=new DataView(buffer)
 const tag=(at:number,s:string)=>{for(let i=0;i<s.length;i++)d.setUint8(at+i,s.charCodeAt(i))}
 tag(0,'RIFF');d.setUint32(4,buffer.byteLength-8,true);tag(8,'WAVE');tag(12,'fmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,rate,true);d.setUint32(28,rate*2,true);d.setUint16(32,2,true);d.setUint16(34,16,true);tag(36,'data');d.setUint32(40,pcm.length*2,true)
 for(let i=0;i<pcm.length;i++)d.setInt16(44+i*2,Math.round(Math.max(-1,Math.min(1,pcm[i]))*32767),true)
 return new File([buffer],'input.wav',{type:'audio/wav'})
}
