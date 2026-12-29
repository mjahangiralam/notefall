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
