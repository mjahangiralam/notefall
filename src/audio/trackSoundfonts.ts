import type { ParsedSong, TrackInfo } from '../midi/types'
import type { SoundfontFile } from './soundfont/types'
import type { PianoSource } from './pianoSource'
import { presetDecodedBytes } from './soundfont/toPreset'

export type TrackPresetOverrides = Record<string, string>

/** Auto maps GM program numbers; channel 10 uses the drum bank, never a melodic program. */
export function trackPresetKey(file: SoundfontFile, track: TrackInfo | undefined, override: string | undefined, fallback: string): string {
  const has = (key: string) => file.presets.some(p => p.key === key)
  if (override && has(override)) return override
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
