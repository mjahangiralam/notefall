import { zipSync,strToU8 } from 'fflate'
import type { ParsedSong } from '../midi/types'
import type { Settings } from '../store'
import type { PianoSource } from '../audio/pianoSource'
import { renderSongAudio } from './renderAudio'
import { computeExportTimeline } from './timeline'
import { trackGain } from '../audio/trackMixer'
import type { UserAudioTrack } from './synth/types'
export function wavBytes(buffer:AudioBuffer):Uint8Array<ArrayBuffer>{
 const frames=buffer.length,channels=buffer.numberOfChannels,bytes=new Uint8Array(44+frames*channels*2),v=new DataView(bytes.buffer)
 const text=(at:number,s:string)=>{for(let i=0;i<s.length;i++)bytes[at+i]=s.charCodeAt(i)}
 text(0,'RIFF');v.setUint32(4,bytes.length-8,true);text(8,'WAVE');text(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,channels,true);v.setUint32(24,buffer.sampleRate,true);v.setUint32(28,buffer.sampleRate*channels*2,true);v.setUint16(32,channels*2,true);v.setUint16(34,16,true);text(36,'data');v.setUint32(40,bytes.length-44,true)
 const data=Array.from({length:channels},(_,i)=>buffer.getChannelData(i));let at=44
 for(let i=0;i<frames;i++)for(let c=0;c<channels;c++){const a=Math.max(-1,Math.min(1,data[c][i]));v.setInt16(at,Math.round(a<0?a*32768:a*32767),true);at+=2}
 return bytes
}
export async function renderStemZip(song:ParsedSong,settings:Settings,source:PianoSource,signal:AbortSignal,progress:(label:string)=>void,userAudio:UserAudioTrack|null=null):Promise<Uint8Array<ArrayBuffer>>{
 const tracks=[...new Set(song.notes.map(n=>n.track))]
 const duration=computeExportTimeline(song,settings,userAudio).totalDuration
 if((tracks.length+Number(!!userAudio))*duration*48000*4>300*1024*1024)throw Error('Stem archive exceeds the 300 MB in-memory safety limit. Trim the song or export fewer tracks.')
 const files:Record<string,Uint8Array>={}
 for(const track of tracks){if(signal.aborted)throw Error('Cancelled')
  const name=song.tracks[track]?.name??('Track '+(track+1));progress('Rendering '+name)
  const mix={...settings.trackMixer,[String(track)]:{...settings.trackMixer?.[String(track)],mute:false,solo:false,gain:trackGain(settings.trackMixer,track)}}
  const isolated={...song,notes:song.notes.filter(n=>n.track===track)}
  const buffer=await renderSongAudio(isolated,{...settings,trackMixer:Object.fromEntries(Object.entries(mix).map(([k,m])=>[k,{...m,solo:false}]))},48000,undefined,signal,userAudio?{...userAudio,volume:0}:null,source)
  files[String(track+1).padStart(2,'0')+'-'+name.replace(/[^a-z0-9_-]+/gi,'-').slice(0,70)+'.wav']=wavBytes(buffer)
 }
 if(userAudio){progress('Rendering accompaniment');const empty={...song,notes:[]};files['accompaniment.wav']=wavBytes(await renderSongAudio(empty,{...settings,midiEnabled:false},48000,undefined,signal,userAudio,source))}
 files['README.txt']=strToU8('NoteFall MIDI track stems, stereo 48 kHz PCM. Track mix and expression are baked in. All stems share the same timeline and tail, including accompaniment duration.')
 if(signal.aborted)throw Error('Cancelled')
 return new Uint8Array(zipSync(files,{level:0}))
}
