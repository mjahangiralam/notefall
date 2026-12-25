import { mkdir, readFile, writeFile, rename } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import path from 'node:path'
const out='public/studio-assets'
const sf='https://raw.githubusercontent.com/mrbumpy409/GeneralUser-GS/684543d5e5efaef08d02be50dcda8d552478fa60/'
const knownBankHash='9575028c7a1f589f5770fccc8cff2734566af40cd26ed836944e9a5152688cfe'
const checkBank=(data,kind)=>{if(kind==='sf2'&&createHash('sha256').update(data).digest('hex')!==knownBankHash)throw Error('Unexpected SoundFont SHA-256')}
const assets=[
 {name:'grand-piano.glb',kind:'glb',url:'https://www.innerscene.com/api/library/grand-piano-open-lid-b0c88240/download',license:'CC0-1.0',source:'https://www.innerscene.com/tools/library/3d-parts/grand-piano-open-lid-b0c88240'},
 {name:'violin.glb',kind:'glb',url:'https://www.innerscene.com/api/library/violin-f404517d/download',license:'CC0-1.0',source:'https://www.innerscene.com/tools/library/3d-parts/violin-f404517d'},
 {name:'cello.glb',kind:'glb',url:'https://www.innerscene.com/api/library/cello-f81850b3/download',license:'CC0-1.0',source:'https://www.innerscene.com/tools/library/3d-parts/cello-f81850b3'},
 {name:'french-horn.glb',kind:'glb',url:'https://www.innerscene.com/api/library/french-horn-cca46265/download',license:'CC0-1.0',source:'https://www.innerscene.com/tools/library/3d-parts/french-horn-cca46265'},
 {name:'GeneralUser-GS.sf2',kind:'sf2',url:sf+'GeneralUser-GS.sf2',license:'GeneralUser GS License v2.0',source:'https://github.com/mrbumpy409/GeneralUser-GS'},
 {name:'GeneralUser-LICENSE.txt',kind:'license',url:sf+'documentation/LICENSE.txt',license:'GeneralUser GS License v2.0',source:'https://github.com/mrbumpy409/GeneralUser-GS/blob/main/documentation/LICENSE.txt'}
]
function validate(data,kind){
 if(kind==='glb'){
  if(data.length<1000||data.toString('ascii',0,4)!=='glTF'||data.readUInt32LE(4)!==2||data.readUInt32LE(8)!==data.length||data.readUInt32LE(16)!==0x4e4f534a)throw Error('Invalid GLB')
  const json=JSON.parse(data.subarray(20,20+data.readUInt32LE(12)).toString('utf8').trim())
  if(!json.meshes?.length||[...(json.buffers??[]),...(json.images??[])].some(x=>x.uri&&!x.uri.startsWith('data:')))throw Error('GLB must contain meshes and embedded resources')
  if(json.extensionsRequired?.some(x=>['KHR_draco_mesh_compression','EXT_meshopt_compression','KHR_texture_basisu'].includes(x)))throw Error('Model requires unsupported decoder')
 }else if(kind==='sf2'){
  if(data.length<1e6||data.toString('ascii',0,4)!=='RIFF'||data.toString('ascii',8,12)!=='sfbk')throw Error('Invalid SoundFont')
 }else if(!data.toString('utf8').includes('License v2.0'))throw Error('Unexpected SoundFont license')
}
await mkdir(out,{recursive:true})
const results=await Promise.allSettled(assets.map(async a=>{
 const target=path.join(out,a.name)
 let data
 try{data=await readFile(target);validate(data,a.kind);checkBank(data,a.kind)}catch{
  let error
  for(let attempt=0;attempt<(a.kind==='sf2'?5:3);attempt++){
   const url=a.kind==='sf2'&&attempt>=3?'https://notefall.aieconlab.org/studio-assets/GeneralUser-GS.sf2':a.url
   try{const response=await fetch(url,{signal:AbortSignal.timeout(30000),headers:{'User-Agent':'NoteFall-Studio-asset-packaging/1.0'}})
    if(!response.ok)throw Error('HTTP '+response.status)
    const length=Number(response.headers.get('content-length')??0);if(length>64*1024*1024)throw Error('Asset too large')
    data=Buffer.from(await response.arrayBuffer());if(data.length>64*1024*1024)throw Error('Asset too large');validate(data,a.kind);checkBank(data,a.kind)
    await writeFile(target+'.tmp',data);await rename(target+'.tmp',target);error=null;break
   }catch(e){error=e;await new Promise(resolve=>setTimeout(resolve,500*(attempt+1)))}
  }
  if(error)throw Error(a.name+': '+error.message)
 }
 const sha256=createHash('sha256').update(data).digest('hex')
 console.log('VERIFIED STUDIO ASSET',a.name,data.length,sha256)
 return {...a,bytes:data.length,sha256}
}))
const errors=results.filter(x=>x.status==='rejected')
if(errors.length)throw new Error(errors.map(x=>String(x.reason)).join('\n'))
await writeFile(path.join(out,'manifest.json'),JSON.stringify(results.map(x=>x.value),null,2))
