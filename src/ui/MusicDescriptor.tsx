import {useEffect,useRef,useState} from 'react'
import {StudioButton} from './StudioControls'
import {FLAMINGO_DEMO,instrumentPrompt,parseMusicDescriptor,type MusicDescriptor as Descriptor} from '../musicAnalysis/musicDescriptor'
import {inspectEndpoint} from '../musicAnalysis/muscriptor'
/** Explicit, user-mediated handoff to a hosted audio-language model.
 * The demo is opened externally; NoteFall never sends audio or a token to it. */
export function MusicDescriptor({endpoint,disabled,hasFile,onApply}:{endpoint:string|null;disabled:boolean;hasFile:boolean;onApply:(description:string,groups:string[])=>void}){
 const [groups,setGroups]=useState<string[]>([]),[raw,setRaw]=useState(''),[parsed,setParsed]=useState<Descriptor|null>(null),[chosen,setChosen]=useState<string[]>([]),[status,setStatus]=useState(''),[loading,setLoading]=useState(false)
 const request=useRef<AbortController|null>(null)
 useEffect(()=>()=>request.current?.abort(),[])
 const load=async()=>{
  if(!endpoint)return
  request.current?.abort();const ctrl=new AbortController();request.current=ctrl
  setLoading(true);setStatus('Loading the actual instrument vocabulary…')
  const timer=setTimeout(()=>ctrl.abort(),15000)
  try{const names=await inspectEndpoint(endpoint,ctrl.signal);if(!ctrl.signal.aborted){setGroups(names);setParsed(null);setChosen([]);setStatus('Vocabulary loaded. Copy the prompt and analyze your recording in Music Flamingo.')}}
  catch(e){if(!ctrl.signal.aborted)setStatus(String(e));else setStatus('Instrument vocabulary request timed out.')}
  finally{clearTimeout(timer);if(request.current===ctrl){request.current=null;setLoading(false)}}
 }
 const review=()=>{try{const result=parseMusicDescriptor(raw,groups);setParsed(result);setChosen(result.instruments.filter(n=>n.certainty==='likely').map(n=>n.group));setStatus('Review suggestions. Include quiet or uncertain instruments if needed.')}catch(e){setParsed(null);setChosen([]);setStatus(String(e))}}
 return <section className="grid gap-2 rounded-field border border-glass-edge p-3">
  <strong>Music-to-text · NVIDIA Music Flamingo</strong>
  <p className="text-caption text-ink-muted">Audio-language model handoff (manual for now). Use your own permitted, non-private recording. The external Hugging Face demo uses its own sign-in and GPU quota; NoteFall never uploads to it automatically.</p>
  <div className="flex flex-wrap gap-2"><StudioButton disabled={disabled||loading||!endpoint||!hasFile} onClick={()=>void load()}>{loading?'Loading vocabulary…':'Load instrument vocabulary'}</StudioButton><a href={FLAMINGO_DEMO} target="_blank" rel="noreferrer" className="underline self-center">Open Music Flamingo</a></div>
  {groups.length>0&&<><label className="grid gap-1">Analysis prompt for the audio-language model<textarea readOnly className="rounded-field bg-fill-field p-2 text-caption" rows={4} value={instrumentPrompt(groups)}/></label><StudioButton disabled={disabled} onClick={()=>void navigator.clipboard.writeText(instrumentPrompt(groups)).then(()=>setStatus('Prompt copied. Upload the same recording in Music Flamingo, paste the prompt, and copy its JSON response.')).catch(()=>setStatus('Select and copy the prompt manually.'))}>Copy analysis prompt</StudioButton>
  <label className="grid gap-1">Paste Music Flamingo JSON result<textarea className="rounded-field bg-fill-field p-2" rows={5} maxLength={20000} value={raw} disabled={disabled} onChange={e=>{setRaw(e.target.value);setParsed(null);setChosen([])}}/></label><StudioButton disabled={disabled||!raw.trim()} onClick={review}>Review detected instruments</StudioButton></>}
  {parsed&&<><p>{parsed.description}</p>{parsed.instruments.map(n=><label key={n.group} className="flex items-start gap-2"><input type="checkbox" checked={chosen.includes(n.group)} disabled={disabled} onChange={e=>setChosen(prev=>e.target.checked?[...prev,n.group]:prev.filter(g=>g!==n.group))}/><span>{n.name} · {n.certainty}<span className="block text-caption text-ink-muted">{n.group} · {n.role}</span></span></label>)}
  {parsed.unmapped.length>0&&<p className="text-caption text-ink-muted">Unmapped (not sent as filters): {parsed.unmapped.join(', ')}</p>}
  <p className="text-caption text-ink-muted">These are model estimates, not a complete instrument inventory. Missing filters can exclude notes. Leave instrument filters empty for unconditioned transcription if unsure.</p><div className="flex flex-wrap gap-2"><StudioButton primary disabled={disabled||!chosen.length} onClick={()=>{onApply(parsed.description,chosen);setStatus('Selected groups applied to MuScriptor.')}}>Use reviewed instruments ({chosen.length})</StudioButton><StudioButton disabled={disabled} onClick={()=>{onApply(parsed.description,[]);setStatus('Description applied without instrument restrictions.')}}>Use description only · all instruments</StudioButton></div></>}
  {status&&<p role="status" className="text-caption">{status}</p>}
 </section>
}
