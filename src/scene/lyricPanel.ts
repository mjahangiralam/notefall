import {lyricIndex,type LyricCue} from '../midi/lyrics'
export function drawLyricPanel(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,cues:readonly LyricCue[],time:number,scale:number,color:string){
 if(w<=0||h<=0)return
 ctx.save();ctx.translate(x,y);ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip()
 ctx.fillStyle='#10131c';ctx.fillRect(0,0,w,h)
 const g=ctx.createRadialGradient(w*.5,h*.5,0,w*.5,h*.5,Math.max(w,h)*.65)
 g.addColorStop(0,'#232938');g.addColorStop(1,'#10131c');ctx.fillStyle=g;ctx.fillRect(0,0,w,h)
 const i=lyricIndex(cues,time),current=cues[i],active=current&&time<current.end
 const font=Math.max(10,Math.min(w*.078,h*.115)*Math.max(.6,Math.min(1.5,Number.isFinite(scale)?scale:1)))
 const width=w*.86
 const draw=(text:string,cy:number,size:number,fill:string,weight:number)=>{
  ctx.font=weight+' '+size+'px system-ui, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=fill
  const lines:string[]=[];let line=''
  for(const word of text.split(/\s+/)){
   const next=line?line+' '+word:word
   if(line&&ctx.measureText(next).width>width){lines.push(line);line=word}else line=next
  }
  if(line)lines.push(line)
  const shown=lines.slice(0,4);if(lines.length>4)shown[3]+='…'
  shown.forEach((line,j)=>ctx.fillText(line,w/2,cy+(j-(shown.length-1)/2)*size*1.25,width))
 }
 if(!cues.length)draw('Import lyrics to begin',h*.5,font,'#a6b0c0',500)
 else{
  const prev=active?cues[i-1]:current,next=cues[i+1]
  if(prev)draw(prev.text,h*.18,font*.57,'#818b9b',400)
  if(active){
   const validColor=/^#[0-9a-f]{6}$/i.test(color)?color:'#f1d69b'
   // Timed words use their authored timestamps. Ordinary LRC/SRT highlights the entire active line.
   if(current.words?.length&&current.words.map(w=>w.text).join('').trim()===current.text&&current.text.length<120){
    ctx.font='650 '+font+'px system-ui, sans-serif'
    const total=ctx.measureText(current.words.map(w=>w.text).join('')).width
    if(total<=width){
     let pos=(w-total)/2;ctx.textAlign='left';ctx.textBaseline='middle'
     for(const word of current.words){ctx.fillStyle=word.time<=time?validColor:'#9aa3b2';ctx.fillText(word.text,pos,h*.5);pos+=ctx.measureText(word.text).width}
    }else draw(current.text,h*.5,font,validColor,650)
   }else draw(current.text,h*.5,font,validColor,650)
  }else draw(i<0?'Ready':'♪',h*.5,font,'#a6b0c0',500)
  if(next)draw(next.text,h*.82,font*.57,'#a6b0c0',400)
 }
 ctx.restore()
}
