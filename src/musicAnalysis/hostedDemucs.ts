/** Public Gradio Space. Explicit user opt-in is required by the caller.
 * No auth, private tokens, proxy, or retries against exhausted quotas. */
export const DEMUCS_SPACE='https://dilshaniru-music-separation.hf.space'
export const DEMUCS_PAGE='https://huggingface.co/spaces/DilshanIRU/music-separation'
export const HOSTED_LIMIT=50*1024*1024
type Endpoint={parameters?:{component?:string;label?:string;parameter_has_default?:boolean}[];returns?:{component?:string;label?:string}[]}
export function discoverDemucsEndpoint(info:unknown):{name:string;vocalsIndex:number;instrumentalIndex:number}{
 const endpoints=(info as {named_endpoints?:Record<string,Endpoint>}|null)?.named_endpoints
 for(const [name,spec] of Object.entries(endpoints??{})){
  if(!/^\/[a-zA-Z0-9_-]+$/.test(name)||!Array.isArray(spec.parameters)||!Array.isArray(spec.returns))continue
  if(spec.parameters.length!==1||spec.parameters[0].component?.toLowerCase()!=='audio'||spec.returns.length!==2||spec.returns.some(r=>r.component?.toLowerCase()!=='audio'))continue
  const labels=spec.returns.map(r=>(r.label??'').toLowerCase().replace(/[_-]/g,' '))
  const instrumentalIndex=labels.findIndex(l=>/no vocals|instrumental|accompaniment/.test(l))
  const vocalsIndex=labels.findIndex((l,i)=>i!==instrumentalIndex&&/vocals?|voice/.test(l))
  if(vocalsIndex>=0&&instrumentalIndex>=0)return {name,vocalsIndex,instrumentalIndex}
 }
 throw Error('The Hugging Face Space does not expose the expected two-stem audio API. Import separated stems instead.')
}
async function request(url:string,signal:AbortSignal,options:RequestInit={}){
 let res:Response
 try{res=await fetch(url,{...options,signal,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'})}
 catch(e){if(signal.aborted)throw e;throw Error('Could not connect to the public Hugging Face Space (it may be sleeping, offline, or blocking cross-origin requests).')}
 if(!res.ok){if(res.status===429||res.status===403)throw Error('The public Space rejected this request or its free quota is exhausted. Try later or import stems.')
  throw Error('Hugging Face returned HTTP '+res.status+'. Try later or import stems.')}
 return res
}
function outputUrl(value:unknown):string{
 const obj=value as {url?:unknown;path?:unknown}|null
 if(typeof obj?.url!=='string')throw Error('The Space did not return downloadable audio.')
 const url=new URL(obj.url,DEMUCS_SPACE)
 if(url.origin!==DEMUCS_SPACE||url.protocol!=='https:'||url.username||url.password||!/^\/(?:gradio_api\/)?file=/.test(url.pathname))throw Error('The Space returned an unexpected download URL.')
 return url.href
}
/** Gradio's public POST /call/name + GET /call/name/id SSE protocol.
 * Stream parsing supports heartbeats and chunked CRLF or LF boundaries. */
export async function readDemucsResult(response:Response,status:(s:string)=>void):Promise<unknown[]>{
 if(!response.body)throw Error('No response stream from Hugging Face.')
 const reader=response.body.getReader(),decoder=new TextDecoder();let buffer=''
 try{
  while(true){
   const {value,done}=await reader.read()
   buffer+=decoder.decode(value,{stream:!done})
   if(buffer.length>1024*1024)throw Error('Unexpectedly large response from Hugging Face.')
   let match:RegExpMatchArray|null
   while((match=buffer.match(/\r?\n\r?\n/))){
    const index=match.index!,block=buffer.slice(0,index);buffer=buffer.slice(index+match[0].length)
    const lines=block.split(/\r?\n/),event=lines.find(l=>l.startsWith('event:'))?.slice(6).trim(),data=lines.filter(l=>l.startsWith('data:')).map(l=>l.slice(5).trimStart()).join('\n')
    if(event==='error'){let detail='';try{const d=JSON.parse(data);if(typeof d==='string')detail=d.slice(0,200);else if(typeof d?.error==='string')detail=d.error.slice(0,200)}catch{}throw Error('Hugging Face separation failed. '+(detail||'The Space may be busy or out of GPU quota.'))}
    if(event==='complete'){const outputs:unknown=JSON.parse(data);if(!Array.isArray(outputs)||outputs.length!==2)throw Error('Expected two audio stems.');return outputs}
    status('Hugging Face · queued or separating audio…')
   }
   if(done)throw Error('The Space ended the job without returning two stems.')
  }
 }finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
}
async function downloadStem(value:unknown,name:string,signal:AbortSignal){
 const res=await request(outputUrl(value),signal),length=Number(res.headers.get('content-length')??0)
 if(length>200*1024*1024)throw Error('Returned stem is too large.')
 const type=res.headers.get('content-type')??''
 if(!/^(audio\/|application\/octet-stream)/i.test(type))throw Error('The Space returned a non-audio file.')
 if(!res.body)throw Error('Empty stem download.')
 const reader=res.body.getReader(),chunks:Uint8Array<ArrayBuffer>[]=[];let total=0
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>200*1024*1024)throw Error('Returned stem exceeds 200 MB.');chunks.push(new Uint8Array(value))}}finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
 if(total<44)throw Error('Returned stem is empty.')
 return new File(chunks,name,{type:'audio/wav'})
}
export async function separateHosted(file:File,signal:AbortSignal,status:(s:string)=>void):Promise<{file:File;role:'vocals'|'no_vocals'}[]>{
 if(file.size<=0||file.size>HOSTED_LIMIT)throw Error('Choose an audio file up to 50 MiB for the public Space.')
 status('Checking Hugging Face API…')
 const info=await request(DEMUCS_SPACE+'/gradio_api/info',signal)
 const endpoint=discoverDemucsEndpoint(await info.json())
 // Upload with a generic filename, so the original song title is not sent.
 const ext=file.name.match(/\.(wav|mp3|m4a|flac|ogg|aac|aiff)$/i)?.[0].toLowerCase()??'.wav'
 const form=new FormData();form.append('files',file,'input'+ext)
 status('Uploading audio to Hugging Face…')
 const upload=await request(DEMUCS_SPACE+'/gradio_api/upload',signal,{method:'POST',body:form})
 const paths:unknown=await upload.json()
 if(!Array.isArray(paths)||paths.length!==1||typeof paths[0]!=='string'||!paths[0].startsWith('/'))throw Error('The Space did not return an upload reference.')
 status('Submitting separation job…')
 const route=DEMUCS_SPACE+'/gradio_api/call'+endpoint.name
 const call=await request(route,signal,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({data:[{path:paths[0],orig_name:'input'+ext,meta:{_type:'gradio.FileData'}}]})})
 const job=await call.json() as {event_id?:string}
 if(typeof job.event_id!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(job.event_id))throw Error('Invalid Hugging Face job ID.')
 status('Hugging Face · waiting for separation…')
 const outputs=await readDemucsResult(await request(route+'/'+job.event_id,signal),status)
 status('Downloading vocal and instrumental stems…')
 const vocals=await downloadStem(outputs[endpoint.vocalsIndex],'vocals.wav',signal)
 const instrumental=await downloadStem(outputs[endpoint.instrumentalIndex],'no_vocals.wav',signal)
 return [{file:vocals,role:'vocals'},{file:instrumental,role:'no_vocals'}]
}
