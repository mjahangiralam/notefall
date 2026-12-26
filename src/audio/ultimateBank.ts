import type {SoundfontFile,SoundfontSample,SoundfontGenerators,SoundfontPreset} from './soundfont/types'
const RATE=32000
const families=['Pure Sine','Triangle','Analog Saw','Hollow Square','Narrow Pulse','Drawbar Organ','Reed','FM Bell','FM Brass','Glass Harmonics','Metallic','Phase Distortion','Sub Bass','Ensemble','Plucked String Synth','Vocal Formant Synth'] as const
const colors=['Dark','Warm','Round','Balanced','Bright','Airy','Edgy','Brilliant']
const envelopes=[
 {name:'Sustain',attack:-8500,decay:-3600,sustain:0},
 {name:'Short pluck',attack:-10000,decay:-3600,sustain:1200},
 {name:'Soft keys',attack:-5300,decay:-1400,sustain:320},
 {name:'Slow swell',attack:-550,decay:1200,sustain:80},
 {name:'Percussive',attack:-11000,decay:-5900,sustain:1440},
 {name:'Long decay',attack:-7600,decay:1100,sustain:720},
 {name:'Expressive',attack:-3100,decay:-1000,sustain:160},
 {name:'Atmosphere',attack:450,decay:2200,sustain:400},
]
const gmCategories=['Pianos & keys','Mallets & bells','Organs','Guitars','Bass','Strings','Ensembles & voices','Brass','Reeds','Woodwinds','Synth leads','Synth pads','Synth effects','World instruments','Percussion','Sound effects']
export function presetCategory(p:SoundfontPreset):string{
 return p.studioCategory??(p.bank===128||p.bank===120?'Drum kits':gmCategories[p.program>>3]??'Other')
}
export function presetKind(p:SoundfontPreset):string{return p.studioKind??'SoundFont'}
/** Deferred, cached PCM. Only selected presets are decoded into WebAudio buffers. */
function lazySample(meta:Omit<SoundfontSample,'data'>,generate:()=>Int16Array):SoundfontSample{
 let pcm:Int16Array|undefined
 return {...meta,get data(){return pcm??=generate()}}
}
function harmonic(family:number,h:number,shade:number):number{
 const odd=h%2===1,sign=h%4===1?1:-1
 let v=0
 switch(family){
  case 0:v=h===1?1:h<=4?shade*.055/h:0;break
  case 1:v=odd?sign/(h*h):0;break
  case 2:v=1/h;break
  case 3:v=odd?1/h:0;break
  case 4:v=Math.sin(Math.PI*h*(.12+.025*shade))/h;break
  case 5:v=h===1?1:h===2?.65:h===3?.38:h===4?.24:h===6?.12:0;break
  case 6:v=odd?Math.exp(-Math.abs(h-(3+shade*.5))*.22)/Math.sqrt(h):.035/h;break
  case 7:v=h===1?1:h===3?.55:h===5?.3:h===8?.24:h===11?.14:h===13?.08:0;break
  case 8:v=(h===1?1:Math.exp(-h/(3+shade*.8)))*Math.sin(h*.8);break
  case 9:v=h===1?1:[4,7,9,13,17].includes(h)?.25/Math.sqrt(h):0;break
  case 10:v=h===1?1:Math.sin(h*1.93)*Math.exp(-h/(6+shade));break
  case 11:v=Math.sin(h*(.28+.065*shade))*Math.cos(h*.4)/Math.sqrt(h);break
  case 12:v=h===1?1:h===2?.24:h===3?.05:0;break
  case 13:v=(1+.3*Math.cos(h*2.3))/Math.pow(h,.88);break
  case 14:v=Math.sin(h*(.6+.04*shade))/Math.pow(h,1.15);break
  default:v=(Math.exp(-((h-3-shade*.4)**2)/5)+.65*Math.exp(-((h-8-shade*.5)**2)/10)+.35*(h===1?1:0))/Math.sqrt(h)
 }
 return v*Math.pow(h,-.075*(7-shade))
}
function synthSamples(samples:SoundfontSample[],family:number,shade:number){
 const zones:SoundfontFile['instruments'][number]['zones']=[]
 for(const root of [24,36,48,60,72,84,96,108,120]){
  const hz=440*2**((root-69)/12),cycles=Math.max(1,Math.round(hz*.065)),loop=Math.max(2,Math.round(RATE*cycles/hz))
  const sample=samples.length
  samples.push(lazySample({name:families[family]+' '+colors[shade]+' '+root,rate:RATE,originalPitch:root,pitchCorrectionCents:-1200*Math.log2(RATE*cycles/loop/hz),loopStartFrame:loop,loopEndFrame:loop*2},()=>{
   const harmonics=Array.from({length:Math.max(1,Math.min(32,Math.floor(RATE*.30/hz)))},(_,i)=>harmonic(family,i+1,shade))
   const norm=Math.max(.1,harmonics.reduce((s,v)=>s+Math.abs(v),0))
   const wave=new Int16Array(loop*3)
   for(let i=0;i<loop;i++){
    const phase=2*Math.PI*cycles*i/loop
    let value=0
    for(let j=0;j<harmonics.length;j++)value+=harmonics[j]*Math.sin((j+1)*phase)
    wave[i]=Math.round(value/norm*.76*32767)
   }
   wave.copyWithin(loop,0,loop);wave.copyWithin(loop*2,0,loop)
   return wave
  }))
  zones.push({sample,keyRange:[root===24?0:root-6,root===120?127:root+5],gens:{sampleModes:1,attenuationCb:35}})
 }
 return zones
}
function drumSample(key:number,style:number,variant:number):SoundfontSample{
 const kick=key===35||key===36,snare=[37,38,39,40].includes(key),hat=[42,44,46].includes(key),cymbal=[49,51,52,53,55,57,59].includes(key)
 const electronic=style<4,deep=style===0||style===2
 const duration=kick?(deep?.65:.32)+variant*.07:snare?.18+variant*.05:hat?(key===46?.34:.11)+variant*.035:cymbal?.65+variant*.15:.23+variant*.04
 const length=Math.round(duration*RATE)
 return lazySample({name:'Studio kit '+style+'-'+variant+' key '+key,rate:RATE,originalPitch:key,pitchCorrectionCents:0,loopStartFrame:0,loopEndFrame:length},()=>{
  const out=new Int16Array(length);let seed=(key+1)*7919+(style+1)*117+variant*31,previous=0,phase=0
  const base=kick?(deep?40:63)+variant*6:snare?155+style*10:92+key*3+variant*12
  for(let i=0;i<length;i++){
   const t=i/RATE;seed=(Math.imul(seed,1664525)+1013904223)>>>0
   const noise=seed/2147483648-1,high=(noise-previous)*.5;previous=noise
   phase+=2*Math.PI*(base+(kick?160+style*20:snare?60:100)*Math.exp(-t*(kick?35:48)))/RATE
   const tone=Math.sin(phase),metal=Math.sin(phase*2.31)*Math.sin(phase*3.71)
   const value=kick?.90*tone+.09*high:snare?(electronic?.58:.75)*noise+.26*tone:hat||cymbal?.62*high+.23*metal:.5*tone+.21*noise+.12*metal
   const env=Math.min(1,t/.002)*Math.exp(-t/(duration/(electronic?5.2:6.6)))
   out[i]=Math.round(Math.max(-1,Math.min(1,value*env))*.83*32767)
  }
  return out
 })
}
const drumStyles=['808 inspired','909 inspired','Deep EDM','Retro electronic','Dry acoustic-inspired','Room percussion','Cinematic percussion','Experimental percussion']
/** 1,024 synth patches + 384 GM variations + 32 generated kits, preserving
 * the original bank. These are presets, not 1,440 independently recorded instruments. */
