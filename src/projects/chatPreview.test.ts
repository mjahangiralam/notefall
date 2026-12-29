import {describe,it,expect} from 'vitest'
import {decodeChatPreview} from './decodeChatPreview'
describe('MCP compact preview decoder',()=>{
 it('decodes a compact note record and legacy JSON',()=>{
  const header=new TextEncoder().encode(JSON.stringify({v:2,title:'Test',bpm:120,tracks:[['Piano',0,0]],view:'piano'}))
  const data=new Uint8Array(5+header.length+8);data.set([78,70,50,header.length>>8,header.length&255]);data.set(header,5);data.set([60,0,0,100,0,200,100,0],5+header.length)
  const encoded=btoa(String.fromCharCode(...data)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
  expect(decodeChatPreview(encoded).notes).toEqual([[60,100,200,100,0]])
  expect(decodeChatPreview(btoa('{"v":1}').replace(/=+$/,'')).v).toBe(1)
  expect(()=>decodeChatPreview('TkYy')).toThrow()
 })
})
