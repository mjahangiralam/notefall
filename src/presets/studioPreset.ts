import type {Settings} from '../store'
const COLORS=['noteColor','backgroundColor'] as const
const NUMBERS={cameraFov:[18,75],bloomGlowStrength:[0,4],noteLightIntensity:[0,5],noteOpacity:[0,1],particleDotOpacity:[0,1],particleDotCount:[0,5000],fallDurationSec:[.1,20]} as const
export function makeStudioPreset(settings:Settings){
 return {format:'notefall-look-v1',settings:{...Object.fromEntries(COLORS.map(k=>[k,settings[k]])),...Object.fromEntries(Object.keys(NUMBERS).map(k=>[k,settings[k as keyof typeof NUMBERS]])),cameraPos:settings.cameraPos,cameraLookAt:settings.cameraLookAt,visualizationMode:settings.visualizationMode,studioStage:settings.studioStage}}
}
export function parseStudioPreset(value:unknown):Partial<Settings>{
 if(!value||typeof value!=='object'||(value as any).format!=='notefall-look-v1')throw Error('Unsupported preset format')
 const raw=(value as any).settings
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Invalid preset settings')
 const clean:Record<string,unknown>={}
 for(const k of COLORS)if(typeof raw[k]==='string'&&/^#[0-9a-f]{6}$/i.test(raw[k]))clean[k]=raw[k]
 for(const [k,[min,max]] of Object.entries(NUMBERS))if(typeof raw[k]==='number'&&Number.isFinite(raw[k]))clean[k]=Math.max(min,Math.min(max,raw[k]))
 for(const k of ['cameraPos','cameraLookAt'])if(Array.isArray(raw[k])&&raw[k].length===3&&raw[k].every((x:unknown)=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<=100))clean[k]=raw[k]
 if(['piano','sheet','space3d'].includes(raw.visualizationMode))clean.visualizationMode=raw.visualizationMode
 if(['concert','studio','space'].includes(raw.studioStage))clean.studioStage=raw.studioStage
 return clean as Partial<Settings>
}
