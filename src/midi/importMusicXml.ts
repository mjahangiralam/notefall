import type {ParsedSong,NoteEvent,TrackInfo} from './types'
const child=(e:Element,name:string)=>Array.from(e.children).find(c=>c.localName===name)
const str=(e:Element,name:string)=>child(e,name)?.textContent?.trim()??''
const number=(e:Element,name:string,fallback=0)=>{const s=str(e,name);return s&&Number.isFinite(Number(s))?Number(s):fallback}
type Tempo={beat:number;bpm:number}
export function scoreTime(beat:number,tempos:readonly Tempo[]){
 let start=0,seconds=0,bpm=120
 for(const p of tempos){if(p.beat>beat)break;seconds+=(p.beat-start)*60/bpm;start=p.beat;bpm=p.bpm}
 return seconds+(beat-start)*60/bpm
}
/** Uncompressed score-partwise XML. Not a notation engraver: convert written
 * timing, chord membership, voices, ties, transposition and tempo to MIDI. */
export function importMusicXml(xml:string,name:string):ParsedSong{
 if(xml.length>12_000_000)throw Error('MusicXML exceeds 12 MB.')
 // DOMParser does not resolve external DTDs; reject entity declarations.
 if(/<!ENTITY/i.test(xml))throw Error('MusicXML entity declarations are not supported.')
 const doc=new DOMParser().parseFromString(xml,'application/xml'),root=doc.documentElement
 if(doc.getElementsByTagName('parsererror').length||root.localName!=='score-partwise')throw Error('Choose an uncompressed score-partwise MusicXML file (.musicxml or .xml).')
 const parts=Array.from(root.children).filter(e=>e.localName==='part')
 if(!parts.length||parts.length>128)throw Error('Score must contain 1–128 parts.')
 const info=Array.from(child(root,'part-list')?.children??[]),tracks:TrackInfo[]=[],tempos:Tempo[]=[]
 const raw:{midi:number;beat:number;length:number;track:number;velocity:number}[]=[]
 let meter={numerator:4,denominator:4},initialMeter=false
 for(const [track,part] of parts.entries()){
  const meta=info.find(e=>e.getAttribute('id')===part.getAttribute('id')),instrument=meta&&child(meta,'midi-instrument')
  const program=Math.max(0,Math.min(127,(instrument?number(instrument,'midi-program',1):1)-1))
  const channel=Math.max(0,Math.min(15,(instrument?number(instrument,'midi-channel',track%16+1):track%16+1)-1))
  tracks.push({name:(meta?str(meta,'part-name'):'')||'Part '+(track+1),hasNotes:false,program,channel,percussion:channel===9})
  let divisions=1,measureStart=0,transpose=0
  const ties=new Map<string,typeof raw[number]>()
  for(const measure of Array.from(part.children).filter(e=>e.localName==='measure')){
   let beat=measureStart,furthest=measureStart,previous=beat
   for(const e of Array.from(measure.children)){
    if(e.localName==='attributes'){
     divisions=Math.max(1,number(e,'divisions',divisions));const tr=child(e,'transpose');if(tr)transpose=number(tr,'chromatic')+12*number(tr,'octave-change')
     const time=child(e,'time');if(time&&track===0&&!initialMeter){meter={numerator:Math.max(1,number(time,'beats',4)),denominator:Math.max(1,number(time,'beat-type',4))};initialMeter=true}
    }else if(e.localName==='backup'||e.localName==='forward'){
     beat=Math.max(measureStart,beat+(e.localName==='backup'?-1:1)*number(e,'duration')/divisions);furthest=Math.max(furthest,beat)
    }else if(e.localName==='direction'&&track===0){
     const bpm=Number(child(e,'sound')?.getAttribute('tempo')??'');if(bpm>=20&&bpm<=400)tempos.push({beat:Math.max(0,beat+number(e,'offset')/divisions),bpm})
    }else if(e.localName==='note'){
     const length=number(e,'duration')/divisions;if(length<=0)continue
     const chord=!!child(e,'chord'),at=chord?previous:beat
     if(!chord){previous=at;beat+=length}furthest=Math.max(furthest,at+length)
     const pitch=child(e,'pitch');if(!pitch)continue
     const steps:Record<string,number>={C:0,D:2,E:4,F:5,G:7,A:9,B:11},step=steps[str(pitch,'step')]
     const midi=Math.round((number(pitch,'octave',4)+1)*12+step+number(pitch,'alter')+transpose)
     if(!Number.isFinite(midi)||midi<0||midi>127)continue
     const key=str(e,'voice')+'/'+str(e,'staff')+'/'+midi
     const tags=Array.from(e.children).filter(c=>c.localName==='tie').map(c=>c.getAttribute('type'))
     const prior=tags.includes('stop')?ties.get(key):undefined
     if(prior){prior.length=Math.max(prior.length,at+length-prior.beat);if(!tags.includes('start'))ties.delete(key)}
     else{const n={midi,beat:at,length,track,velocity:.7};raw.push(n);if(tags.includes('start'))ties.set(key,n)}
     if(raw.length>200000)throw Error('Score exceeds 200,000 pitched notes.')
    }
   }
   measureStart=furthest
  }
 }
 tempos.sort((a,b)=>a.beat-b.beat)
 const notes:NoteEvent[]=raw.map((n,id)=>({id,midi:n.midi,time:scoreTime(n.beat,tempos),duration:Math.max(.01,scoreTime(n.beat+n.length,tempos)-scoreTime(n.beat,tempos)),velocity:n.velocity,track:n.track})).sort((a,b)=>a.time-b.time||a.id-b.id)
 if(!notes.length)throw Error('No supported pitched notes found.')
 for(const n of notes)tracks[n.track].hasNotes=true
 return {name,notes,tracks,pedals:[],controls:[],duration:notes.reduce((m,n)=>Math.max(m,n.time+n.duration),0),notation:{bpm:tempos.find(t=>t.beat===0)?.bpm??120,...meter}}
}
