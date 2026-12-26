import type {SoundfontFile} from './soundfont/types'
export const TRIANGLE_KEY='119:80'
/** Original band-limited triangle-wave lead. SF2 sample loops are generated
 * locally; no third-party recording is used. Preserve every source preset. */
export function withStudioSynthPresets(file:SoundfontFile):SoundfontFile{
 if(file.presets.some(p=>p.key===TRIANGLE_KEY))return file
 const samples=file.samples.slice(),instruments=file.instruments.slice(),presets=file.presets.slice()
 const rate=32000,zones:SoundfontFile['instruments'][number]['zones']=[]
 for(const root of [24,36,48,60,72,84,96,108,120]){
  const hz=440*2**((root-69)/12),cycles=Math.max(1,Math.round(hz*.1)),loop=Math.max(2,Math.round(rate*cycles/hz)),data=new Int16Array(loop*3)
  for(let i=0;i<data.length;i++){
   const phase=2*Math.PI*cycles*i/loop
   let wave=0
   for(let h=1;h<=31&&h*hz<rate*.45;h+=2)wave+=(h%4===1?1:-1)*Math.sin(h*phase)/(h*h)
   data[i]=Math.round(wave*.65*32767)
  }
  const sample=samples.length
  samples.push({name:'Triangle '+root,rate,originalPitch:root,pitchCorrectionCents:1200*Math.log2((rate*cycles/loop)/hz)*-1,loopStartFrame:loop,loopEndFrame:loop*2,data})
  zones.push({sample,keyRange:[root===24?0:root-6,root===120?127:root+5],gens:{sampleModes:1,attackTimecents:-8000,attenuationCb:35}})
 }
 const instrument=instruments.length;instruments.push({name:'8-bit Triangle Lead',zones})
 presets.push({key:TRIANGLE_KEY,bank:119,program:80,name:'8-bit Triangle Lead (studio synth)',zones:[{instrument,gens:{}}]})
 return {...file,samples,instruments,presets}
}
