import {useEffect,useState} from 'react'
import {Dialog} from './kit'
import {StudioButton,StudioRange,StudioSelect,StudioSwitch} from './StudioControls'
import {useStore} from '../store'
import {parseLyrics,sanitizeLyrics} from '../midi/lyrics'
import {audioEngine} from '../audio/engine'
export function LyricsTools(){
 const [open,setOpen]=useState(false),[draft,setDraft]=useState(''),[status,setStatus]=useState('')
 const s=useStore(x=>x.settings),song=useStore(x=>x.song),playing=useStore(x=>x.transport==='playing')
 const commit=(patch:Partial<typeof s>)=>useStore.getState().updateSettings(patch)
 useEffect(()=>{if(open)setDraft(sanitizeLyrics(s.lyricCues).map(c=>{const m=Math.floor(c.start/60),sec=(c.start-m*60).toFixed(3).padStart(6,'0');return '['+m+':'+sec+']'+c.text}).join('\n'))},[open])
 const apply=(value:string)=>{try{const cues=parseLyrics(value,song?.duration??0);if(!cues.length)throw Error('Enter lyrics or select a valid LRC/SRT file.');commit({lyricCues:cues,lyricsEnabled:true,visualizationMode:'piano'});setStatus(cues.length+' timed lines loaded.')}catch(e){setStatus(String(e))}}
 const stamp=()=>{const t=Math.max(0,audioEngine.currentMidiTime()-s.lyricOffset),m=Math.floor(t/60),sec=(t-m*60).toFixed(3).padStart(6,'0');setDraft(x=>x+'\n['+m+':'+sec+']')}
 return <><StudioButton aria-expanded={open} onClick={()=>setOpen(true)}>Lyrics & keys</StudioButton>
 <Dialog title="Lyrics and piano labels" isOpen={open} onOpenChange={setOpen} width={520} actions={<StudioButton onClick={()=>setOpen(false)}>Close</StudioButton>}>
 <div className="grid gap-3">
 <StudioSwitch label="Split-screen lyrics + piano" selected={s.lyricsEnabled} disabled={playing} onChange={v=>commit(v?{lyricsEnabled:true,visualizationMode:'piano'}:{lyricsEnabled:false})}/>
 <StudioSelect label="Split layout" value={s.lyricLayout} disabled={playing} onChange={v=>commit({lyricLayout:v==='side'?'side':'stack'})} options={[{value:'stack',label:'Lyrics above piano'},{value:'side',label:'Lyrics left, piano right'}]}/>
 <StudioRange label="Lyrics panel size" min={.25} max={.7} step={.05} value={s.lyricShare} display={Math.round(s.lyricShare*100)+'%'} disabled={playing} onChange={v=>commit({lyricShare:v})}/>
 <StudioRange label="Lyric font size" min={.6} max={1.5} step={.05} value={s.lyricFontScale} display={Math.round(s.lyricFontScale*100)+'%'} onChange={v=>commit({lyricFontScale:v})}/>
 <label className="flex items-center justify-between">Active lyric color<input type="color" aria-label="Active lyric color" value={s.lyricColor} onChange={e=>commit({lyricColor:e.target.value})}/></label>
 <StudioRange label="Lyric timing offset (seconds)" min={-15} max={15} step={.05} value={s.lyricOffset} display={s.lyricOffset.toFixed(2)+' s'} onChange={v=>commit({lyricOffset:v})}/>
 <label className="grid gap-1">Import LRC / SRT / TXT<input type="file" accept=".lrc,.srt,.txt" disabled={playing} onChange={async e=>{const file=e.target.files?.[0];if(!file)return;if(file.size>1000000){setStatus('Choose a lyric file under 1 MB.');return}try{const value=await file.text();setDraft(value);apply(value)}catch(err){setStatus(String(err))}}}/></label>
 <textarea aria-label="Lyrics editor" className="min-h-32 rounded-field bg-fill-field p-2 text-ink" value={draft} disabled={playing} onChange={e=>setDraft(e.target.value)} placeholder="[00:12.500] Your first lyric"/>
 <p className="text-caption text-ink-muted">Use your own or authorized lyrics. LRC and SRT use supplied timestamps; plain text divides lines evenly over the song as a starting estimate. Enhanced LRC word timestamps are supported for short lines. The offset adjusts sync.</p>
 <div className="flex flex-wrap gap-2"><StudioButton disabled={playing} onClick={stamp}>Insert playhead timestamp</StudioButton><StudioButton primary disabled={playing} onClick={()=>apply(draft)}>Apply lyrics</StudioButton><StudioButton disabled={playing} onClick={()=>{commit({lyricCues:[]});setDraft('');setStatus('Lyrics cleared.')}}>Clear lyrics</StudioButton></div>
 <StudioSwitch label="Show note names on piano keys" selected={s.keyLabelsEnabled} onChange={v=>commit({keyLabelsEnabled:v})}/>
 <StudioSelect label="Labeled keys" value={s.keyLabelsMode} onChange={v=>commit({keyLabelsMode:v==='all'?'all':v==='white'?'white':'c'})} options={[{value:'all',label:'All keys'},{value:'white',label:'White keys only'},{value:'c',label:'C keys only'}]}/>
 <StudioSelect label="Pitch name format" value={s.keyLabelFormat} onChange={v=>commit({keyLabelFormat:v==='letter'?'letter':'letterOctave'})} options={[{value:'letterOctave',label:'C4, C♯4, D4'},{value:'letter',label:'C, C♯, D'}]}/>
 <StudioSelect label="Accidentals" value={s.keyLabelAccidental} onChange={v=>commit({keyLabelAccidental:v==='flat'?'flat':'sharp'})} options={[{value:'sharp',label:'Sharps'},{value:'flat',label:'Flats'}]}/>
 <StudioRange label="Key label size" min={.5} max={2} step={.05} value={s.keyLabelSize} onChange={v=>commit({keyLabelSize:v})}/>
 <StudioSwitch label="Sustain pedal monitor" selected={s.sustainMonitor} onChange={v=>commit({sustainMonitor:v})}/>
 {status&&<p role="status">{status}</p>}
 </div></Dialog></>
}
