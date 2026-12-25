// Stateless, anonymous MCP: bounded original MIDI generation and public information.
// No project storage, user account data, network fetches, or remote rendering.
const SITE='https://notefall.aieconlab.org'
const PROTOCOLS=['2025-11-25','2025-06-18','2025-03-26']
const number=(minimum,maximum)=>({type:'number',minimum,maximum})
const integer=(minimum,maximum)=>({type:'integer',minimum,maximum})
const object=(properties,required=[])=>({type:'object',properties,required,additionalProperties:false})
const str=(maxLength)=>({type:'string',maxLength})
const note=object({pitch:integer(0,127),start:number(0,240),duration:number(.025,60),velocity:number(.01,1),track:integer(0,7)},['pitch','start','duration'])
const track=object({name:str(60),program:integer(0,127),percussion:{type:'boolean'}},['name','program'])
const TOOLS=[
 {name:'notefall_capabilities',description:'Get the public NoteFall Studio capabilities and limitations, including how to open and export projects.',inputSchema:object({})},
 {name:'create_midi_preview',description:'Create a shareable NoteFall preview link for an original MIDI composition from explicit notes in seconds. Use for original melodies, harmony, and arrangements. User opens the link to audition and edit locally. Does not upload or save a project or render audio.',inputSchema:object({title:str(80),bpm:integer(20,300),tracks:{type:'array',minItems:1,maxItems:8,items:track},notes:{type:'array',minItems:1,maxItems:160,items:note},view:{type:'string',enum:['piano','sheet','space3d']}},['title','tracks','notes'])},
 {name:'analyze_note_sequence',description:'Analyze explicit MIDI notes supplied in seconds. Returns pitch range, duration, density, track counts and pitch classes. Does not access a user project or transcribe audio.',inputSchema:object({notes:{type:'array',minItems:1,maxItems:500,items:note}},['notes'])},
 {name:'list_cinematic_presets',description:'List the bundled cinematic styles and browser export options.',inputSchema:object({})}
].map(t=>({...t,annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false}}))
const presets=[{id:'concert',label:'Concert hall',description:'Measured camera motion and warm stage lighting'},{id:'dream',label:'Dreamlike',description:'Soft bloom and gradual camera movement'},{id:'dramatic',label:'Dramatic',description:'Stronger camera and lighting changes'}]
function checkNotes(notes,max){
 if(!Array.isArray(notes)||!notes.length||notes.length>max)throw Error('Invalid note count (maximum '+max+').')
 return notes.map(n=>{
  if(!n||!Number.isInteger(n.pitch)||n.pitch<0||n.pitch>127||!Number.isFinite(n.start)||n.start<0||n.start>240||!Number.isFinite(n.duration)||n.duration<.025||n.duration>60||n.start+n.duration>300)throw Error('Invalid note pitch or timing.')
  const velocity=n.velocity??.8,track=n.track??0
  if(!Number.isFinite(velocity)||velocity<.01||velocity>1||!Number.isInteger(track)||track<0||track>7)throw Error('Invalid note velocity or track.')
  return [n.pitch,Math.round(n.start*1000),Math.round(n.duration*1000),Math.round(velocity*127),track]
 })
}
const answer=(value)=>({content:[{type:'text',text:JSON.stringify(value)}],structuredContent:value})
export function callTool(name,args={}){
 if(name==='notefall_capabilities')return answer({website:SITE,features:['MIDI editor and visualizer','Local audio-to-MIDI','Score and orchestra views','Track mixing','Cinematic direction','WAV, stems and video export'],limitations:['Browser rendering and local files require user interaction','No remote audio upload, account access or video rendering','Audio transcription is an estimate','GeneralUser GS sample-based bank and a synthesized fallback; imported SoundFonts supported']})
 if(name==='list_cinematic_presets')return answer({presets,resolutions:['720p','1080p','4k'],frameRates:[30,60],codecs:['h264','vp9','av1'],note:'Actual encoder support depends on the browser.'})
 if(name==='analyze_note_sequence'){
  const notes=checkNotes(args.notes,500),duration=Math.max(...notes.map(n=>(n[1]+n[2])/1000)),counts=Array(12).fill(0),tracks={}
  for(const n of notes){counts[n[0]%12]++;tracks[n[4]]=(tracks[n[4]]??0)+1}
  return answer({durationSeconds:duration,noteCount:notes.length,pitchRange:[Math.min(...notes.map(n=>n[0])),Math.max(...notes.map(n=>n[0]))],notesPerSecond:notes.length/duration,pitchClassCounts:counts,trackCounts:tracks})
 }
 if(name==='create_midi_preview'){
  const notes=checkNotes(args.notes,160),title=typeof args.title==='string'?args.title.trim().slice(0,80):'',bpm=args.bpm??120,view=args.view??'piano'
  if(!title||!Number.isInteger(bpm)||bpm<20||bpm>300||!['piano','sheet','space3d'].includes(view)||!Array.isArray(args.tracks)||!args.tracks.length||args.tracks.length>8)throw Error('Invalid title, tempo, tracks or view.')
  const tracks=args.tracks.map(t=>{
   if(!t||typeof t.name!=='string'||!t.name.trim()||t.name.length>60||!Number.isInteger(t.program)||t.program<0||t.program>127)throw Error('Invalid track.')
   return [t.name,t.program,t.percussion===true?1:0]
  })
  if(notes.some(n=>n[4]>=tracks.length))throw Error('A note references a missing track.')
  const payload=Buffer.from(JSON.stringify({v:1,title,bpm,view,tracks,notes})).toString('base64url')
  if(payload.length>12000)throw Error('Preview link too long. Use fewer notes.')
  return answer({title,noteCount:notes.length,previewUrl:SITE+'/#nf-midi='+payload,description:'Open the link in NoteFall to import this original MIDI composition. No project is stored on the server.'})
 }
 throw Error('Unknown tool.')
}
export function rpc(body){
 const id=body?.id??null,ok=result=>({jsonrpc:'2.0',id,result}),err=(code,message)=>({jsonrpc:'2.0',id,error:{code,message}})
 if(!body||body.jsonrpc!=='2.0'||typeof body.method!=='string')return err(-32600,'Invalid Request')
 if(body.method.startsWith('notifications/'))return null
 if(body.method==='initialize')return ok({protocolVersion:PROTOCOLS.includes(body.params?.protocolVersion)?body.params.protocolVersion:PROTOCOLS[0],capabilities:{tools:{listChanged:false}},serverInfo:{name:'notefall-studio',version:'0.1.0'},instructions:'Tools return public information and local preview links. Do not claim access to private browser projects or remote rendering.'})
 if(body.method==='ping')return ok({})
 if(body.method==='tools/list')return ok({tools:TOOLS})
 if(body.method==='resources/list')return ok({resources:[]})
 if(body.method==='prompts/list')return ok({prompts:[]})
 if(body.method==='tools/call'){try{return ok(callTool(body.params?.name,body.params?.arguments))}catch(e){return ok({isError:true,content:[{type:'text',text:e.message}]})}}
 return err(-32601,'Method not found')
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store')
 // Server-to-server requests generally omit Origin. Reject other browser origins.
 if(req.headers.origin&&req.headers.origin!==SITE){res.status(403).json({error:'Origin not allowed'});return}
 if(req.method!=='POST'){res.setHeader('Allow','POST');res.status(405).end();return}
 try{
  const body=typeof req.body==='string'?JSON.parse(req.body):req.body
  if(JSON.stringify(body??null).length>100000||Array.isArray(body)){res.status(400).json({error:'Invalid or oversized request'});return}
  const response=rpc(body)
  if(response===null){res.status(202).end();return}
  res.status(200).json(response)
 }catch{res.status(400).json({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}})}
}
