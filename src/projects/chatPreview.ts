import { serializeMidi } from '../midi/serialize'
import type { ParsedSong } from '../midi/types'
import { openProjectFromFile } from './actions'
import { useStore } from '../store'
import { showAlert } from '../ui/confirm'
export function hasChatPreview(){return location.hash.startsWith('#nf-midi=')}
let opening=false
export async function openChatPreview(){
 if(opening||!hasChatPreview())return
 opening=true
 try{
  const encoded=location.hash.slice(9)
  if(encoded.length>12000||!/^[A-Za-z0-9_-]+$/.test(encoded))throw Error('Invalid preview link.')
  const binary=atob(encoded.replace(/-/g,'+').replace(/_/g,'/'))
  const p=JSON.parse(new TextDecoder().decode(Uint8Array.from(binary,c=>c.charCodeAt(0))))
  if(p.v!==1||typeof p.title!=='string'||!p.title||p.title.length>80||!Number.isInteger(p.bpm)||p.bpm<20||p.bpm>300||!Array.isArray(p.tracks)||p.tracks.length<1||p.tracks.length>8||!Array.isArray(p.notes)||p.notes.length<1||p.notes.length>160)throw Error('Unsupported preview.')
  const tracks:ParsedSong['tracks']=p.tracks.map((t:unknown,i:number)=>{
   if(!Array.isArray(t)||typeof t[0]!=='string'||!t[0]||t[0].length>60||!Number.isInteger(t[1])||t[1]<0||t[1]>127)throw Error('Invalid track.')
   return {name:t[0],program:t[1],channel:t[2]===1?9:i,percussion:t[2]===1,hasNotes:false}
  })
  const notes:ParsedSong['notes']=p.notes.map((n:unknown,id:number)=>{
   if(!Array.isArray(n)||n.length!==5||!n.every(Number.isInteger)||n[0]<0||n[0]>127||n[1]<0||n[1]>240000||n[2]<25||n[2]>60000||n[3]<1||n[3]>127||n[4]<0||n[4]>=tracks.length)throw Error('Invalid note.')
   tracks[n[4]].hasNotes=true
   return {id,midi:n[0],time:n[1]/1000,duration:n[2]/1000,velocity:n[3]/127,track:n[4]}
  }).sort((a:ParsedSong['notes'][number],b:ParsedSong['notes'][number])=>a.time-b.time)
  const song:ParsedSong={name:p.title,duration:Math.max(...notes.map(n=>n.time+n.duration)),notes,tracks,pedals:[],notation:{bpm:p.bpm,numerator:4,denominator:4}}
  const result=await openProjectFromFile(new File([serializeMidi(song,{preserveTracks:true})],p.title+'.mid',{type:'audio/midi'}))
  if(result.kind==='ok'&&['piano','sheet','space3d'].includes(p.view)){useStore.getState().updateSettings({visualizationMode:p.view});useStore.getState().markDirty()}
  if(result.kind==='error')throw Error(result.message)
 }catch(e){void showAlert({title:'Could not open MIDI preview',message:String(e),tone:'error'})}
 finally{history.replaceState(null,'',location.pathname+location.search);opening=false}
}
