import {describe,it,expect,vi} from 'vitest'
import {discoverDemucsEndpoint,readDemucsResult} from './hostedDemucs'
describe('public Demucs API contract',()=>{
 it('detects the two audio outputs from metadata without assuming their order',()=>{
  const info={named_endpoints:{'/inference':{parameters:[{component:'Audio'}],returns:[{component:'Audio',label:'No Vocals / Instrumental'},{component:'Audio',label:'Vocals'}]}}}
  expect(discoverDemucsEndpoint(info)).toEqual({name:'/inference',vocalsIndex:1,instrumentalIndex:0})
  expect(()=>discoverDemucsEndpoint({named_endpoints:{'/other':{parameters:[{component:'Text'}],returns:[]}}})).toThrow()
 })
 it('handles heartbeat and split CRLF SSE messages',async()=>{
  const enc=new TextEncoder(),stream=new ReadableStream({start(c){for(const s of ['event: heartbeat\r\n\r\n','event: complete\r\n','data: [{"url":"a"},{"url":"b"}]\r\n\r\n'])c.enqueue(enc.encode(s));c.close()}})
  expect(await readDemucsResult(new Response(stream),vi.fn())).toEqual([{url:'a'},{url:'b'}])
 })
 it('surfaces quota or inference errors, not false success',async()=>{
  await expect(readDemucsResult(new Response('event: error\ndata: "GPU quota exhausted"\n\n'),vi.fn())).rejects.toThrow('GPU quota exhausted')
  await expect(readDemucsResult(new Response('event: heartbeat\n\n'),vi.fn())).rejects.toThrow('without returning')
 })
})
