import { AudioToMidi } from './AudioToMidi'
import { StudioPanel } from './StudioPanel'
import { PracticeMode } from './PracticeMode'
import {LyricsTools} from './LyricsTools'
import { useStore, type VisualizationMode } from '../store'
import { Island, Divider, SegmentedControl } from './kit'
import { useChromeHidden } from './shell/idle'
import { useHandVideoSetupOpen, useTakeInProgress } from './shell/takeFocus'
export function VisualizationModePicker() {
 const mode=useStore(s=>s.settings.visualizationMode),update=useStore(s=>s.updateSettings),transport=useStore(s=>s.transport)
 const idle=useChromeHidden(),setup=useHandVideoSetupOpen(),take=useTakeInProgress(),hidden=idle||setup||take
 return <Island className={'fixed left-1/2 top-[80px] z-30 max-w-[calc(100vw-32px)] flex-wrap justify-center -translate-x-1/2 transition-[opacity,visibility] duration-200 '+(hidden?'invisible opacity-0':'visible opacity-100')}>
 <SegmentedControl<VisualizationMode> aria-label="Visualization mode" value={mode} onChange={v=>update({visualizationMode:v})} options={[{value:'piano',label:'Piano',isDisabled:transport==='playing'},{value:'sheet',label:'Score',isDisabled:transport==='playing'},{value:'space3d',label:'Orchestra',isDisabled:transport==='playing'}]}/>
 <Divider vertical/><AudioToMidi/><PracticeMode/><LyricsTools/><StudioPanel/>
 </Island>
}
