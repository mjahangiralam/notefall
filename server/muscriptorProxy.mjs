// Bounded gateway for one explicitly approved inference service; never an arbitrary proxy.
export const UPSTREAM='https://muscriptor.kyutai.org'
export const SITE='https://notefall.aieconlab.org'
export const MAX_SECONDS=90
const MAX_BYTES=44+16000*2*MAX_SECONDS
export function validateRequest(body){
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!['audio','instruments','consent'].includes(k))||body.consent!==true||typeof body.audio!=='string'||body.audio.length>Math.ceil(MAX_BYTES/3)*4||body.audio.length%4||!/^([A-Za-z0-9+/]+)={0,2}$/.test(body.audio))throw Error('Invalid or oversized audio request.')
 const audio=Buffer.from(body.audio,'base64')
 if(audio.length<46||audio.length>MAX_BYTES||audio.toString('ascii',0,4)!=='RIFF'||audio.readUInt32LE(4)!==audio.length-8||audio.toString('ascii',8,16)!=='WAVEfmt '||audio.readUInt32LE(16)!==16||audio.readUInt16LE(20)!==1||audio.readUInt16LE(22)!==1||audio.readUInt32LE(24)!==16000||audio.readUInt32LE(28)!==32000||audio.readUInt16LE(32)!==2||audio.readUInt16LE(34)!==16||audio.toString('ascii',36,40)!=='data'||audio.readUInt32LE(40)!==audio.length-44||(audio.length-44)%2!==0)throw Error('Expected up to 90 seconds of 16 kHz mono PCM WAV.')
 const groups=body.instruments
 if(!Array.isArray(groups)||groups.length>36||groups.some(g=>typeof g!=='string'||!/^[a-z0-9_]{1,64}$/.test(g))||new Set(groups).size!==groups.length)throw Error('Invalid instrument selection.')
 const form=new FormData();form.append('file',new Blob([audio],{type:'audio/wav'}),'input.wav')
 for(const group of groups)form.append('instruments',group)
 form.append('detect_tempo','best-effort')
 return form
}
export function permittedOrigin(headers){
 return headers.origin===SITE&&(!headers['sec-fetch-site']||headers['sec-fetch-site']==='same-origin')
}
