import {UPSTREAM,permittedOrigin,validateRequest} from '../server/muscriptorProxy.mjs'
// A warm-instance throttle is intentionally conservative; upstream also enforces
// single-job concurrency. This is not a distributed or authenticated quota.
let active=false,lastStarted=0
const options=signal=>({signal,redirect:'error',headers:{Accept:'application/json'}})
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 const action=req.query?.action
 if(req.method==='GET'&&(action==='health'||action==='instruments')){
  try{
   const upstream=await fetch(UPSTREAM+'/'+action,options(AbortSignal.timeout(12000)))
   if(!upstream.ok){res.status(503).json({error:'Hosted MuScriptor metadata unavailable.'});return}
   const data=await upstream.json()
   if(action==='health'){res.status(data?.status==='ok'?200:503).json({status:data?.status==='ok'?'ok':'unavailable',model:'official hosted; size unknown'});return}
   const groups=data?.instruments
   if(!Array.isArray(groups)||groups.length>256||!groups.every(g=>typeof g==='string'&&/^[a-zA-Z0-9_ -]{1,80}$/.test(g)))throw Error('Invalid metadata')
   res.status(200).json({instruments:groups})
  }catch{res.status(503).json({error:'Hosted MuScriptor unavailable.'})}
  return
 }
 if(req.method!=='POST'||action!=='transcribe'){res.setHeader('Allow','GET, POST');res.status(405).json({error:'Method not allowed.'});return}
 if(!permittedOrigin(req.headers)){res.status(403).json({error:'Use the NoteFall research interface.'});return}
 if(!String(req.headers['content-type']||'').toLowerCase().startsWith('application/json')){res.status(415).json({error:'Expected JSON audio request.'});return}
 let form
 try{form=validateRequest(typeof req.body==='string'?JSON.parse(req.body):req.body)}catch(e){res.status(400).json({error:e.message});return}
 if(active||Date.now()-lastStarted<15000){res.setHeader('Retry-After','15');res.status(503).json({error:'Research gateway busy. Try manually later.'});return}
 active=true;lastStarted=Date.now()
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),110000)
 const disconnect=()=>controller.abort()
 res.on('close',disconnect)
 let reader
 try{
  // No upstream client impersonation, client ID, credentials, origin spoofing,
  // automatic retries, or filename/descriptor forwarding.
  const upstream=await fetch(UPSTREAM+'/transcribe',{method:'POST',body:form,signal:controller.signal,redirect:'error',headers:{Accept:'text/event-stream'}})
  if(!upstream.ok){res.status([400,403,413,422,429,503].includes(upstream.status)?upstream.status:502).json({error:upstream.status===503?'Official MuScriptor server busy. Try manually later.':'Hosted MuScriptor rejected the request.'});return}
  if(!upstream.body||!upstream.headers.get('content-type')?.includes('text/event-stream')){res.status(502).json({error:'Unexpected upstream response.'});return}
  res.statusCode=200;res.setHeader('Content-Type','text/event-stream; charset=utf-8');res.setHeader('X-Accel-Buffering','no');res.flushHeaders?.()
  reader=upstream.body.getReader();let total=0
  while(!controller.signal.aborted){
   const {value,done}=await reader.read();if(done)break
   total+=value.byteLength;if(total>18*1024*1024)throw Error('Response limit exceeded.')
   if(!res.write(Buffer.from(value)))await new Promise((resolve,reject)=>{const end=()=>{res.off('drain',drain);reject(Error('Disconnected'))},drain=()=>{controller.signal.removeEventListener('abort',end);resolve()};controller.signal.addEventListener('abort',end,{once:true});res.once('drain',drain);if(controller.signal.aborted)end()})
  }
  res.end()
 }catch{
  if(!res.headersSent&&!res.destroyed)res.status(controller.signal.aborted?504:502).json({error:'Hosted transcription unavailable or timed out.'})
  else if(!res.destroyed)res.end()
 }finally{
  clearTimeout(timeout);res.off('close',disconnect);controller.abort();if(reader)await reader.cancel().catch(()=>{});active=false
 }
}
