import type { SoundfontFile, SoundfontSample, SoundfontGenerators } from './soundfont/types'
import type { PianoSource } from './pianoSource'
import {withStudioSynthPresets} from './studioSynthPresets'
import {withUltimatePresets} from './ultimateBank'
const RATE=24000
const FAMILIES=['Piano','Mallet','Organ','Guitar','Bass','Strings','Ensemble','Brass','Reed','Pipe','Synth Lead','Synth Pad','Synth FX','Ethnic','Percussive','Sound FX']
const NAMES=['Acoustic Grand Piano','Bright Acoustic Piano','Electric Grand Piano','Honky-tonk Piano','Electric Piano 1','Electric Piano 2','Harpsichord','Clavinet','Celesta','Glockenspiel','Music Box','Vibraphone','Marimba','Xylophone','Tubular Bells','Dulcimer','Drawbar Organ','Percussive Organ','Rock Organ','Church Organ','Reed Organ','Accordion','Harmonica','Tango Accordion','Nylon Guitar','Steel Guitar','Jazz Guitar','Clean Guitar','Muted Guitar','Overdriven Guitar','Distortion Guitar','Guitar Harmonics','Acoustic Bass','Finger Bass','Pick Bass','Fretless Bass','Slap Bass 1','Slap Bass 2','Synth Bass 1','Synth Bass 2','Violin','Viola','Cello','Contrabass','Tremolo Strings','Pizzicato Strings','Orchestral Harp','Timpani','String Ensemble 1','String Ensemble 2','Synth Strings 1','Synth Strings 2','Choir Aahs','Voice Oohs','Synth Voice','Orchestra Hit','Trumpet','Trombone','Tuba','Muted Trumpet','French Horn','Brass Section','Synth Brass 1','Synth Brass 2','Soprano Sax','Alto Sax','Tenor Sax','Baritone Sax','Oboe','English Horn','Bassoon','Clarinet','Piccolo','Flute','Recorder','Pan Flute','Blown Bottle','Shakuhachi','Whistle','Ocarina','Square Lead','Saw Lead','Calliope','Chiff Lead','Charang','Voice Lead','Fifths Lead','Bass + Lead','New Age Pad','Warm Pad','Polysynth','Choir Pad','Bowed Pad','Metallic Pad','Halo Pad','Sweep Pad','Rain','Soundtrack','Crystal','Atmosphere','Brightness','Goblins','Echoes','Sci-Fi','Sitar','Banjo','Shamisen','Koto','Kalimba','Bag Pipe','Fiddle','Shanai','Tinkle Bell','Agogo','Steel Drums','Woodblock','Taiko Drum','Melodic Tom','Synth Drum','Reverse Cymbal','Guitar Fret Noise','Breath Noise','Seashore','Bird Tweet','Telephone Ring','Helicopter','Applause','Gunshot']
export const gmProgramName=(n:number)=>NAMES[n]??FAMILIES[Math.floor(n/8)]??'Piano'
let cached:Extract<PianoSource,{kind:'sf2'}>|undefined
/** Original procedural waveforms, no remote samples or third-party sound assets. These are synthesized approximations, not recorded instruments. */
export function localGMSource():Extract<PianoSource,{kind:'sf2'}>{
 if(cached)return cached
 const file:SoundfontFile={samples:[],instruments:[],presets:[]}
 const add=(s:SoundfontSample)=>{file.samples.push(s);return file.samples.length-1}
 for(let program=0;program<128;program++){
  const family=program>>3, variant=program%8, name=gmProgramName(program)
  const sustained=[2,5,6,7,8,9,10,11,12].includes(family)&&program!==45&&program!==46&&program!==47
  const zones:SoundfontFile['instruments'][number]['zones']=[]
  for(const root of [36,60,84]){
   const frequency=440*Math.pow(2,(root-69)/12), period=RATE/frequency
   const loopCycles=Math.max(1,Math.round(frequency*.1)), loopLength=Math.round(loopCycles*period)
   const length=sustained?loopLength*3:Math.round(RATE*(family===0?1.7:family===1?1.1:0.85))
   const data=new Int16Array(length)
   const harmonics=family===9?[1,.15,.11,.04]:family===8?[1,.08,.6,.05,.27]:family===2?[1,.52,.26,.2,.12]:family===7?[1,.76,.55,.32,.16]:family===5||family===6?[1,.55,.39,.24,.15,.09]:family===4?[1,.45,.15]:family===1||family===14?[1,.14,.34,.08,.13]:family===10||family===11||family===12?[1,.46,.31,.23,.18,.14]:[1,.48,.25,.12,.07,.04]
   for(let i=0;i<length;i++){
    const t=i/RATE, phase=2*Math.PI*(sustained?loopCycles*i/loopLength:t*frequency), attack=sustained?Math.min(1,t/.035):Math.min(1,t/.003)
    const decay=sustained?1:Math.exp(-t*(family===0?2.8:family===1?3.5:family===4?4:5))
    let v=0;for(let h=0;h<harmonics.length;h++){if((h+1)*frequency>RATE*.45)break;v+=harmonics[h]*Math.pow(1+variant*.045,h)*Math.sin((h+1)*phase)}
    data[i]=Math.round(Math.max(-1,Math.min(1,v*.31*attack*decay))*32700)
   }
   const sample=add({name:name+' '+root,rate:RATE,originalPitch:root,pitchCorrectionCents:0,loopStartFrame:sustained?loopLength:0,loopEndFrame:sustained?loopLength*2:length,data})
   const gens:SoundfontGenerators={sampleModes:sustained?1:0,attackTimecents:sustained?(family===11?-1700:-5200):-10000,attenuationCb:25}
   zones.push({sample,keyRange:root===36?[0,47]:root===60?[48,71]:[72,127],gens})
  }
  const instrument=file.instruments.length;file.instruments.push({name,zones});file.presets.push({key:'0:'+program,bank:0,program,name,zones:[{instrument,gens:{}}]})
 }
 const drums:SoundfontFile['instruments'][number]['zones']=[]
 for(let key=0;key<128;key++){
  const kick=key===35||key===36, snare=key===38||key===40, cymbal=[42,44,46,49,51,52,55,57,59].includes(key)
  const duration=kick?.48:snare?.24:cymbal?(key===46?.7:.28):.26, length=Math.round(RATE*duration)
  const data=new Int16Array(length);let seed=key+137,prev=0
  for(let i=0;i<length;i++){const t=i/RATE;seed=(Math.imul(seed,1664525)+1013904223)>>>0;const noise=seed/2147483648-1,high=noise-prev;prev=noise;const tone=Math.sin(2*Math.PI*(kick?(55*t+8*(1-Math.exp(-t*20))):(95+key*3)*t));const v=kick?tone*.85+noise*.07:snare?noise*.65+tone*.2:cymbal?high*.55:noise*.19+tone*.65;data[i]=Math.round(Math.max(-1,Math.min(1,v*Math.min(1,t/.002)*Math.exp(-t/(duration/5))))*30000)}
  drums.push({sample:add({name:'Drum '+key,rate:RATE,originalPitch:key,pitchCorrectionCents:0,loopStartFrame:0,loopEndFrame:length,data}),keyRange:[key,key],gens:{sampleModes:0}})
 }
 const instrument=file.instruments.length;file.instruments.push({name:'Studio Drum Kit',zones:drums});file.presets.push({key:'128:0',bank:128,program:0,name:'Studio Drum Kit',zones:[{instrument,gens:{}}]})
 cached={kind:'sf2',file:withUltimatePresets(withStudioSynthPresets(file),'synthesized'),presetKey:'0:0'};return cached
}
