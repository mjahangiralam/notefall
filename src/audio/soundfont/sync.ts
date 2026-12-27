import i18n from '../../i18n'
import { useStore } from '../../store'
import { showAlert } from '../../ui/confirm'
import { track } from '../../usage'
import { audioEngine } from '../engine'
import { BUILTIN_PIANO_SOURCE, type PianoSource } from '../pianoSource'
import { localGMSource } from '../localGM'
import { cachedRecordedGM, loadRecordedGM } from '../recordedGM'
import { useSoundfont } from './store'
import { defaultPresetKey } from './toPreset'
import type { SoundfontFile } from './types'

export function chosenPresetKey(file: SoundfontFile, chosen: string | null): string {
  return chosen !== null && file.presets.some((p) => p.key === chosen)
    ? chosen
    : defaultPresetKey(file.presets)
}

/** The loaded file when it is the piano (the file can stay loaded while the built-in piano plays). */
export function soundfontInUse(): SoundfontFile | null {
  const { file } = useSoundfont.getState()
  return file && useStore.getState().settings.soundfontActive ? file : null
}

// Original service assets are not authorized for cross-origin use on our domain.
const useOriginalPiano=()=>Boolean(import.meta.env.VITE_SAMPLES_ROOT_URL)||(typeof location!=='undefined'&&location.origin==='https://notefall.app')||import.meta.env.DEV
export function currentPianoSource(): PianoSource {
  const file = soundfontInUse()
  if (!file) {
    const s=useStore.getState().settings
    const source:PianoSource=s.studioLocalBank?cachedRecordedGM()??localGMSource():useOriginalPiano()?BUILTIN_PIANO_SOURCE:localGMSource()
    return source.kind==='sf2'?{...source,presetKey:chosenPresetKey(source.file,s.studioPresetKey??'0:0')}:source
  }
  return {
    kind: 'sf2',
    file,
    presetKey: chosenPresetKey(file, useStore.getState().settings.soundfontPreset),
  }
}

export async function ensureStudioSampleSource():Promise<PianoSource>{
 if(!soundfontInUse()&&useStore.getState().settings.studioLocalBank)await loadRecordedGM()
 return currentPianoSource()
}

/** Nothing is built before the piano's first load (first play or key press); afterwards a change rebuilds it. */
export function startSoundfontSync(): () => void {
  let lastFile: SoundfontFile | null = null
  let lastKey: string | null | undefined = undefined
  let lastMixer = useStore.getState().settings.trackMixer
  let rebuildsInFlight = 0

  const rebuild = async (source: PianoSource) => {
    const store = useStore.getState()
    rebuildsInFlight++
    store.setLoadStatus({ state: 'loading', loaded: 0, total: 1 })
    try {
      await audioEngine.setInstrument(source, (p) =>
        store.setLoadStatus({ state: 'loading', loaded: p.loaded, total: p.total }),
      )
    } catch {
      // Dropping the file sends the piano back to the built-in one through the subscription below.
      const name = useSoundfont.getState().fileName ?? ''
      track('error_surfaced', { context: 'soundfont' })
      useSoundfont.getState().clearFromLoad()
      useStore.getState().updateSettings({ soundfontActive: false })
      void showAlert({
        title: i18n.t('dialogs:actions.couldNotLoadSoundfontTitle'),
        message: i18n.t('dialogs:actions.couldNotLoadSoundfontMessage', { name }),
        tone: 'error',
      })
    } finally {
      if (--rebuildsInFlight === 0) {
        useStore
          .getState()
          .setLoadStatus(audioEngine.hasSampler() ? { state: 'ready' } : { state: 'idle' })
      }
    }
  }

  const apply = () => {
    const file = soundfontInUse()
    const key = file
      ? chosenPresetKey(file, useStore.getState().settings.soundfontPreset)
      : (useStore.getState().settings.studioLocalBank?'sampled:':'fallback:')+useStore.getState().settings.studioPresetKey
    const mixer=useStore.getState().settings.trackMixer
    if(mixer!==lastMixer){lastMixer=mixer;audioEngine.setTrackMixer(mixer)}
    if (file === lastFile && key === lastKey) return
    lastFile = file
    lastKey = key
    const source: PianoSource = currentPianoSource()
    if (audioEngine.hasSampler()) void rebuild(source)
    else void audioEngine.setInstrument(source)
  }

  // A load changes the file and its settings one after the other: look once, after both.
  let scheduled = false
  const schedule = () => {
    if (scheduled) return
    scheduled = true
    queueMicrotask(() => {
      scheduled = false
      apply()
    })
  }
  apply()
  const offFile = useSoundfont.subscribe(schedule)
  const offSettings = useStore.subscribe(schedule)
  return () => {
    offFile()
    offSettings()
  }
}
