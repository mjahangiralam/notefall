import {useEffect,useRef,useState} from 'react'
import {StudioButton} from './StudioControls'
import {DASHENG_DEMO,DASHENG_PROMPT,FLAMINGO_DEMO,instrumentPrompt,parseMusicDescriptor,captionSuggestions,type MusicDescriptor as Descriptor} from '../musicAnalysis/musicDescriptor'
import {inspectEndpoint} from '../musicAnalysis/muscriptor'
/** Explicit, user-mediated handoff to a hosted audio-language model.
 * The demo is opened externally; NoteFall never sends audio or a token to it. */
export function MusicDescriptor({endpoint,disabled,hasFile,onApply}:{endpoint:string|null;disabled:boolean;hasFile:boolean;onApply:(description:string,groups:string[])=>void}){
 const [provider,setProvider]=useState<'dasheng'|'flamingo'>('dasheng')
 const [groups,setGroups]=useState<string[]>([]),[raw,setRaw]=useState(''),[parsed,setParsed]=useState<Descriptor|null>(null),[chosen,setChosen]=useState<string[]>([]),[status,setStatus]=useState(''),[loading,setLoading]=useState(false)
 const request=useRef<AbortController|null>(null)
 useEffect(()=>()=>request.current?.abort(),[])
 const load=async()=>{
  if(!endpoint)return
  request.current?.abort();const ctrl=new AbortController();request.current=ctrl
  setLoading(true);setStatus('Loading the actual instrument vocabulary…')
  const timer=setTimeout(()=>ctrl.abort(),15000)
  try{const names=await inspectEndpoint(endpoint,ctrl.signal);if(!ctrl.signal.aborted){setGroups(names);setParsed(null);setChosen([]);setStatus('Vocabulary loaded. Analyze the recording in your chosen model and paste its caption.')}}
  catch(e){if(!ctrl.signal.aborted)setStatus(String(e));else setStatus('Instrument vocabulary request timed out.')}
  finally{clearTimeout(timer);if(request.current===ctrl){request.current=null;setLoading(false)}}
 }
 const review=()=>{try{const result=provider==='dasheng'?captionSuggestions(raw,groups):parseMusicDescriptor(raw,groups);setParsed(result);setChosen(result.instruments.filter(n=>n.certainty==='likely').map(n=>n.group));setStatus('Review suggestions. Include quiet or uncertain instruments if needed.')}catch(e){setParsed(null);setChosen([]);setStatus(String(e))}}
 return <section className="grid gap-2 rounded-field border border-glass-edge p-3">
  <strong>Music-to-text · instrument discovery</strong>
  <p className="text-caption text-ink-muted">Experimental model handoff: analyze your own permitted, non-private recording in the external demo and paste the result. NoteFall does not send audio to the descriptor demo.</p>
  <label className="grid gap-1">Descriptor engine<select className="rounded-field bg-fill-field p-2" value={provider} disabled={disabled||loading} onChange={e=>{setProvider(e.target.value==='flamingo'?'flamingo':'dasheng');setRaw('');setParsed(null);setChosen([]);setStatus('')}}><option value="dasheng">MiDashengLM 0.6B · free browser CPU · experimental</option><option value="flamingo">Music Flamingo · optional hosted GPU demo</option></select></label>
  <p className="text-caption text-ink-muted">{provider==='dasheng'?'Apache 2.0 model. Upstream demo runs on your device, with an initial large model download. No ZeroGPU or API key. Native embedded inference and model accuracy are not yet verified.':'Optional external Hugging Face demo; sign-in and GPU quotas may apply.'}</p>
  <div className="flex flex-wrap gap-2"><StudioButton disabled={disabled||loading||!endpoint||!hasFile} onClick={()=>void load()}>{loading?'Loading vocabulary…':'Load instrument vocabulary'}</StudioButton><a href={provider==='dasheng'?DASHENG_DEMO:FLAMINGO_DEMO} target="_blank" rel="noreferrer" className="underline self-center">{provider==='dasheng'?'Open MiDashengLM browser demo':'Open Music Flamingo'}</a></div>
  {groups.length>0&&<><label className="grid gap-1">Analysis prompt for the audio-language model<textarea readOnly className="rounded-field bg-fill-field p-2 text-caption" rows={4} value={(provider==='dasheng'?DASHENG_PROMPT:instrumentPrompt(groups))}/></label><StudioButton disabled={disabled} onClick={()=>void navigator.clipboard.writeText((provider==='dasheng'?DASHENG_PROMPT:instrumentPrompt(groups))).then(()=>setStatus('Prompt copied. Select the same recording in the demo; use the prompt if supported, then copy the result.')).catch(()=>setStatus('Select and copy the prompt manually.'))}>Copy analysis prompt</StudioButton>
  <label className="grid gap-1">{provider==='dasheng'?'Paste MiDashengLM caption or instrument list':'Paste Music Flamingo JSON result'}<textarea className="rounded-field bg-fill-field p-2" rows={5} maxLength={20000} value={raw} disabled={disabled} onChange={e=>{setRaw(e.target.value);setParsed(null);setChosen([])}}/></label><StudioButton disabled={disabled||!raw.trim()} onClick={review}>Review detected instruments</StudioButton></>}
  {parsed&&<><p>{parsed.description}</p>{parsed.instruments.map(n=><label key={n.group} className="flex items-start gap-2"><input type="checkbox" checked={chosen.includes(n.group)} disabled={disabled} onChange={e=>setChosen(prev=>e.target.checked?[...prev,n.group]:prev.filter(g=>g!==n.group))}/><span>{n.name} · {n.certainty}<span className="block text-caption text-ink-muted">{n.group} · {n.role}</span></span></label>)}
  {provider==='dasheng'&&<label className="grid gap-1">Add missing instrument from server vocabulary<select className="rounded-field bg-fill-field p-2" value="" disabled={disabled} onChange={e=>{const group=e.target.value;if(!group)return;setParsed(prev=>prev?{...prev,instruments:prev.instruments.some(n=>n.group===group)?prev.instruments:[...prev.instruments,{group,name:group.replace(/_/g,' '),role:'Manually added',certainty:'uncertain'}]}:prev);setChosen(prev=>prev.includes(group)?prev:[...prev,group])}}><option value="">Choose instrument…</option>{groups.filter(g=>!chosen.includes(g)).map(g=><option key={g} value={g}>{g.replace(/_/g,' ')}</option>)}</select></label>}
  {parsed.unmapped.length>0&&<p className="text-caption text-ink-muted">Unmapped (not sent as filters): {parsed.unmapped.join(', ')}</p>}
  <p className="text-caption text-ink-muted">These are unverified model estimates, not a complete instrument inventory. Plain-text suggestions are keyword matches, not measured confidence. Check each intended group manually. Missing filters can exclude notes. Leave instrument filters empty for unconditioned transcription if unsure.</p><div className="flex flex-wrap gap-2"><StudioButton primary disabled={disabled||!chosen.length} onClick={()=>{onApply(parsed.description,chosen);setStatus('Selected groups applied to MuScriptor.')}}>Use reviewed instruments ({chosen.length})</StudioButton><StudioButton disabled={disabled} onClick={()=>{onApply(parsed.description,[]);setStatus('Description applied without instrument restrictions.')}}>Use description only · all instruments</StudioButton></div></>}
  {status&&<p role="status" className="text-caption">{status}</p>}
 </section>
}
