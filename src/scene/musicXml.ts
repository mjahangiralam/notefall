import type {ParsedSong} from '../midi/types'
import {buildScoreParts} from './scoreLayout'
const xml=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;')
const STEPS=['C','C','D','D','E','F','F','G','G','A','A','B'],SHARPS=new Set([1,3,6,8,10]),DIV=24
/** Quantized MIDI transcription using initial tempo/meter; independent voices and ties across barlines. */
export function scoreMusicXml(song:ParsedSong):string{
 const parts=buildScoreParts(song),bpm=Math.max(20,Math.min(300,song.notation?.bpm??120)),num=Math.max(1,Math.min(12,song.notation?.numerator??4)),den=[1,2,4,8,16].includes(song.notation?.denominator??4)?song.notation?.denominator??4:4
 const ticks=(seconds:number)=>Math.max(0,Math.round(seconds*bpm/60*DIV)),bar=Math.round(DIV*num*4/den)
 const bars=Math.max(1,Math.ceil(ticks(song.duration)/bar))
 const list=parts.map(p=>'<score-part id="P'+p.trackIndex+'"><part-name>'+xml(p.label)+'</part-name></score-part>').join('')
 const output=parts.map(p=>{
  const voiceEnds:number[]=[], voices:{midi:number;start:number;end:number;voice:number;staff:number}[]=[]
  for(const n of [...p.notes].sort((a,b)=>a.time-b.time||a.midi-b.midi)){
   const start=ticks(n.time),end=Math.max(start+1,ticks(n.time+n.duration))
   let voice=voiceEnds.findIndex(v=>v<=start);if(voice<0)voice=voiceEnds.length
   voiceEnds[voice]=end;voices.push({midi:n.midi,start,end,voice,staff:p.clefs.length===2&&n.midi<60?2:1})
  }
  const byMeasure=Array.from({length:Math.max(bars,Math.ceil(Math.max(0,...voiceEnds)/bar))},()=>new Map<number,{midi:number;start:number;end:number;voice:number;staff:number;tieIn:boolean;tieOut:boolean}[]>())
  for(const n of voices){for(let m=Math.floor(n.start/bar);m<Math.ceil(n.end/bar);m++){const lo=m*bar,hi=lo+bar;const v=byMeasure[m].get(n.voice)??[];v.push({...n,start:Math.max(n.start,lo)-lo,end:Math.min(n.end,hi)-lo,tieIn:n.start<lo,tieOut:n.end>hi});byMeasure[m].set(n.voice,v)}}
  const measures=byMeasure.map((measure,m)=>{
   const attrs=m===0?'<attributes><divisions>'+DIV+'</divisions><time><beats>'+num+'</beats><beat-type>'+den+'</beat-type></time>'+(p.clefs.length>1?'<staves>2</staves>':'')+p.clefs.map((c,i)=>'<clef number="'+(i+1)+'"><sign>'+(c==='bass'?'F':c==='percussion'?'percussion':'G')+'</sign>'+(c==='percussion'?'':'<line>'+(c==='bass'?4:2)+'</line>')+'</clef>').join('')+'</attributes><direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>'+Math.round(bpm)+'</per-minute></metronome></direction-type><sound tempo="'+bpm+'"/></direction>':''
   let body=attrs
   const rest=(d:number,v:number)=>'<note><rest/><duration>'+d+'</duration><voice>'+(v+1)+'</voice></note>'
   const lanes=measure.size?[...measure.entries()].sort((a,b)=>a[0]-b[0]):[[0,[]] as const]
   lanes.forEach(([voice,ns],i)=>{if(i)body+='<backup><duration>'+bar+'</duration></backup>';let cursor=0
    for(const n of ns){if(n.start>cursor)body+=rest(n.start-cursor,voice);const pitch=n.midi%12,oct=Math.floor(n.midi/12)-1
     const ties=(n.tieIn?'<tie type="stop"/>':'')+(n.tieOut?'<tie type="start"/>':'')
     const tied=(n.tieIn?'<tied type="stop"/>':'')+(n.tieOut?'<tied type="start"/>':'')
     body+='<note>'+(p.clefs[0]==='percussion'?'<unpitched><display-step>C</display-step><display-octave>5</display-octave></unpitched>':'<pitch><step>'+STEPS[pitch]+'</step>'+(SHARPS.has(pitch)?'<alter>1</alter>':'')+'<octave>'+oct+'</octave></pitch>')+'<duration>'+(n.end-n.start)+'</duration>'+ties+'<voice>'+(voice+1)+'</voice>'+(p.clefs.length===2?'<staff>'+n.staff+'</staff>':'')+(tied?'<notations>'+tied+'</notations>':'')+'</note>';cursor=n.end}
    if(cursor<bar)body+=rest(bar-cursor,voice)
   })
   return '<measure number="'+(m+1)+'">'+body+'</measure>'
  }).join('')
  return '<part id="P'+p.trackIndex+'">'+measures+'</part>'
 }).join('')
 return '<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><work><work-title>'+xml(song.name)+'</work-title></work><part-list>'+list+'</part-list>'+output+'</score-partwise>'
}
