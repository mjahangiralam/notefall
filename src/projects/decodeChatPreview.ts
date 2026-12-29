/** Decode bounded legacy JSON or NF2 fixed-record previews. */
export function decodeChatPreview(encoded:string){
 if(encoded.length>12000||!/^[A-Za-z0-9_-]+$/.test(encoded))throw Error('Invalid preview link.')
 const binary=atob(encoded.replace(/-/g,'+').replace(/_/g,'/'))
 const bytes=Uint8Array.from(binary,c=>c.charCodeAt(0))
 const decoder=new TextDecoder('utf-8',{fatal:true})
 if(bytes[0]===78&&bytes[1]===70&&bytes[2]===50){
  if(bytes.length<5)throw Error('Invalid compact preview.')
  const header=(bytes[3]<<8)|bytes[4],offset=5+header
  if(header<2||header>2048||offset>=bytes.length||(bytes.length-offset)%8!==0||(bytes.length-offset)/8>1000)throw Error('Invalid compact preview length.')
  const meta=JSON.parse(decoder.decode(bytes.subarray(5,offset)))
  if(meta?.v!==2)throw Error('Unsupported compact preview.')
  const notes:number[][]=[]
  for(let i=offset;i<bytes.length;i+=8)notes.push([bytes[i],(bytes[i+1]<<16)|(bytes[i+2]<<8)|bytes[i+3],(bytes[i+4]<<8)|bytes[i+5],bytes[i+6],bytes[i+7]])
  return {...meta,notes}
 }
 return JSON.parse(decoder.decode(bytes))
}
