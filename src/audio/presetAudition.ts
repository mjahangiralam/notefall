import type {SoundfontFile} from './soundfont/types'
import {createPiano,type PianoInstrument} from './sampler'
import {realtimeAudioContext} from './startContext'
let token=0,playing:PianoInstrument|null=null,timer:ReturnType<typeof setTimeout>|undefined
export function stopPresetAudition(){token++;if(timer)clearTimeout(timer);timer=undefined;playing?.dispose();playing=null}
export async function auditionPreset(file:SoundfontFile,key:string,volume:number){
 stopPresetAudition();const id=token,ctx=realtimeAudioContext();await ctx.resume()
 if(id!==token)return
 const piano=await createPiano(ctx,undefined,{source:{kind:'sf2',file,presetKey:key}})
 if(id!==token){piano.dispose();return}
 playing=piano;piano.setVolume(Math.max(0,Math.min(.24,volume*.35)));piano.setReleaseTime(.18)
 const p=file.presets.find(p=>p.key===key),drums=p?.bank===128||p?.bank===120||p?.studioCategory==='Drum kits'
 const sequence=drums?[36,42,38,46,36,49]:[60,64,67,72,67,64]
 const start=ctx.currentTime+.04
 sequence.forEach((m,i)=>{const t=start+i*.16;const stop=piano.start(m,.7,t,'audition'+i);stop(t+.18)})
 timer=setTimeout(()=>{if(id===token)stopPresetAudition()},1800)
}
