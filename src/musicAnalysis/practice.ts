import type {NoteEvent} from '../midi/types'
export type PracticeStep={time:number;pitches:number[]}
export function buildPracticeSteps(notes:readonly NoteEvent[],options:{track:number;melody:boolean;transpose:number;start:number;end:number}):PracticeStep[]{
 const selected=notes.filter(n=>(options.track<0||n.track===options.track)&&n.time>=options.start&&n.time<options.end&&n.midi+options.transpose>=0&&n.midi+options.transpose<=127).slice().sort((a,b)=>a.time-b.time)
 const steps:PracticeStep[]=[]
 for(const n of selected){
  const pitch=n.midi+options.transpose,last=steps[steps.length-1]
  if(last&&n.time-last.time<=.025){if(!last.pitches.includes(pitch))last.pitches.push(pitch)}
  else steps.push({time:n.time,pitches:[pitch]})
 }
 return steps.map(s=>({...s,pitches:options.melody?[Math.max(...s.pitches)]:s.pitches.sort((a,b)=>a-b)}))
}
/** Require new note-on events at each wait point. Chords may be rolled, but
 * pitches must be held together; notes from previous steps cannot auto-pass. */
export class PracticeMatcher {
 private held=new Set<number>()
 private fresh=new Set<number>()
 private target:number[]=[]
 private waiting=false
 mistakes=0
 begin(pitches:number[]){this.target=pitches;this.fresh.clear();this.waiting=true}
 reset(){this.waiting=false;this.held.clear();this.fresh.clear()}
 input(pitch:number,on:boolean):'wrong'|'correct'|'partial'|'ignored'{
  if(!on){this.held.delete(pitch);this.fresh.delete(pitch);return 'ignored'}
  this.held.add(pitch)
  if(!this.waiting)return 'ignored'
  if(!this.target.includes(pitch)){this.mistakes++;return 'wrong'}
  this.fresh.add(pitch)
  if(this.target.every(p=>this.fresh.has(p)&&this.held.has(p))){this.waiting=false;return 'correct'}
  return 'partial'
 }
 matched(){return this.target.filter(p=>this.fresh.has(p)&&this.held.has(p))}
}
