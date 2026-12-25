// Package the pinned Apache-licensed Basic Pitch library and model locally.
// Keep the optional neural runtime isolated from the application's npm lockfile.
import {mkdtemp,mkdir,writeFile,readFile,cp,rm,readdir} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
import {build} from 'esbuild'
const temp=await mkdtemp(path.join(tmpdir(),'nf-basic-pitch-'))
const target=path.resolve('public/neural-transcription')
try{
 await writeFile(path.join(temp,'package.json'),JSON.stringify({private:true,dependencies:{'@spotify/basic-pitch':'1.0.1','@tensorflow/tfjs':'3.21.0'}}))
 execFileSync('npm',['install','--ignore-scripts','--no-audit','--no-fund','--prefix',temp],{stdio:'inherit'})
 const source=path.join(temp,'node_modules/@spotify/basic-pitch')
 const model=JSON.parse(await readFile(path.join(source,'model/model.json'),'utf8'))
 if(!Array.isArray(model.weightsManifest)||!model.weightsManifest.length)throw Error('Invalid Basic Pitch model')
 await mkdir(target,{recursive:true})
 for(const group of model.weightsManifest)for(const shard of group.paths){
  if(typeof shard!=='string'||!/^[-A-Za-z0-9_.]+\.bin$/.test(shard))throw Error('Unexpected model shard path')
  const b=await readFile(path.join(source,'model',shard));if(!b.length)throw Error('Empty model shard')
  await writeFile(path.join(target,shard),b)
 }
 await writeFile(path.join(target,'model.json'),JSON.stringify(model))
 const entry=path.join(temp,'browser.mjs')
 await writeFile(entry,"export {BasicPitch,outputToNotesPoly,noteFramesToTime} from '@spotify/basic-pitch'; export {setBackend,ready,engine} from '@tensorflow/tfjs';")
 await build({entryPoints:[entry],bundle:true,platform:'browser',format:'esm',target:'es2020',minify:true,legalComments:'external',outfile:path.join(target,'runtime.mjs')})
 const license=(await readdir(source)).find(n=>/^license(?:\.|$)/i.test(n));if(!license)throw Error('Basic Pitch license missing')
 await cp(path.join(source,license),path.join(target,'LICENSE.txt'))
 // Include redistribution notices for bundled dependencies when available.
 const notices=[]
 async function collect(dir){for(const item of await readdir(dir,{withFileTypes:true})){if(!item.isDirectory()||item.name.startsWith('.'))continue;const p=path.join(dir,item.name);if(item.name.startsWith('@')){await collect(p);continue}let meta;try{meta=JSON.parse(await readFile(path.join(p,'package.json'),'utf8'))}catch{continue}const names=await readdir(p);const lic=names.find(n=>/^licen[cs]e(?:\.|$)/i.test(n));if(lic)try{notices.push(meta.name+' '+meta.version+'\n'+await readFile(path.join(p,lic),'utf8'))}catch{}if(names.includes('node_modules'))await collect(path.join(p,'node_modules'))}}
 await collect(path.join(temp,'node_modules'))
 await writeFile(path.join(target,'THIRD-PARTY-LICENSES.txt'),notices.join('\n\n-----\n\n'))
 console.log('VERIFIED BASIC PITCH model and browser runtime')
}finally{await rm(temp,{recursive:true,force:true})}
