/** Write a minimal standards-compliant single-sample SF2. The result is
 * ordinary project-compatible data, not a transient app-only preset. */
const bytes=(n:number)=>new Uint8Array(n)
const view=(a:Uint8Array)=>new DataView(a.buffer,a.byteOffset,a.byteLength)
const ascii=(a:Uint8Array,at:number,s:string,n=s.length)=>{for(let i=0;i<Math.min(n,s.length);i++)a[at+i]=s.charCodeAt(i)&127}
const u16=(a:Uint8Array,at:number,n:number)=>view(a).setUint16(at,n,true)
const u32=(a:Uint8Array,at:number,n:number)=>view(a).setUint32(at,n,true)
const join=(xs:Uint8Array[])=>{const out=bytes(xs.reduce((n,x)=>n+x.length,0));let at=0;for(const x of xs){out.set(x,at);at+=x.length}return out}
const tag=(s:string)=>{const a=bytes(4);ascii(a,0,s);return a}
function chunk(id:string,data:Uint8Array){const h=bytes(8);ascii(h,0,id);u32(h,4,data.length);return join([h,data,...(data.length%2?[bytes(1)]:[])])}
const list=(id:string,xs:Uint8Array[])=>chunk('LIST',join([tag(id),...xs]))
export function createSampleFont(pcm:Float32Array,rate:number,root:number,name:string,loop=false):ArrayBuffer{
 if(!Number.isFinite(rate)||rate<8000||rate>96000||pcm.length<128||pcm.length>rate*12)throw Error('Sample must be 128 frames to 12 seconds at a supported sample rate.')
 root=Math.max(0,Math.min(127,Math.round(root)));name=name.trim().replace(/[^ -~]/g,'').slice(0,19)||'Custom sample'
 const smpl=bytes((pcm.length+46)*2),d=view(smpl);let peak=0
 for(const x of pcm)peak=Math.max(peak,Math.abs(Number.isFinite(x)?x:0))
 if(peak<1e-5)throw Error('The sample is silent.')
 for(let i=0;i<pcm.length;i++){const v=Number.isFinite(pcm[i])?pcm[i]:0;d.setInt16(i*2,Math.round(Math.max(-1,Math.min(1,v/peak*.9))*32767),true)}
 const ifil=bytes(4);u16(ifil,0,2);u16(ifil,2,1)
 const label=bytes(name.length+1);ascii(label,0,name)
 const info=list('INFO',[chunk('ifil',ifil),chunk('INAM',label)])
 const phdr=bytes(76);ascii(phdr,0,name,20);ascii(phdr,38,'EOP',20);u16(phdr,38+24,1)
 const pbag=bytes(8);u16(pbag,4,1)
 const pgen=bytes(8);u16(pgen,0,41);u16(pgen,2,0)
 const inst=bytes(44);ascii(inst,0,name,20);ascii(inst,22,'EOI',20);u16(inst,42,1)
 const ibag=bytes(8);u16(ibag,4,loop?3:2)
 const igen=bytes((loop?4:3)*4);u16(igen,0,58);u16(igen,2,root);let gen=4
 if(loop){u16(igen,gen,54);u16(igen,gen+2,1);gen+=4}
 u16(igen,gen,53);u16(igen,gen+2,0)
 const shdr=bytes(92);ascii(shdr,0,name,20);u32(shdr,20,0);u32(shdr,24,pcm.length);u32(shdr,28,Math.floor(pcm.length*.25));u32(shdr,32,Math.floor(pcm.length*.85));u32(shdr,36,rate);shdr[40]=root;u16(shdr,44,1)
 ascii(shdr,46,'EOS',20);for(const at of [66,70,74,78])u32(shdr,at,pcm.length+46);u32(shdr,82,rate)
 const pdta=list('pdta',[chunk('phdr',phdr),chunk('pbag',pbag),chunk('pmod',bytes(10)),chunk('pgen',pgen),chunk('inst',inst),chunk('ibag',ibag),chunk('imod',bytes(10)),chunk('igen',igen),chunk('shdr',shdr)])
 const out=chunk('RIFF',join([tag('sfbk'),info,list('sdta',[chunk('smpl',smpl)]),pdta]))
 return out.buffer as ArrayBuffer
}
