import {test} from 'node:test'
import assert from 'node:assert/strict'
import {validateRequest,permittedOrigin,SITE} from '../server/muscriptorProxy.mjs'
function wav(){const b=Buffer.alloc(46);b.write('RIFF');b.writeUInt32LE(38,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(16000,24);b.writeUInt32LE(32000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(2,40);return b.toString('base64')}
test('gateway accepts valid bounded consented PCM and only forwards supported fields',()=>{
 const data={audio:wav(),instruments:['acoustic_piano'],consent:true}
 const form=validateRequest(data)
 assert.equal(form.get('file').name,'input.wav');assert.deepEqual(form.getAll('instruments'),['acoustic_piano']);assert.equal(form.get('detect_tempo'),'best-effort')
 for(const invalid of [{...data,consent:false},{...data,url:'https://example.com'},{...data,audio:'AAAA'},{...data,instruments:['bad/name']},{...data,instruments:['acoustic_piano','acoustic_piano']}])assert.throws(()=>validateRequest(invalid))
 assert.equal(permittedOrigin({origin:SITE,'sec-fetch-site':'same-origin'}),true);assert.equal(permittedOrigin({origin:'https://example.com'}),false);assert.equal(permittedOrigin({}),false)
})
