// Structured music-caption handoff. No LLM inference occurs in this module.
export const FLAMINGO_DEMO='https://huggingface.co/spaces/nvidia/music-flamingo'
export function instrumentPrompt(groups:readonly string[]){
 if(!groups.length)throw Error('Load the model instrument vocabulary first.')
 return 'Listen to the actual recording from beginning to end, including quiet background layers. Identify each audible instrument or voice type and its role (melody, harmony, bass, rhythm, texture). Distinguish acoustic vs electric instruments where supported. Do not infer instruments from genre alone or transcribe lyrics. Use only the exact MuScriptor instrument groups below. Include uncertain candidates as uncertain; do not invent a group. For audible instruments with no match, add their names under unmapped. Return only JSON: {"description":"concise musical description","instruments":[{"group":"exact_group","name":"audible instrument","role":"musical role","certainty":"likely or uncertain"}],"unmapped":["instrument with no supported group"]}. Do not use numeric confidence scores. Vocabulary: '+groups.join(', ')+'.'
}
export type InstrumentCandidate={group:string;name:string;role:string;certainty:'likely'|'uncertain'}
export type MusicDescriptor={description:string;instruments:InstrumentCandidate[];unmapped:string[]}
export function parseMusicDescriptor(raw:string,groups:readonly string[]):MusicDescriptor{
 if(!groups.length)throw Error('Load the model instrument vocabulary first.')
 if(raw.length>20000)throw Error('Caption exceeds 20,000 characters.')
 const text=raw.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'')
 let data:unknown
 try{data=JSON.parse(text)}catch{throw Error('Paste the JSON result from the audio-language model, without additional prose.')}
 if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Expected a caption object.')
 const d=data as Record<string,unknown>
 if(typeof d.description!=='string'||!Array.isArray(d.instruments)||d.instruments.length>128||!Array.isArray(d.unmapped)||d.unmapped.length>128)throw Error('Caption must include description, instruments and unmapped.')
 const known=new Set(groups),out=new Map<string,InstrumentCandidate>(),unmapped=new Set<string>()
 for(const item of d.unmapped){if(typeof item==='string'&&item.trim())unmapped.add(item.trim().slice(0,120))}
 for(const item of d.instruments){
  if(!item||typeof item!=='object'||typeof item.group!=='string'||typeof item.name!=='string'||typeof item.role!=='string'||!['likely','uncertain'].includes(item.certainty))throw Error('Each instrument needs group, name, role and likely/uncertain certainty.')
  const name=item.name.trim().slice(0,120),role=item.role.trim().slice(0,160),group=item.group.trim(),certainty=item.certainty as InstrumentCandidate['certainty']
  if(!name)throw Error('Instrument name is missing.')
  if(!known.has(group)){unmapped.add(name);continue}
  const previous=out.get(group)
  if(!previous||previous.certainty==='uncertain'&&certainty==='likely')out.set(group,{group,name,role,certainty})
 }
 return {description:d.description.trim().slice(0,1000),instruments:[...out.values()],unmapped:[...unmapped]}
}

export const DASHENG_DEMO='https://mdl-wasm.zhoukz.com/'
export const DASHENG_PROMPT='Listen to the music. List the audible instruments, including background layers, in a short comma-separated list. Distinguish acoustic and electric instruments. Mark uncertainty explicitly. Do not guess based on genre and do not transcribe lyrics.'
// A conservative textual suggestion pass, not a classifier. Only actual server
// vocabulary can be selected. Free-text matches require manual confirmation.
const ALIASES:Record<string,string[]>={
 acoustic_piano:['acoustic piano','grand piano','upright piano','piano'],electric_piano:['electric piano','rhodes','wurlitzer'],
 acoustic_guitar:['acoustic guitar','classical guitar','nylon string guitar'],clean_electric_guitar:['clean electric guitar','electric guitar'],distorted_electric_guitar:['distorted electric guitar','distorted guitar','overdriven guitar'],
 electric_bass:['electric bass','bass guitar'],acoustic_bass:['acoustic bass','double bass','upright bass'],
 drums:['drums','drum kit','drum set','snare','kick drum','cymbals','hi hat'],voice:['vocals','singing','singer','choir','sung voice','backing vocals','lead vocals'],
 violin:['violin','violins'],viola:['viola','violas'],cello:['cello','cellos'],flute:['flute','flutes'],clarinet:['clarinet','clarinets'],trumpet:['trumpet','trumpets'],trombone:['trombone','trombones'],saxophone:['saxophone','saxophones','sax'],
 synthesizer:['synthesizer','synthesizers','synth','synths'],strings:['string section','string ensemble','orchestral strings'],organ:['organ','pipe organ','hammond organ'],harp:['harp'],accordion:['accordion']
}
const words=(s:string)=>s.toLowerCase().replace(/[_-]/g,' ').replace(/[^a-z0-9 ]/g,' ').replace(/ +/g,' ').trim()
export function captionSuggestions(raw:string,groups:readonly string[]):MusicDescriptor{
 if(!groups.length)throw Error('Load the model instrument vocabulary first.')
 if(!raw.trim()||raw.length>20000)throw Error('Paste a caption of 1–20,000 characters.')
 const candidates=groups.flatMap(group=>[...new Set([words(group),...(ALIASES[group]??[]).map(words)])].filter(Boolean).map(alias=>({group,alias}))).sort((a,b)=>b.alias.length-a.alias.length)
 const found=new Map<string,InstrumentCandidate>()
 // Longest matches first prevents "electric piano" also matching "piano".
 // Skip ambiguous negative clauses rather than treating absent instruments as present.
 for(const clause of raw.split(/[,.!?;\n]+/)){
  if(/\b(?:no|not|without|absent|neither|rather than|instead of|cannot hear|can't hear)\b/i.test(clause))continue
  let rest=' '+words(clause)+' '
  for(const {group,alias} of candidates){const needle=' '+alias+' ';if(!rest.includes(needle))continue
   if(!found.has(group))found.set(group,{group,name:alias,role:'Not established by text mapping',certainty:'uncertain'})
   rest=rest.split(needle).join(' ')
  }
 }
 return {description:raw.trim().slice(0,1000),instruments:[...found.values()],unmapped:[]}
}
