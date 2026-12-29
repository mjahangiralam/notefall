import {useEffect,useRef} from 'react'
import {PerspectiveCamera,Vector3} from 'three'
import type {StreamNotes} from '../musicAnalysis/muscriptor'
import {isBlackKey} from '../keyboard/layout'
const COLORS=['#7ac9ff','#d6a9ff','#f5c275','#81dfc6','#ff9caf','#a5b8ff','#b9d982']
function color(s:string){let h=0;for(const c of s)h=(h*31+c.charCodeAt(0))>>>0;return COLORS[h%COLORS.length]}
const ease=(x:number)=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
/** Independent, lightweight perspective stage, projected onto a 2D canvas.
 * The camera rolls 90 degrees after a dolly-out, then returns. Does not
 * modify the editor's saved camera, transport, or project. */
export function MuscriptorStage({stream,phase,duration}:{stream:StreamNotes;phase:'idle'|'running'|'returning';duration:number}){
 const ref=useRef<HTMLCanvasElement>(null),live=useRef({stream,phase,duration});live.current={stream,phase,duration}
 useEffect(()=>{
  const canvas=ref.current;if(!canvas)return
  const ctx=canvas.getContext('2d');if(!ctx)return
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const camera=new PerspectiveCamera(40,1,.1,500),point=new Vector3()
  let raf=0,last=performance.now(),t=0,roll=0,dolly=0,visibleEnd=8
  function draw(now:number){
   if(!canvas||!ctx)return
   const current=live.current,dt=Math.min(.08,(now-last)/1000);last=now
   t=Math.max(0,Math.min(1,t+(current.phase==='running'?1:-1)*dt/1.8))
   const targetDolly=ease(t*2),targetRoll=ease((t-.42)/.58)
   dolly=reduced?Number(current.phase==='running'):targetDolly
   roll=reduced?Number(current.phase==='running'):targetRoll
   const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(2,window.devicePixelRatio||1)
   if(w>0&&h>0){
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}
    ctx.setTransform(dpr,0,0,dpr,0,0)
    ctx.fillStyle='#080f1b';ctx.fillRect(0,0,w,h)
    const latest=Array.from(current.stream.notes.values())
    let maxTime=8;for(const n of latest)maxTime=Math.max(maxTime,n.end??n.start+.12)
    const goal=Math.min(Math.max(8,current.duration||maxTime),Math.max(8,maxTime+1))
    visibleEnd+=(goal-visibleEnd)*(1-Math.exp(-dt*5))
    // Portrait-like world becomes a horizontal roll as camera rolls toward a left-hand keyboard.
    const aspect=w/h,theta=Math.PI/2*roll
    camera.aspect=aspect
    camera.position.set(0,0,Math.max(20,12*aspect)*(.95+.35*dolly))
    camera.up.set(-Math.sin(theta),Math.cos(theta),0)
    camera.lookAt(0,0,0)
    camera.updateProjectionMatrix();camera.updateMatrixWorld()
    // Account for both projected dimensions throughout the turn.
    const span=12,rollSpan=14,extentX=Math.abs(Math.cos(theta))*span+Math.abs(Math.sin(theta))*rollSpan,extentY=Math.abs(Math.sin(theta))*span+Math.abs(Math.cos(theta))*rollSpan
    const fit=Math.max(extentY,extentX/aspect)
    camera.position.z=fit/(2*Math.tan(20*Math.PI/180))*1.13*(1+.12*dolly);camera.updateMatrixWorld()
    const project=(x:number,y:number)=>{point.set(x,y,0).project(camera);return [(point.x+1)*w/2,(1-point.y)*h/2] as const}
    function quad(x:number,y:number,width:number,height:number,fill:string,stroke?:string,alpha=1){
     const p=[project(x,y),project(x+width,y),project(x+width,y+height),project(x,y+height)]
     ctx!.globalAlpha=alpha;ctx!.beginPath();ctx!.moveTo(...p[0]);for(let i=1;i<4;i++)ctx!.lineTo(...p[i]);ctx!.closePath();ctx!.fillStyle=fill;ctx!.fill();if(stroke){ctx!.strokeStyle=stroke;ctx!.lineWidth=.65;ctx!.stroke()}ctx!.globalAlpha=1
    }
    const left=-6,base=-6.9,keyWidth=12/88,keyHeight=1.3,laneBase=base+keyHeight,laneHeight=12.2
    quad(left,laneBase,12,laneHeight,'#111c2d')
    for(let p=21;p<=108;p++){const x=left+(p-21)*keyWidth
     if(isBlackKey(p))quad(x,laneBase,keyWidth,laneHeight,'#0d1524')
     quad(x,base,keyWidth-.008,keyHeight,isBlackKey(p)?'#182235':'#e8eff6','#101a29')
    }
    for(let k=0;k<=8;k++){const y=laneBase+k*laneHeight/8;const p=project(left,y),q=project(left+12,y);ctx.beginPath();ctx.moveTo(...p);ctx.lineTo(...q);ctx.strokeStyle='#29384f';ctx.stroke()}
    // Display the most recent window of very large streams, while retaining
    // all events for the actual server MIDI. Notes grow when end events arrive.
    const recent=latest.length>6000?latest.slice(-6000):latest
    for(const n of recent){
     if(n.pitch<21||n.pitch>108||n.start>visibleEnd)continue
     const x=left+(n.pitch-21)*keyWidth+.012,y=laneBase+n.start/visibleEnd*laneHeight
     const end=Math.min(visibleEnd,n.end??n.start+.15),height=Math.max(.035,(end-n.start)/visibleEnd*laneHeight)
     quad(x,y,keyWidth-.025,height,color(n.instrument),undefined,Math.max(.12,Math.min(1,(now-n.received)/220)))
    }
    ctx.fillStyle='#dbe7f5';ctx.font='12px system-ui';ctx.fillText('STREAMING PIANO ROLL',14,21);ctx.fillStyle='#9daec4';ctx.fillText(latest.length.toLocaleString()+' note attacks · '+visibleEnd.toFixed(1)+' s view',14,38)
   }
   raf=requestAnimationFrame(draw)
  }
  raf=requestAnimationFrame(draw);return()=>cancelAnimationFrame(raf)
 },[])
 return <canvas ref={ref} aria-label="Live cinematic piano roll showing transcribed note events" className="w-full rounded-field border border-glass-edge" style={{height:350,display:'block'}}/>
}
