import {test} from 'node:test'
import assert from 'node:assert/strict'
import {rpc,callTool} from '../api/mcp.mjs'
test('MCP initializes, lists actual tools and handles notifications',()=>{const r=rpc({jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-03-26'}});assert.equal(r.result.protocolVersion,'2025-03-26');assert.equal(rpc({jsonrpc:'2.0',id:2,method:'tools/list'}).result.tools.length,10);assert.equal(rpc({jsonrpc:'2.0',method:'notifications/initialized'}),null)})
test('MCP generates bounded local preview and validates note tracks',()=>{const args={title:'Original study',tracks:[{name:'Piano',program:0}],notes:[{pitch:60,start:0,duration:1}]};const result=callTool('create_midi_preview',args).structuredContent;assert.ok(result.previewUrl.startsWith('https://notefall.aieconlab.org/#nf-midi='));const p=JSON.parse(Buffer.from(result.previewUrl.split('=')[1],'base64url'));assert.deepEqual(p.notes,[[60,0,1000,102,0]]);assert.throws(()=>callTool('create_midi_preview',{...args,notes:[{pitch:60,start:0,duration:1,track:2}]}));assert.equal(callTool('analyze_note_sequence',{notes:args.notes}).structuredContent.noteCount,1)})

test('compact preview carries 1000 notes in a bounded URL',()=>{
 const notes=Array.from({length:1000},(_,i)=>({pitch:60+i%12,start:i*.1,duration:.08}))
 const r=callTool('create_midi_preview',{title:'Long original exercise',tracks:[{name:'Piano',program:0}],notes}).structuredContent
 const bytes=Buffer.from(r.previewUrl.split('=')[1],'base64url')
 assert.equal(bytes.subarray(0,3).toString(),'NF2');assert.equal((bytes.length-5-bytes.readUInt16BE(3))/8,1000);assert.ok(r.previewUrl.length<12100)
})
test('diagnostics and overlap repair preserve repeat attacks',()=>{
 const args={title:'Repeat study',tracks:[{name:'Piano',program:0}],notes:[{pitch:60,start:0,duration:.3},{pitch:60,start:.2,duration:.1}]}
 assert.equal(callTool('diagnose_note_sequence',{notes:args.notes}).structuredContent.sameTrackPitchOverlaps,1)
 const r=callTool('transform_midi_preview',{...args,repairOverlaps:true,semitones:2}).structuredContent
 assert.equal(r.noteCount,2);assert.equal(r.diagnostics.sameTrackPitchOverlaps,0)
 const p=JSON.parse(Buffer.from(r.previewUrl.split('=')[1],'base64url'));assert.deepEqual(p.notes.map(n=>n.slice(0,3)),[[62,0,200],[62,200,100]])
 assert.throws(()=>callTool('transform_midi_preview',{...args,repairOverlaps:true,notes:[args.notes[0],{pitch:60,start:.01,duration:.1}]}))
})
test('difficulty selection and original chord generation work',()=>{
 const tracks=[{name:'Lead',program:0},{name:'Bass',program:32}],notes=[{pitch:60,start:0,duration:.3,track:0},{pitch:36,start:0,duration:.3,track:1},{pitch:64,start:.5,duration:.3,track:0}]
 assert.equal(callTool('arrange_midi_preview',{title:'Study',tracks,notes,difficulty:'easy'}).structuredContent.noteCount,2)
 assert.equal(callTool('arrange_midi_preview',{title:'Study',tracks,notes,difficulty:'medium'}).structuredContent.noteCount,3)
 const r=callTool('generate_original_study',{title:'Chord study',chords:[{root:0,quality:'major'},{root:9,quality:'minor'}],repeats:1,style:'cinematic'}).structuredContent
 assert.equal(r.noteCount,26);assert.ok(r.previewUrl.includes('#nf-midi='))
 assert.equal(callTool('list_instrument_programs',{}).structuredContent.instruments.length,128)
 assert.equal(callTool('list_instrument_programs',{query:'violin'}).structuredContent.instruments[0].program,40)
 assert.equal(callTool('get_transcription_workflow',{}).structuredContent.mode,'high_accuracy')
})
