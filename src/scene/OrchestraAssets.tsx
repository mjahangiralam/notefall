import {useEffect,useMemo,useState} from 'react'
import {useThree} from '@react-three/fiber'
import * as THREE from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import type {InstrumentModel} from './instrumentAppearance'
import {modelForTrack} from './instrumentAppearance'
import type {ParsedSong} from '../midi/types'
export const ORCHESTRA_ASSETS:Partial<Record<InstrumentModel,{file:string;size:number}>>={grandPiano:{file:'grand-piano.glb',size:2.8},violin:{file:'violin.glb',size:1.1},cello:{file:'cello.glb',size:1.7},frenchHorn:{file:'french-horn.glb',size:1.05}}
const cache=new Map<string,Promise<THREE.Group>>(),ready=new Map<string,THREE.Group>()
function load(file:string):Promise<THREE.Group>{
 const existing=cache.get(file);if(existing)return existing
 const result=new GLTFLoader().loadAsync('/studio-assets/'+file).then(g=>{
  if(!g.scene.children.length)throw Error('Empty orchestra model '+file)
  ready.set(file,g.scene);return g.scene
 }).catch(e=>{cache.delete(file);throw e})
 cache.set(file,result);return result
}
export async function preloadOrchestraAssets(song:ParsedSong){
 const files=new Set(song.tracks.filter(t=>t.hasNotes).map(t=>ORCHESTRA_ASSETS[modelForTrack(t)]?.file).filter((f):f is string=>!!f))
 await Promise.all([...files].map(load))
}
export function OrchestraAsset({model,fallback}:{model:InstrumentModel;fallback:React.ReactNode}){
 const spec=ORCHESTRA_ASSETS[model],file=spec?.file??'',size=spec?.size??1
 const [loaded,setLoaded]=useState<THREE.Group|null>(()=>ready.get(file)??null),[failed,setFailed]=useState(false)
 const invalidate=useThree(s=>s.invalidate)
 useEffect(()=>{let cancelled=false;setLoaded(ready.get(file)??null);setFailed(false);if(file)void load(file).then(g=>{if(!cancelled){setLoaded(g);invalidate()}},()=>{if(!cancelled){setFailed(true);invalidate()}});return()=>{cancelled=true}},[file,invalidate])
 const object=useMemo(()=>{if(!loaded)return null
  const g=loaded.clone(true);g.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(g),dims=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3()),scale=size/Math.max(.0001,dims.x,dims.y,dims.z)
  const wrapper=new THREE.Group();wrapper.scale.setScalar(scale);g.position.sub(new THREE.Vector3(center.x,box.min.y,center.z));wrapper.add(g)
  wrapper.traverse(o=>{if(o instanceof THREE.Mesh){o.castShadow=true;o.receiveShadow=true}})
  return wrapper
 },[loaded,size])
 if(!spec)return <>{fallback}</>
 if(!object)return <group><>{fallback}</>{failed&&<mesh position={[0,1.6,0]}><sphereGeometry args={[.055,10,8]}/><meshBasicMaterial color="#d97706"/></mesh>}</group>
 return <primitive object={object} dispose={null}/>
}
