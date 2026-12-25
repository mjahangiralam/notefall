import { devNoAudio } from '../dev/mode'
let context: AudioContext | null = null
export function realtimeAudioContext():AudioContext {
 if(!context||context.state==='closed')context=new AudioContext()
 return context
}
export const peekRealtimeAudioContext=()=>context
let resuming:Promise<void>|null=null
export function startAudioContext():void{
 if(devNoAudio())return
 // Do not allocate or resume a realtime context from a non-gesture on startup.
 if(!context&&typeof navigator!=='undefined'&&navigator.userActivation&&!navigator.userActivation.hasBeenActive)return
 const ctx=realtimeAudioContext()
 if(ctx.state==='running'||ctx.state==='closed'||resuming)return
 if(typeof navigator!=='undefined'&&navigator.userActivation&&!navigator.userActivation.hasBeenActive)return
 resuming=ctx.resume().catch(()=>{}).finally(()=>{resuming=null})
}
