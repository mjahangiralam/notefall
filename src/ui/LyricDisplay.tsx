import {useEffect,useMemo,useRef} from 'react'
import {useStore} from '../store'
import {audioEngine} from '../audio/engine'
import {sanitizeLyrics} from '../midi/lyrics'
import {drawLyricPanel} from '../scene/lyricPanel'
export function LyricDisplay(){
 const ref=useRef<HTMLCanvasElement>(null)
 const cues=useStore(s=>s.settings.lyricCues),clean=useMemo(()=>sanitizeLyrics(cues),[cues])
 useEffect(()=>{
  const canvas=ref.current;if(!canvas)return
  const ctx=canvas.getContext('2d');if(!ctx)return
  let raf=0,last=-Infinity,previous=''
  const loop=(now:number)=>{
   const s=useStore.getState().settings
   const r=canvas.getBoundingClientRect(),dpr=Math.min(2,window.devicePixelRatio||1),w=Math.max(1,Math.round(r.width*dpr)),h=Math.max(1,Math.round(r.height*dpr))
   const t=audioEngine.currentMidiTime()-s.lyricOffset,key=[Math.floor(t*30),w,h,s.lyricFontScale,s.lyricColor].join('/')
   if(key!==previous&&now-last>=25){if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;drawLyricPanel(ctx,0,0,w,h,clean,t,s.lyricFontScale,s.lyricColor);last=now;previous=key}
   raf=requestAnimationFrame(loop)
  }
  raf=requestAnimationFrame(loop);return()=>cancelAnimationFrame(raf)
 },[clean])
 return <canvas ref={ref} aria-label="Synchronized lyrics" className="block h-full w-full"/>
}
