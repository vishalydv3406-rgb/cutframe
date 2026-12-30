// Opt-in smoke test in a new tab. Only synthetic media and a unique temporary draft are used.
async function diagnostic(){
 if(!demo||projectId)return
 const output=document.createElement('pre')
 document.body.prepend(output);output.style='white-space:pre-wrap;padding:20px;font:14px monospace'
 const log=text=>output.textContent+=text+'\n'
 const pass=(value,name)=>{if(!value)throw Error(name);log('PASS '+name)}
 let key='cutframe:v3:'+crypto.randomUUID()
 try{
  log('Browser diagnostics · '+navigator.userAgent)
  const batch=Array.from({length:600},(_,i)=>clip(i%pool.length))
  let frames=0,handle,largest=0,last=performance.now()
  function frame(t){frames++;largest=Math.max(largest,t-last);last=t;handle=requestAnimationFrame(frame)}
  handle=requestAnimationFrame(frame)
  const muted=await buildEdit(batch,parseEdit('Mute'))
  cancelAnimationFrame(handle)
  pass(muted.list.every(c=>!c.vol)&&batch.every(c=>c.vol===1),'600 clip gain changes · '+frames+' animation frames during planning · max observed frame gap '+largest.toFixed(1)+' ms')
  if(!frames)log('No frame callbacks observed. Repeat with this tab visible.')
  const ready=diagnosticStart
  log('Navigation to test start '+Math.round(ready)+' ms')
  let mime=['video/mp4','video/webm'].find(m=>MediaRecorder.isTypeSupported(m))
  let stream=view.captureStream(30),rec=new MediaRecorder(stream,{mimeType:mime}),chunks=[]
  rec.ondataavailable=e=>chunks.push(e.data)
  let done=new Promise(ok=>rec.onstop=ok)
  const exact=location.hash==='#frames'
  if(exact){
   stream.getTracks().forEach(t=>t.stop())
   const source=ctx.createBuffer(2,96000,48000)
   for(const ch of [0,1]){
    let samples=source.getChannelData(ch)
    for(let n=0;n<samples.length;n++)samples[n]=Math.sin(n*2*Math.PI*330/48000)*.025
   }
   chunks.push(await exactEncode(view,2,async t=>{pos=t;draw()},source))
   mime='video/webm'
  }else{
  rec.start()
  for(let i=0;i<45;i++){pos=i/30;draw();await new Promise(ok=>setTimeout(ok,34))}
  rec.stop();await done;stream.getTracks().forEach(t=>t.stop())
  }
  const video=new File(chunks,'sample.'+mime.slice(6),{type:mime})
  pass(video.size>500,'Recorded real sample '+video.size+' bytes')
  pass(await ingest([video])&&cuts.length===1,'Video import')
  let duration=total(),begin=performance.now()
  seek(duration/2);split();move(-1);edit(()=>cuts[0].text='Playback test');applyLook('Mono')
  pass(cuts.length===2&&Math.abs(total()-duration)<.01,'Split, reorder, caption, grade · '+(performance.now()-begin).toFixed(1)+' ms combined')
  remember=true;projectId=key;projectName='Temporary smoke test';autosave();await keepFiles()
  const draft=JSON.parse(localStorage.getItem(key))
  pass((await vault(key,'get'))[0].size===video.size,'IndexedDB media storage')
  let files=await vault(key,'get');pass(await ingest(files,true),'Reload stored file')
  restore(draft,key)
  pass(cuts[0].text==='Playback test'&&cuts[0].fx.saturation===0,'Restore timeline')
  await plan('Make the hook faster')
  $('commitEdit').click();pass(total()<duration,'Review and apply instruction')
  historyStep(past,future);pass(Math.abs(total()-duration)<.01,'Undo')
  exportsMenu();$('format').value=mime.slice(6)==='mp4'?'MP4':'WebM'
  const result=exact?await preciseRender():await record()
  pass(result?.size>0,'Encoded '+mime+' · '+result?.size+' bytes')
  const probe=document.createElement('video');probe.muted=true;probe.src=URL.createObjectURL(result)
  await readVideo(probe)
  pass(probe.videoWidth===1280,'Reopen export · '+probe.videoWidth+'×'+probe.videoHeight+' · '+probe.duration.toFixed(2)+' s vs '+duration.toFixed(2)+' s')
  const drift=Math.abs(probe.duration-duration)
  await probe.play();await new Promise(ok=>setTimeout(ok,250));pass(probe.currentTime>0,'Playback advances')
  probe.pause();URL.revokeObjectURL(probe.src)
  pass(drift<=Math.max(.15,duration*.005)&&probe.duration>=duration*.9,'Absolute timing error '+drift.toFixed(3)+' s')
  log('DONE · Open the main editor to start a project.')
 }catch(e){log('FAILED '+e.message+' '+e.stack)}
 finally{projectId='';remember=false;localStorage.removeItem(key);await vault(key,'delete').catch(()=>{});if(modal.open)modal.close()}
}
const diagnosticStart=performance.now()
if(['#check','#frames'].includes(location.hash)){
 const launch=document.createElement('button')
 launch.className='accent';launch.textContent='Start browser test';launch.onclick=async()=>{
  launch.remove();ctx=new AudioContext();await wakeAudio();await diagnostic()
 };document.body.prepend(launch)
}
