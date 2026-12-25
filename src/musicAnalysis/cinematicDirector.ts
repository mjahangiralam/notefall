import type { ParsedSong } from '../midi/types'
import type { Settings } from '../store'
import type { SettingsKeyframe } from '../midi/settingsKeyframes'
import { analyzeSong } from './analyzeSong'
import { generateSmartPins } from './smartPins'
export type DirectorStyle='concert'|'dream'|'dramatic'
export function cinematicPins(song:ParsedSong,settings:Settings,style:DirectorStyle):SettingsKeyframe[]{
 const analysis=analyzeSong(song)
 const pins=generateSmartPins(analysis,settings,settings.midiSpeedAutomation)
 const palette=style==='concert'?['#0d1727','#261e18','#24152d']:style==='dream'?['#071731','#172a4d','#301a49']:['#130b13','#301218','#101f35']
 const base=settings.cameraPos, target=settings.cameraLookAt
 return pins.map((pin,i)=>{
  const u=i/Math.max(1,pins.length-1),sway=Math.sin(u*Math.PI*2), intensity=analysis.windows[Math.min(analysis.windows.length-1,Math.floor(u*Math.max(0,analysis.windows.length-1)))]?.intensity??.5
  const amplitude=style==='dramatic'?.20:style==='dream'?.13:.08
  return {...pin,curvature:i%2===0?-.15:.15,settings:{...pin.settings,backgroundColor:palette[Math.min(2,Math.floor(u*3))],cameraPos:[base[0]+sway*Math.abs(base[2])*amplitude,base[1]+.25*Math.sin(u*Math.PI),base[2]*(1-amplitude*intensity)],cameraLookAt:[target[0]+sway*.2,target[1],target[2]],cameraFov:Math.max(18,Math.min(75,settings.cameraFov+(style==='dramatic'?7:4)*(.5-intensity))),noteLightIntensity:Math.max(0,settings.noteLightIntensity*(.75+.5*intensity)),bloomGlowStrength:Math.max(0,Math.min(4,(pin.settings.bloomGlowStrength??settings.bloomGlowStrength)*(style==='dream'?1.22:1))) }}
 })
}