export function withUltimatePresets(file:SoundfontFile,baseKind:'sampled'|'synthesized'):SoundfontFile{
 if(file.presets.some(p=>p.key==='2000:0'))return file
 const samples=file.samples.slice(),instruments=file.instruments.slice(),presets=file.presets.map(p=>({...p,studioKind:p.studioKind??(p.key==='119:80'?'synthesized':baseKind)}))
 const used=new Set(presets.map(p=>p.key))
 const add=(p:SoundfontPreset)=>{if(!used.has(p.key)){presets.push(p as typeof presets[number]);used.add(p.key)}}
 for(let family=0;family<families.length;family++)for(let shade=0;shade<colors.length;shade++){
  const instrument=instruments.length
  instruments.push({name:families[family]+' '+colors[shade],zones:synthSamples(samples,family,shade)})
  for(let envelope=0;envelope<envelopes.length;envelope++){
   const a=envelopes[envelope],bank=2000+family,program=shade*8+envelope
   // Preset offsets add to the SF2 default (-12000 timecents).
   add({key:bank+':'+program,bank,program,name:families[family]+' · '+colors[shade]+' · '+a.name,studioKind:'synthesized',studioCategory:family===12?'Synth bass':envelope===3||envelope===7?'Synth pads':envelope===1||envelope===4?'Synth plucks & keys':'Synth leads & textures',zones:[{instrument,gens:{attackTimecents:a.attack+12000,decayTimecents:a.decay+12000,sustainCb:a.sustain}}}]})
  }
 }
 const variants:{name:string;gens:SoundfontGenerators}[]=[{name:'Soft attack',gens:{attackTimecents:4200,attenuationCb:30}},{name:'Damped',gens:{decayTimecents:4500,sustainCb:850,attenuationCb:15}},{name:'Octave lower',gens:{coarseTuneSemitones:-12,attenuationCb:20}}]
 for(const base of file.presets.filter(p=>p.bank===0&&p.program>=0&&p.program<128))for(let i=0;i<variants.length;i++){
  const v=variants[i],bank=2100+i
  add({...base,key:bank+':'+base.program,bank,name:base.name+' · '+v.name,studioKind:baseKind==='sampled'?'sample-variation':'synth-variation',studioCategory:presetCategory(base),zones:base.zones.map(z=>{
   const gens={...z.gens}
   for(const k of Object.keys(v.gens) as (keyof SoundfontGenerators)[])gens[k]=(z.gens[k]??base.globalZone?.gens[k]??0)+(v.gens[k]??0)
   return {...z,gens}
  })})
 }
 for(let style=0;style<8;style++)for(let variant=0;variant<4;variant++){
  const zones:SoundfontFile['instruments'][number]['zones']=[]
  for(let key=0;key<128;key++){const sample=samples.length;samples.push(drumSample(key,style,variant));zones.push({sample,keyRange:[key,key],gens:{sampleModes:0,attenuationCb:24}})}
  const instrument=instruments.length,name=drumStyles[style]+' · '+['Tight','Balanced','Heavy','Long'][variant]+' kit',program=style*4+variant
  instruments.push({name,zones});add({key:'2200:'+program,bank:2200,program,name,studioKind:'synthesized',studioCategory:'Drum kits',zones:[{instrument,gens:{}}]})
 }
 return {...file,samples,instruments,presets}
}
