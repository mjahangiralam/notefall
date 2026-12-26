import type { ParsedSong, TrackInfo } from '../midi/types'
import type { SoundfontFile } from './soundfont/types'
import type { PianoSource } from './pianoSource'
import { presetDecodedBytes } from './soundfont/toPreset'
import { TRIANGLE_KEY } from './studioSynthPresets'

export type TrackPresetOverrides = Record<string, string>

/** Recognize explicit named synths and kits when the exporter stores a generic GM number. Drum-note mappings remain unchanged. */
export function namedPresetKey(file:SoundfontFile,track:TrackInfo|undefined):string|undefined{
 const name=track?.name?.trim().toLowerCase()??''
 const has=(k:string)=>file.presets.some(p=>p.key===k)
 if(track?.percussion||track?.channel===9){
  const program=/\b808\b|\b909\b/.test(name)?25:/\bedm\b|\bdance\b/.test(name)?26:/\belectr(?:ic|onic)\b/.test(name)?24:undefined
  if(program!==undefined)return ['128:'+program,'120:'+program].find(has)
 }else if(/\btriangle\b/.test(name)&&/\b(?:8-bit|8 bit|synth|lead|wave)\b/.test(name)&&has(TRIANGLE_KEY))return TRIANGLE_KEY
 return undefined
}
/** Auto maps GM program numbers; channel 10 uses the drum bank, never a melodic program. */
export function trackPresetKey(file: SoundfontFile, track: TrackInfo | undefined, override: string | undefined, fallback: string): string {
  const has = (key: string) => file.presets.some(p => p.key === key)
  if (override && has(override)) return override
  const named=namedPresetKey(file,track);if(named)return named
  if (track?.percussion || track?.channel === 9) {
    const drums = file.presets.filter(p => p.bank === 128)
    if (!drums.length) return fallback
    return drums.find(p=>p.program === (track?.program ?? 0))?.key ?? drums.find(p=>p.program===0)?.key ?? drums[0].key
  }
  const key = `0:${track?.program ?? 0}`
  return has(key) ? key : fallback
}

export function planTrackPresets(song: ParsedSong, source: PianoSource, enabled: boolean, overrides: TrackPresetOverrides): Map<number,string> {
  const map = new Map<number,string>()
  if (!enabled || source.kind !== 'sf2') return map
  for (const note of song.notes) {
    if (!map.has(note.track)) map.set(note.track,trackPresetKey(source.file,song.tracks[note.track],overrides[String(note.track)],source.presetKey))
  }
  return map
}

/** Bound aggregate decoded sample memory before creating multiple instrument engines. */
export function checkRackBudget(source: Extract<PianoSource,{kind:'sf2'}>, keys: Iterable<string>): void {
  const bytes = [...new Set([source.presetKey,...keys])].reduce((sum,key)=>sum+presetDecodedBytes(source.file,key),0)
  if (bytes > 768 * 1024 ** 2) throw new Error('The selected SoundFont presets require more than 768 MB of decoded samples. Choose a smaller General MIDI SoundFont.')
}
