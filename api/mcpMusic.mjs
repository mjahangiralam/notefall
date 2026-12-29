// Pure, bounded music utilities. No storage, external calls, or audio inference.
export const MAX_PREVIEW=1000
const GM='Acoustic Grand Piano|Bright Acoustic Piano|Electric Grand Piano|Honky-tonk Piano|Electric Piano 1|Electric Piano 2|Harpsichord|Clavinet|Celesta|Glockenspiel|Music Box|Vibraphone|Marimba|Xylophone|Tubular Bells|Dulcimer|Drawbar Organ|Percussive Organ|Rock Organ|Church Organ|Reed Organ|Accordion|Harmonica|Tango Accordion|Acoustic Guitar (nylon)|Acoustic Guitar (steel)|Electric Guitar (jazz)|Electric Guitar (clean)|Electric Guitar (muted)|Overdriven Guitar|Distortion Guitar|Guitar Harmonics|Acoustic Bass|Electric Bass (finger)|Electric Bass (pick)|Fretless Bass|Slap Bass 1|Slap Bass 2|Synth Bass 1|Synth Bass 2|Violin|Viola|Cello|Contrabass|Tremolo Strings|Pizzicato Strings|Orchestral Harp|Timpani|String Ensemble 1|String Ensemble 2|Synth Strings 1|Synth Strings 2|Choir Aahs|Voice Oohs|Synth Voice|Orchestra Hit|Trumpet|Trombone|Tuba|Muted Trumpet|French Horn|Brass Section|Synth Brass 1|Synth Brass 2|Soprano Sax|Alto Sax|Tenor Sax|Baritone Sax|Oboe|English Horn|Bassoon|Clarinet|Piccolo|Flute|Recorder|Pan Flute|Blown Bottle|Shakuhachi|Whistle|Ocarina|Lead 1 (square)|Lead 2 (sawtooth)|Lead 3 (calliope)|Lead 4 (chiff)|Lead 5 (charang)|Lead 6 (voice)|Lead 7 (fifths)|Lead 8 (bass + lead)|Pad 1 (new age)|Pad 2 (warm)|Pad 3 (polysynth)|Pad 4 (choir)|Pad 5 (bowed)|Pad 6 (metallic)|Pad 7 (halo)|Pad 8 (sweep)|FX 1 (rain)|FX 2 (soundtrack)|FX 3 (crystal)|FX 4 (atmosphere)|FX 5 (brightness)|FX 6 (goblins)|FX 7 (echoes)|FX 8 (sci-fi)|Sitar|Banjo|Shamisen|Koto|Kalimba|Bag Pipe|Fiddle|Shanai|Tinkle Bell|Agogo|Steel Drums|Woodblock|Taiko Drum|Melodic Tom|Synth Drum|Reverse Cymbal|Guitar Fret Noise|Breath Noise|Seashore|Bird Tweet|Telephone Ring|Helicopter|Applause|Gunshot'.split('|')
const FAMILIES=['Piano','Chromatic percussion','Organ','Guitar','Bass','Strings','Ensemble','Brass','Reed','Pipe','Synth lead','Synth pad','Synth effects','Ethnic','Percussive','Sound effects']
export function instruments(query=''){
 const q=String(query).trim().toLowerCase()
 return GM.map((name,program)=>({program,name,family:FAMILIES[program>>3]})).filter(x=>!q||x.name.toLowerCase().includes(q)||x.family.toLowerCase().includes(q)||String(x.program)===q)
}
export function diagnose(notes){
 const groups=new Map(),events=[],shortNotes=notes.filter(n=>n[2]<60).length
 for(const n of notes){const k=n[4]+':'+n[0],g=groups.get(k)??[];g.push(n);groups.set(k,g);events.push([n[1],1],[n[1]+n[2],-1])}
 let overlaps=0,rapidRepeats=0,exactDuplicateAttacks=0
 for(const g of groups.values()){g.sort((a,b)=>a[1]-b[1]);let lastEnd=-1,lastStart=-1;for(const n of g){if(n[1]<lastEnd)overlaps++;if(n[1]===lastStart)exactDuplicateAttacks++;if(lastStart>=0&&n[1]>lastStart&&n[1]-lastStart<=100)rapidRepeats++;lastEnd=Math.max(lastEnd,n[1]+n[2]);lastStart=n[1]}}
 let simultaneous=0,maximum=0
 for(const [,delta] of events.sort((a,b)=>a[0]-b[0]||a[1]-b[1])){simultaneous+=delta;maximum=Math.max(maximum,simultaneous)}
 return {noteCount:notes.length,shortNotesUnder60ms:shortNotes,sameTrackPitchOverlaps:overlaps,rapidSamePitchAttacksWithin100ms:rapidRepeats,exactDuplicateAttacks,maximumSimultaneousNotes:maximum,note:'Rapid repeats can be intentional. MIDI timing alone cannot prove a transcription error; do not merge them automatically.'}
}
export function transform(notes,opts){
 const semitones=opts.semitones??0,speed=opts.speed??1,velocityScale=opts.velocityScale??1,repair=opts.repairOverlaps??false
 if(!Number.isInteger(semitones)||Math.abs(semitones)>24||!Number.isFinite(speed)||speed<.5||speed>2||!Number.isFinite(velocityScale)||velocityScale<.25||velocityScale>2||typeof repair!=='boolean')throw Error('Invalid transformation.')
 const out=notes.map(n=>[n[0]+semitones,Math.round(n[1]/speed),Math.max(25,Math.round(n[2]/speed)),Math.max(1,Math.min(127,Math.round(n[3]*velocityScale))),n[4]])
 if(out.some(n=>n[0]<0||n[0]>127||n[1]>240000||n[2]>60000||n[1]+n[2]>300000))throw Error('Transformation exceeds preview pitch or timing bounds.')
 if(repair){
  const groups=new Map()
  for(const n of out){const key=n[4]+':'+n[0],g=groups.get(key)??[];g.push(n);groups.set(key,g)}
  for(const g of groups.values()){g.sort((a,b)=>a[1]-b[1]);for(let i=0;i<g.length-1;i++){const delta=g[i+1][1]-g[i][1];if(delta<25)throw Error('Attacks closer than 25 ms cannot be repaired without removing an attack. No notes were changed.');g[i][2]=Math.min(g[i][2],delta)}}
 }
 return out.sort((a,b)=>a[1]-b[1]||a[4]-b[4]||a[0]-b[0])
}
export function arrange(notes,tracks,difficulty,leadTrack=0){
 if(!['easy','medium','hard','impossible'].includes(difficulty)||!Number.isInteger(leadTrack)||leadTrack<0||leadTrack>=tracks.length||tracks[leadTrack][2])throw Error('Choose a pitched lead track and a valid difficulty.')
 const max={easy:1,medium:2,hard:4,impossible:Infinity}[difficulty],minGap=difficulty==='easy'?150:0
 const source=notes.filter(n=>!tracks[n[4]][2]&&(difficulty!=='easy'||n[4]===leadTrack)).slice().sort((a,b)=>a[1]-b[1]||Number(b[4]===leadTrack)-Number(a[4]===leadTrack)||b[3]-a[3]||b[0]-a[0])
 const out=[],active=[],lastByPitch=new Map();let lastLead=-Infinity
 for(const src of source){
  const lead=src[4]===leadTrack
  if(lead&&src[1]-lastLead<minGap)continue
  const prev=lastByPitch.get(src[0])
  if(prev&&src[1]-prev[1]<25)continue // simultaneous unison / too close for a single piano key
  for(let i=active.length-1;i>=0;i--)if(active[i].n[1]+active[i].n[2]<=src[1])active.splice(i,1)
  const index=active.findIndex(a=>a.n===prev)
  if(active.length-(index>=0?1:0)>=max){
   if(!lead)continue
   const victim=active.findIndex(a=>!a.lead&&a.n!==prev&&src[1]-a.n[1]>=25)
   if(victim<0)continue
   active[victim].n[2]=Math.min(active[victim].n[2],src[1]-active[victim].n[1]);active.splice(victim,1)
  }
  if(prev&&prev[1]+prev[2]>src[1]){prev[2]=src[1]-prev[1];const i=active.findIndex(a=>a.n===prev);if(i>=0)active.splice(i,1)}
  const n=[src[0],src[1],src[2],src[3],0];out.push(n);active.push({n,lead});lastByPitch.set(n[0],n)
  if(lead)lastLead=src[1]
 }
 if(!out.length)throw Error('No pitched notes in this arrangement.')
 return out
}
const QUALITIES={major:[0,4,7],minor:[0,3,7],diminished:[0,3,6],sus2:[0,2,7],sus4:[0,5,7],dominant7:[0,4,7,10],major7:[0,4,7,11],minor7:[0,3,7,10]}
export function generateStudy(args){
 const {chords,bpm=100,repeats=2,style='arpeggio'}=args
 if(!Array.isArray(chords)||chords.length<1||chords.length>16||!Number.isInteger(repeats)||repeats<1||repeats>8||!Number.isInteger(bpm)||bpm<40||bpm>200||!['arpeggio','block','cinematic'].includes(style))throw Error('Invalid progression, repetitions, tempo or style.')
 const progression=chords.map(c=>{if(!c||!Number.isInteger(c.root)||c.root<0||c.root>11||!Object.hasOwn(QUALITIES,c.quality))throw Error('Invalid chord.');return [c.root,QUALITIES[c.quality]]})
 const tracks=[['Piano',0,0],['Bass',32,0],...(style==='cinematic'?[['Strings',48,0]]:[])]
 const notes=[],beat=60000/bpm
 const add=(pitch,start,duration,velocity,track)=>{if(start<=240000&&start+duration<=300000)notes.push([pitch,Math.round(start),Math.round(duration),velocity,track]);else throw Error('Study exceeds preview timing limit. Reduce repetitions.')}
 for(let bar=0;bar<progression.length*repeats;bar++){
  const [root,intervals]=progression[bar%progression.length],start=bar*4*beat
  const pitches=intervals.map(i=>60+root+i)
  for(let b=0;b<4;b+=2)add(36+root,start+b*beat,beat*1.8,76,1)
  if(style==='block'){for(const pitch of pitches)for(let b=0;b<4;b+=2)add(pitch,start+b*beat,beat*1.75,86,0)}
  else{
   const pattern=[0,1,2,1,0,2,1,2]
   for(let i=0;i<8;i++)add(pitches[pattern[i]%pitches.length]+(i===6?12:0),start+i*beat/2,beat*.43,i%4===0?92:73,0)
   if(style==='cinematic')for(const pitch of pitches)add(pitch-12,start,beat*3.9,58,2)
  }
 }
 if(notes.length>MAX_PREVIEW)throw Error('Study exceeds 1,000 notes. Reduce repetitions.')
 return {tracks,notes:notes.sort((a,b)=>a[1]-b[1]||a[4]-b[4]||a[0]-b[0]),bpm}
}
/** Compact binary payload: NF2, uint16 header length, UTF-8 JSON metadata,
 * then fixed eight-byte note records. No decompression or server storage. */
export function encodePreview(meta,notes){
 const legacy=Buffer.from(JSON.stringify({v:1,...meta,notes})).toString('base64url')
 if(notes.length<=160&&legacy.length<=12000)return legacy
 const header=Buffer.from(JSON.stringify({...meta,v:2}),'utf8')
 if(header.length>2048)throw Error('Preview metadata is too large.')
 const bytes=Buffer.alloc(5+header.length+8*notes.length)
 bytes.write('NF2',0,'ascii');bytes.writeUInt16BE(header.length,3);header.copy(bytes,5)
 let pos=5+header.length
 for(const n of notes){bytes[pos]=n[0];bytes.writeUIntBE(n[1],pos+1,3);bytes.writeUInt16BE(n[2],pos+4);bytes[pos+6]=n[3];bytes[pos+7]=n[4];pos+=8}
 const encoded=bytes.toString('base64url')
 if(encoded.length>12000)throw Error('Preview link too long. Reduce note count or track names.')
 return encoded
}
