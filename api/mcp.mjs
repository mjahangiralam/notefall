// Stateless, anonymous MCP: bounded original MIDI generation and public information.
// No project storage, user account data, network fetches, or remote rendering.
import {MAX_PREVIEW,instruments,diagnose,transform,arrange,generateStudy,encodePreview} from '../server/mcpMusic.mjs'
const SITE='https://notefall.aieconlab.org'
const PROTOCOLS=['2025-11-25','2025-06-18','2025-03-26']
const number=(minimum,maximum)=>({type:'number',minimum,maximum})
const integer=(minimum,maximum)=>({type:'integer',minimum,maximum})
const object=(properties,required=[])=>({type:'object',properties,required,additionalProperties:false})
const str=(maxLength)=>({type:'string',maxLength})
const note=object({pitch:integer(0,127),start:number(0,240),duration:number(.025,60),velocity:number(.01,1),track:integer(0,7)},['pitch','start','duration'])
const track=object({name:str(60),program:integer(0,127),percussion:{type:'boolean'}},['name','program'])
const noteList={type:'array',minItems:1,maxItems:MAX_PREVIEW,items:note}
const trackList={type:'array',minItems:1,maxItems:8,items:track}
const viewSchema={type:'string',enum:['piano','sheet','space3d']}
const previewFields={title:str(80),bpm:integer(20,300),tracks:trackList,notes:noteList,view:viewSchema}
const TOOLS=[
 {name:'notefall_capabilities',description:'Get the public NoteFall Studio capabilities and limitations, including how to open and export projects.',inputSchema:object({})},
 {name:'create_midi_preview',description:'Create a shareable NoteFall preview link for an original MIDI composition from explicit notes in seconds. Use for original melodies, harmony, and arrangements. User opens the link to audition and edit locally. Does not upload or save a project or render audio.',inputSchema:object({title:str(80),bpm:integer(20,300),tracks:{type:'array',minItems:1,maxItems:8,items:track},notes:{type:'array',minItems:1,maxItems:MAX_PREVIEW,items:note},view:{type:'string',enum:['piano','sheet','space3d']}},['title','tracks','notes'])},
 {name:'analyze_note_sequence',description:'Analyze explicit MIDI notes supplied in seconds. Returns pitch range, duration, density, track counts and pitch classes. Does not access a user project or transcribe audio.',inputSchema:object({notes:{type:'array',minItems:1,maxItems:MAX_PREVIEW,items:note}},['notes'])},
 {name:'list_cinematic_presets',description:'List the bundled cinematic styles and browser export options.',inputSchema:object({})},
 {name:'diagnose_note_sequence',description:'Check explicit MIDI notes for overlaps, exact duplicates, short fragments, rapid repetitions and peak polyphony. Does not assume repeated attacks are errors.',inputSchema:object({notes:noteList},['notes'])},
 {name:'transform_midi_preview',description:'Transpose, change speed or velocity, and optionally shorten same-track/pitch overlapping releases without deleting attacks. Returns a NoteFall preview of original or authorized notes.',inputSchema:object({...previewFields,semitones:integer(-24,24),speed:number(.5,2),velocityScale:number(.25,2),repairOverlaps:{type:'boolean'}},['title','tracks','notes'])},
 {name:'arrange_midi_preview',description:'Create an Easy, Medium, Hard or Impossible piano reduction from supplied original or authorized notes. Lead track is prioritized; unisons and percussion are reduced. Returns a preview link.',inputSchema:object({...previewFields,difficulty:{type:'string',enum:['easy','medium','hard','impossible']},leadTrack:integer(0,7)},['title','tracks','notes','difficulty'])},
 {name:'generate_original_study',description:'Generate an original chord-based piano/bass or cinematic strings study from an explicit progression. No existing song reconstruction. Returns a playable NoteFall link.',inputSchema:object({title:str(80),bpm:integer(40,200),repeats:integer(1,8),style:{type:'string',enum:['arpeggio','block','cinematic']},chords:{type:'array',minItems:1,maxItems:16,items:object({root:integer(0,11),quality:{type:'string',enum:['major','minor','diminished','sus2','sus4','dominant7','major7','minor7']}},['root','quality'])},view:viewSchema},['title','chords'])},
 {name:'list_instrument_programs',description:'Search the 128 General MIDI instruments by name, family or zero-based program number. These are program mappings, not a guarantee of recorded sample quality.',inputSchema:object({query:str(60)})},
 {name:'get_transcription_workflow',description:'Get the current NoteFall audio-to-MIDI workflow for audio file, High Accuracy Demucs stem separation, manual stems, or live microphone. No audio is sent or transcribed by MCP.',inputSchema:object({mode:{type:'string',enum:['high_accuracy','manual_stems','audio_file','microphone']}})}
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
function checkedPreview(args){
 const title=typeof args.title==='string'?args.title.trim().slice(0,80):'',bpm=args.bpm??120,view=args.view??'piano'
 if(!title||!Number.isInteger(bpm)||bpm<20||bpm>300||!['piano','sheet','space3d'].includes(view)||!Array.isArray(args.tracks)||!args.tracks.length||args.tracks.length>8)throw Error('Invalid title, tempo, tracks or view.')
 const tracks=args.tracks.map(t=>{if(!t||typeof t.name!=='string'||!t.name.trim()||t.name.length>60||!Number.isInteger(t.program)||t.program<0||t.program>127||('percussion' in t&&typeof t.percussion!=='boolean'))throw Error('Invalid track.');return [t.name,t.program,t.percussion===true?1:0]})
 if(tracks.filter(t=>t[2]===1).length>1)throw Error('Use at most one percussion track to avoid MIDI channel conflicts.')
 const notes=checkNotes(args.notes,MAX_PREVIEW)
 if(notes.some(n=>n[4]>=tracks.length))throw Error('A note references a missing track.')
 return {title,bpm,view,tracks,notes}
}
function preview({title,bpm,view,tracks,notes},extra={}){
 const payload=encodePreview({title,bpm,view,tracks},notes)
 return answer({title,noteCount:notes.length,previewUrl:SITE+'/#nf-midi='+payload,description:'Open the link in NoteFall to import the MIDI. No project is stored on the server.',...extra})
}
export function callTool(name,args={}){
 if(!args||typeof args!=='object'||Array.isArray(args))throw Error('Invalid tool arguments.')
 if(name==='notefall_capabilities')return answer({website:SITE,features:['MIDI editor and visualizer','Up to 1,000 notes per bounded preview link','Original chord studies, piano difficulty reductions, note transformations and diagnostics','General MIDI program lookup','Local Basic Pitch and optional public Hugging Face two-stem separation','Score and orchestra views','Track mixing','Cinematic direction','WAV, stems and video export'],limitations:['Browser rendering and local files require user interaction','MCP does not upload audio, access accounts or render video; browser High Accuracy can send audio to the public Space with consent','Audio transcription is an estimate','GeneralUser GS sample-based bank and a synthesized fallback; imported SoundFonts supported']})
 if(name==='list_cinematic_presets')return answer({presets,resolutions:['720p','1080p','4k'],frameRates:[30,60],codecs:['h264','vp9','av1'],note:'Actual encoder support depends on the browser.'})
 if(name==='analyze_note_sequence'){
  const notes=checkNotes(args.notes,MAX_PREVIEW),duration=Math.max(...notes.map(n=>(n[1]+n[2])/1000)),counts=Array(12).fill(0),tracks={}
  for(const n of notes){counts[n[0]%12]++;tracks[n[4]]=(tracks[n[4]]??0)+1}
  return answer({durationSeconds:duration,noteCount:notes.length,pitchRange:[Math.min(...notes.map(n=>n[0])),Math.max(...notes.map(n=>n[0]))],notesPerSecond:notes.length/duration,pitchClassCounts:counts,trackCounts:tracks})
 }
 if(name==='create_midi_preview')return preview(checkedPreview(args))
 if(name==='diagnose_note_sequence')return answer(diagnose(checkNotes(args.notes,MAX_PREVIEW)))
 if(name==='transform_midi_preview'){
  const data=checkedPreview(args),notes=transform(data.notes,args)
  const bpm=Math.round(data.bpm*(args.speed??1))
  if(bpm<20||bpm>300)throw Error('Transformed tempo outside 20–300 BPM.')
  return preview({...data,bpm,notes},{originalNoteCount:data.notes.length,diagnostics:diagnose(notes)})
 }
 if(name==='arrange_midi_preview'){
  const data=checkedPreview(args),notes=arrange(data.notes,data.tracks,args.difficulty,args.leadTrack??0)
  return preview({...data,tracks:[['Piano reduction',0,0]],notes},{difficulty:args.difficulty,originalNoteCount:data.notes.length,diagnostics:diagnose(notes),note:'Arrangement, not transcription correction. Reductions may omit pitches, percussion or simultaneous unisons.'})
 }
 if(name==='generate_original_study'){
  const study=generateStudy(args),title=typeof args.title==='string'?args.title.trim().slice(0,80):'',view=args.view??'piano'
  if(!title||!['piano','sheet','space3d'].includes(view))throw Error('Invalid title or view.')
  return preview({title,view,...study},{style:args.style??'arpeggio',description:'Original chord-based exercise. Open in NoteFall to audition, edit or export.'})
 }
 if(name==='list_instrument_programs'){
  if(args.query!==undefined&&(typeof args.query!=='string'||args.query.length>60))throw Error('Invalid search.')
  return answer({programNumbering:'0–127 (General MIDI)',instruments:instruments(args.query),note:'Actual timbre depends on the selected bank. Program numbers do not identify every Studio preset.'})
 }
 if(name==='get_transcription_workflow'){
  const mode=args.mode??'high_accuracy'
  const workflows={high_accuracy:['Audio → MIDI → High Accuracy','Automatic · Hugging Face','Choose audio, approve external processing, Separate and transcribe','Choose Original or piano difficulty and export'],manual_stems:['Audio → MIDI → High Accuracy','Import separated stems','Choose aligned stems and Transcribe stems','Choose arrangement and export'],audio_file:['Audio → MIDI → Audio file','Choose audio and Neural polyphonic','Adjust note continuity; Convert audio','Open editable MIDI or download'],microphone:['Audio → MIDI → Live microphone','Grant microphone permission','Select melody or chords, record, stop and review']}
  if(!Object.hasOwn(workflows,mode))throw Error('Unknown transcription mode.')
  return answer({website:SITE,mode,steps:workflows[mode],limitations:mode==='high_accuracy'?['Public Hugging Face two-stem endpoint is experimental and may be unavailable.','Audio leaves the device only with explicit consent; Basic Pitch runs locally.']:['Processing occurs in the browser.'],note:'MCP cannot access or transcribe browser files. Open NoteFall and use the UI.'})
 }
 throw Error('Unknown tool.')
}
export function rpc(body){
 const id=body?.id??null,ok=result=>({jsonrpc:'2.0',id,result}),err=(code,message)=>({jsonrpc:'2.0',id,error:{code,message}})
 if(!body||body.jsonrpc!=='2.0'||typeof body.method!=='string')return err(-32600,'Invalid Request')
 if(body.method.startsWith('notifications/'))return null
 if(body.method==='initialize')return ok({protocolVersion:PROTOCOLS.includes(body.params?.protocolVersion)?body.params.protocolVersion:PROTOCOLS[0],capabilities:{tools:{listChanged:false}},serverInfo:{name:'notefall-studio',version:'0.2.0'},instructions:'Tools return public information and local preview links. Do not claim access to private browser projects or remote rendering.'})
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
