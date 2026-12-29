import {describe,it,expect} from 'vitest'
import {approvedEndpoint,StreamNotes,eventValue,consumeStream,describePCM} from './muscriptor'
describe('MuScriptor streaming contract',()=>{
 it('validates endpoints and notes',()=>{
  expect(approvedEndpoint('https://example.com/')).toBe('https://example.com')
  expect(approvedEndpoint('http://example.com')).toBeNull()
  expect(eventValue({type:'start',index:0,pitch:999,start_time:0,instrument:'piano'})).toBeNull()
  const state=new StreamNotes()
  state.apply({type:'start',index:0,pitch:60,start_time:.5,instrument:'piano'},1)
  state.apply({type:'end',start_event_index:0,end_time:.8},2)
  expect(state.notes.get(0)?.end).toBe(.8)
 })
 it('reads chunked SSE and returns original MIDI bytes',async()=>{
  const raw='MThd'+String.fromCharCode(0,0,0,6,0,0,0,1,0,96)
  const complete=JSON.stringify({type:'transcription_complete',data:btoa(raw)})
  const enc=new TextEncoder(),events:unknown[]=[]
  const stream=new ReadableStream({start(c){for(const part of ['data: {"type":"start","index":0,"pitch":60,"start_time":0,"instrument":"piano"}\r\n','\r\ndata: '+complete+'\n\n'])c.enqueue(enc.encode(part));c.close()}})
  const result=await consumeStream(new Response(stream,{headers:{'Content-Type':'text/event-stream'}}),e=>events.push(e))
  expect(new Uint8Array(result).length).toBe(14);expect(events).toHaveLength(2)
 })
 it('fails incomplete streams and summarizes silent audio',async()=>{
  await expect(consumeStream(new Response('data: {"type":"progress","completed":1,"total":2}\n\n',{headers:{'Content-Type':'text/event-stream'}}),()=>{})).rejects.toThrow('before returning')
  expect(describePCM(new Float32Array(16000),16000,1).duration).toBe(1)
 })
})
