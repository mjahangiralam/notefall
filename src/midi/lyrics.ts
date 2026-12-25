export type LyricWord={time:number;text:string}
export type LyricCue={start:number;end:number;text:string;words?:LyricWord[]}
const MAX_CUES=3000,MAX_TEXT=500
export function lyricTime(s:string):number{
 const parts=s.trim().replace(',','.').split(':').map(Number)
 if(parts.length<2||parts.length>3||parts.some(n=>!Number.isFinite(n)||n<0))return NaN
 return parts.reduce((a,b)=>a*60+b,0)
}
export function sanitizeLyrics(raw:unknown):LyricCue[]{
 if(!Array.isArray(raw))return []
 return raw.slice(0,MAX_CUES).flatMap(c=>{
  if(!c||typeof c!=='object'||!Number.isFinite(c.start)||!Number.isFinite(c.end)||c.start<0||c.end<=c.start||typeof c.text!=='string')return []
  const text=c.text.trim().slice(0,MAX_TEXT);if(!text)return []
  const start=Math.min(c.start,86400),end=Math.min(c.end,86400)
  if(end<=start)return []
  const words:LyricWord[]|undefined=Array.isArray(c.words)?c.words.slice(0,120).filter((w:LyricWord)=>w&&Number.isFinite(w.time)&&w.time>=0&&typeof w.text==='string').map((w:LyricWord)=>({time:w.time,text:w.text.slice(0,MAX_TEXT)})).sort((a:LyricWord,b:LyricWord)=>a.time-b.time):undefined
  return [{start,end,text,words}]
 }).sort((a,b)=>a.start-b.start)
}
export function parseLyrics(input:string,duration=0):LyricCue[]{
 const src=input.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim()
 if(!src)return []
 if(src.length>250000)throw Error('Lyrics are too large (250,000 character limit).')
 const srt:LyricCue[]=[]
 for(const block of src.split(/\n\s*\n/)){
  const lines=block.split('\n'),i=lines.findIndex(l=>l.includes('-->'))
  if(i<0)continue
  const [a,b]=lines[i].split('-->').map(x=>x.trim().split(/\s+/)[0])
  const start=lyricTime(a),end=lyricTime(b)
  srt.push({start,end,text:lines.slice(i+1).join(' ').replace(/<[^>]*>/g,'')})
 }
 if(srt.length)return sanitizeLyrics(srt)
 const lrc:{start:number;text:string;words?:LyricWord[]}[]=[]
 const offset=Number(src.match(/\[offset:\s*(-?\d+)\]/i)?.[1]??0)/1000
 for(const line of src.split('\n')){
  const stamps=[...line.matchAll(/\[(\d{1,3}:\d{2}(?:[.,]\d{1,3})?)\]/g)]
  if(!stamps.length)continue
  const body=line.replace(/\[\d{1,3}:\d{2}(?:[.,]\d{1,3})?\]/g,'').trim()
  const words=[...body.matchAll(/<(\d{1,3}:\d{2}(?:[.,]\d{1,3})?)>([^<]*)/g)].map(m=>({time:Math.max(0,lyricTime(m[1])+offset),text:m[2]})).filter(w=>w.text.trim())
  const text=body.replace(/<\d{1,3}:\d{2}(?:[.,]\d{1,3})?>/g,'').trim()
  for(const stamp of stamps)lrc.push({start:Math.max(0,lyricTime(stamp[1])+offset),text,words:words.length?words:undefined})
 }
 if(lrc.length){
  lrc.sort((a,b)=>a.start-b.start)
  return sanitizeLyrics(lrc.map((c,i)=>({...c,end:Math.max(c.start+.01,lrc[i+1]?.start??Math.max(duration,c.start+4))})))
 }
 const lines=src.split('\n').map(x=>x.trim()).filter(Boolean).slice(0,MAX_CUES)
 const step=duration>0?duration/lines.length:4
 return sanitizeLyrics(lines.map((text,i)=>({text,start:i*step,end:(i+1)*step})))
}
export function lyricIndex(cues:readonly LyricCue[],time:number):number{
 let lo=0,hi=cues.length
 while(lo<hi){const m=(lo+hi)>>>1;if(cues[m].start<=time)lo=m+1;else hi=m}
 return lo-1
}
export function lyricPanels(width:number,height:number,layout:'side'|'stack',share:number){
 const ratio=Number.isFinite(share)?Math.max(.25,Math.min(.7,share)):.5
 if(layout==='side'){const w=Math.round(width*ratio);return {lyric:{x:0,y:0,w,h:height},piano:{x:w,y:0,w:width-w,h:height}}}
 const h=Math.round(height*ratio);return {lyric:{x:0,y:0,w:width,h},piano:{x:0,y:h,w:width,h:height-h}}
}
