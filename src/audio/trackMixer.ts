export type TrackMix = { gain:number; pan:number; mute:boolean; solo:boolean; bass:number; treble:number }
export type TrackMixer = Record<string,Partial<TrackMix>>
export const DEFAULT_MIX:TrackMix={gain:1,pan:0,mute:false,solo:false,bass:0,treble:0}
const clamp=(v:unknown,lo:number,hi:number,fallback:number)=>typeof v==='number'&&Number.isFinite(v)?Math.max(lo,Math.min(hi,v)):fallback
export function trackMix(mixer:TrackMixer|undefined,track:number):TrackMix{
 const m=mixer?.[String(track)]??{}
 return {gain:clamp(m.gain,0,1.5,1),pan:clamp(m.pan,-1,1,0),mute:m.mute===true,solo:m.solo===true,bass:clamp(m.bass,-12,12,0),treble:clamp(m.treble,-12,12,0)}
}
export function trackGain(mixer:TrackMixer|undefined,track:number):number{
 const m=trackMix(mixer,track)
 return m.mute||(Object.values(mixer??{}).some(v=>v.solo===true)&&!m.solo)?0:m.gain
}
