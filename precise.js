// WebM writer for timestamped VP8 and optional stereo Opus. One cluster per second.
function webmFile(width,height,duration,packets,audio){
 const bytes=(...x)=>new Uint8Array(x)
 function uint(n,count=1){
  while(n>=256**count)count++
  const a=new Uint8Array(count)
  for(let i=count-1;i>=0;i--){a[i]=n%256;n=Math.floor(n/256)}
  return a
 }
 const f64=x=>{const b=new DataView(new ArrayBuffer(8));b.setFloat64(0,x);return b.buffer}
 function el(id,...items){
  let b=new Blob(items.map(x=>typeof x==='number'?uint(x):x)),n=1
  while(b.size>=2**(7*n)-1)n++
  return new Blob([uint(id),uint(b.size+2**(7*n),n),b])
 }
 const hdr=el(0x1a45dfa3,el(0x4286,1),el(0x42f7,1),el(0x42f2,4),el(0x42f3,8),el(0x4282,'webm'),el(0x4287,4),el(0x4285,2))
 const info=el(0x1549a966,el(0x2ad7b1,1000000),el(0x4d80,'CutFrame'),el(0x5741,'CutFrame'),el(0x4489,f64(duration*1000)))
 const tracks=[el(0xae,el(0xd7,1),el(0x73c5,1),el(0x83,1),el(0x86,'V_VP8'),el(0x23e383,33333333),el(0xe0,el(0xb0,width),el(0xba,height)))]
 if(audio)tracks.push(el(0xae,el(0xd7,2),el(0x73c5,2),el(0x83,2),el(0x86,'A_OPUS'),el(0x63a2,'OpusHead',bytes(1,2,56,1,128,187,0,0,0,0,0)),el(0x56aa,6500000),el(0x56bb,80000000),el(0xe1,el(0xb5,f64(48000)),el(0x9f,2))))
 const groups=[]
 for(const p of packets.sort((a,b)=>a.t-b.t||a.track-b.track)){
  const sec=Math.floor(p.t/1000);groups[sec]??=[]
  groups[sec].push(el(0xa3,bytes(128+p.track),uint(p.t-sec*1000,2),bytes(p.key?128:0),p.data))
 }
 const clusters=groups.flatMap((g,i)=>g?[el(0x1f43b675,el(0xe7,i*1000),...g)]:[])
 return new Blob([hdr,el(0x18538067,info,el(0x1654ae6b,...tracks),...clusters)],{type:'video/webm'})
}
async function exactEncode(canvas,duration,paint,audio=null){
 if(!window.VideoEncoder||audio&&!window.AudioEncoder)throw Error('WebCodecs unavailable. Use local FFmpeg.')
 const chunks=[]
 let error
 const collect=track=>c=>{
  let data=new Uint8Array(c.byteLength);c.copyTo(data)
  chunks.push({data,t:Math.max(0,Math.round(c.timestamp/1000)),track,key:c.type==='key'})
 }
 const enc=new VideoEncoder({output:collect(1),error:e=>error=e})
 try{
  enc.configure({codec:'vp8',width:canvas.width,height:canvas.height,bitrate:3200000,framerate:30})
  for(let i=0;i<Math.round(duration*30);i++){
   if(error)throw error
   await paint(i/30)
   const frame=new VideoFrame(canvas,{timestamp:Math.round(i*1e6/30),duration:33333})
   try{enc.encode(frame,{keyFrame:i%30===0})}finally{frame.close()}
   if(enc.encodeQueueSize>6||i%15===14){await enc.flush();await new Promise(done=>setTimeout(done,0))}
  }
  await enc.flush()
 }finally{if(enc.state!=='closed')enc.close()}
 if(error||!chunks.length)throw error||Error('No frames encoded')
 if(audio){
  const ae=new AudioEncoder({output:collect(2),error:e=>error=e})
  try{
   ae.configure({codec:'opus',sampleRate:48000,numberOfChannels:2,bitrate:128000})
   for(let i=0;i<audio.length;i+=960){
    const data=new Float32Array(1920)
    for(let ch=0;ch<2;ch++)data.set(audio.getChannelData(ch).subarray(i,i+960),960*ch)
    const a=new AudioData({format:'f32-planar',numberOfChannels:2,sampleRate:48000,numberOfFrames:960,timestamp:Math.round(i/48000*1e6),data})
    try{ae.encode(a)}finally{a.close()}
    // Mid-stream flush pads Opus packets and shifts the music by 20 ms per batch.
    while(ae.encodeQueueSize>100&&!error)await new Promise(done=>setTimeout(done,5))
    if(error)throw error
   }
   await ae.flush()
  }finally{if(ae.state!=='closed')ae.close()}
  if(error)throw error
 }
 return webmFile(canvas.width,canvas.height,duration,chunks,!!audio)
}
async function mixOffline(duration){
 const ids=[...new Set(cuts.filter(c=>c.vol&&!pool[c.id].silent&&!pool[c.id].art).map(c=>c.id))]
 if(!ids.length&&!bed&&!hasLift())return null
 if(ids.reduce((t,i)=>t+pool[i].duration,0)>360)throw Error('Use FFmpeg for over six minutes of source audio.')
 const off=new OfflineAudioContext(2,Math.ceil(duration*48000),48000),buffers=new Map()
 for(const i of ids)buffers.set(i,await off.decodeAudioData(await pool[i].file.arrayBuffer()))
 const add=(buffer,vol,rate,at,offset,d,loop)=>{
  const node=off.createBufferSource(),gain=off.createGain()
  node.buffer=buffer;node.loop=loop;node.playbackRate.value=rate;gain.gain.value=vol
  node.connect(gain).connect(off.destination);node.start(at,offset);node.stop(at+d)
  if(loop){
   let k=0,base=0
   for(let time=at;time<at+d;time+=.05){
    while(k<cuts.length-1&&time>=base+lengthOf(cuts[k]))base+=lengthOf(cuts[k++])
    gain.gain.setTargetAtTime(vol*reelEnvelope(cuts[k],time-base,time,duration),time,.055)
   }
  }
 }
 let t=0
 for(const c of cuts){if(c.vol&&buffers.has(c.id))add(buffers.get(c.id),c.vol,c.rate,t,c.a,lengthOf(c),false);t+=lengthOf(c)}
 if(bed)add(bed.decoded,mixLevel,1,0,bed.offset%bed.decoded.duration,duration,true)
 if(hasLift()){
  const track=await loadLift()
  let cursor=0
  for(const c of cuts){
   if(reelLevel(c))add(track,reelLevel(c),1,cursor,cursor%track.duration,lengthOf(c),true)
   cursor+=lengthOf(c)
  }
 }
 return off.startRendering()
}
async function stillAt(v,time){
 if(!v)return
 time=Math.min(time,Math.max(0,v.duration-.001))
 if(Math.abs(v.currentTime-time)<.0005&&v.readyState>=2&&!v.seeking)return
 await new Promise((resolve,reject)=>{
  const finish=err=>{clearTimeout(timer);v.removeEventListener('seeked',ready);if(err)reject(err);else resolve()}
  const ready=()=>finish(),timer=setTimeout(()=>finish(Error('Frame seek timed out')),8000)
  v.addEventListener('seeked',ready);v.currentTime=time
 })
}
async function preciseRender(){
 if(recording||importing)return
 const duration=total(),at=pos
 if(duration<.1||duration>120)return alert('Use a sequence between 0.1 and 120 seconds.')
 halt();modal.close();recording=true;$('app').inert=true;$('stop').hidden=false
 const token=run
 try{
  const audio=await mixOffline(duration)
  idx=0
  const blob=await exactEncode(view,duration,async t=>{
   if(run!==token)throw Error('Render cancelled')
   pos=t
   while(idx<cuts.length-1&&t>=start(idx+1)-1e-7)idx++
   const c=cuts[idx],offset=t-start(idx)
   await Promise.all([stillAt(pool[c.id].v,c.a+offset*c.rate),stillAt(pool[c.overlay]?.bv,c.offset+offset)])
   draw()
  },audio)
  if(run!==token)return
  popup('<h3>Frame export</h3><button id="safeFrame">Encrypt video</button><button id="exactSave" class="accent">Save WebM</button>')
  $('safeFrame').onclick=()=>mediaSafe([['Master','webm',()=>blob]])
  $('exactSave').onclick=()=>save(blob,'cutframe.webm')
  await checkRecording(blob,duration,$('exactSave'))
  return blob
 }catch(e){msg(e.message);if(run===token)alert('Frame export failed. '+e.message)}
 finally{recording=false;$('app').inert=false;$('stop').hidden=true;seek(at)}
}
