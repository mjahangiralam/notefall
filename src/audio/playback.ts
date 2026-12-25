import { useStore } from '../store'
import { audioEngine } from './engine'
import { startAudioContext } from './startContext'
import { showAlert } from '../ui/confirm'
import {ensureStudioSampleSource} from './soundfont/sync'

/**
 * Shared play/pause/toggle helpers used by the bottom transport bar and the
 * click-to-toggle area in the falling-notes region. All store mutations and
 * sampler init flow through here so the two entry points stay in sync.
 */

/**
 * Drop the editor's selection. Called on every play/pause transition so a
 * paused-then-resumed session doesn't leave a note "selected" or its
 * selection card floating in mid-air after some of
 * those notes have already scrolled past the hit line. Editing and
 * playback are conceptually separate modes — pressing a transport
 * control resets the editing-mode state.
 */
function resetEditorState(): void {
  const s = useStore.getState()
  if (s.selection.size > 0) s.clearSelection()
}

export async function playSong(): Promise<void> {
  const { song, setLoadStatus, setTransport } = useStore.getState()
  if (!audioEngine.hasTimeline() || audioEngine.isPracticeWaiting()) return
  if(audioEngine.isPracticing()){await audioEngine.play();setTransport('playing');return}
  // Before the first await (see startAudioContext): the sample download below
  // can take seconds, too late for Safari to start the context.
  startAudioContext()
  resetEditorState()
  // A hand video alone has no sound to load the piano for.
  if (song) {
    setLoadStatus({ state: 'loading', loaded: 0, total: 1 })
    try { const source=await ensureStudioSampleSource();await audioEngine.setInstrument(source);if(!audioEngine.hasSampler())await audioEngine.init((p) => setLoadStatus({state:'loading',loaded:p.loaded,total:p.total})) } catch(err) {setLoadStatus({state:'idle'});await showAlert({title:'Audio could not load',message:String(err),tone:'error'});return}
    setLoadStatus({ state: 'ready' })
  }
  const { settings } = useStore.getState()
  if (song) {
    if (settings.multiInstrument) setLoadStatus({ state: 'loading', loaded: 0, total: 1 })
    try { await audioEngine.prepareSongInstruments(settings.multiInstrument,settings.trackPresets,settings.trackMixer) }
    catch (err) { setLoadStatus({state:'ready'}); await showAlert({title:'Could not load track instruments',message:String(err),tone:'error'}); return }
    setLoadStatus({state:'ready'})
  }
  await audioEngine.play()
  setTransport('playing')
}

export function pauseSong(): void {
  audioEngine.pause()
  resetEditorState()
  useStore.getState().setTransport('paused')
}

export async function togglePlayback(): Promise<void> {
  const { transport, loadStatus } = useStore.getState()
  if (!audioEngine.hasTimeline() || loadStatus.state === 'loading') return
  if (transport === 'playing') pauseSong()
  else await playSong()
}
