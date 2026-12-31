// This module does no networking until an explicit cloud action.
const cloudHost='https://cutframe-render-v3406.onrender.com'
let cloudTask=null,cloudBusy=false,cancelCloudTransfer=false
try{cloudTask=JSON.parse(sessionStorage.getItem('cf-render'))}catch{}
function keepTask(task){
 cloudTask=task
 try{if(task)sessionStorage.setItem('cf-render',JSON.stringify(task));else sessionStorage.removeItem('cf-render')}catch{}
}
async function remoteCall(path='',method='GET',body=null,download=false){
 const headers={'X-Cutframe':'1'}
 if(cloudTask)headers.Authorization='Bearer '+cloudTask.token
 if(typeof body==='string')headers['Content-Type']='application/json'
 const res=await fetch(cloudHost+'/renders'+(cloudTask?'/'+cloudTask.id:'')+path,{method,body,headers,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(120000)})
 if(!res.ok){
  const detail=await res.json().catch(()=>({}))
  if(res.status===404)keepTask(null)
  throw Error(typeof detail.detail==='string'?detail.detail:'Render request failed ('+res.status+').')
 }
 return download?res.blob():res.json()
}
function cloudInput(){
 if(demo)throw Error('Import real footage or run the synthetic test.')
 if(bed||logoArt||hasLift())throw Error('Use browser export for music and graphics, or remove them in Music + image first.')
 const used=[...new Set(cuts.flatMap(c=>c.overlay==null?[c.id]:[c.id,c.overlay]))]
 const files=used.map(id=>pool[id].file)
 if(used.length>8||files.reduce((n,f)=>n+f.size,0)>256*1024**2||cuts.length>180||total()>480.001)throw Error('This edit exceeds the free cloud limits. Use Local queue.')
 const data={ratio:ratio.selectedIndex,shorts:delivery(cuts)?discoverShorts(cuts):[],media:used.map((id,i)=>({name:'source',duration:pool[id].duration,size:files[i].size,cues:pool[id].cues})),cuts:cuts.map(c=>({...c,id:used.indexOf(c.id),overlay:c.overlay==null?null:used.indexOf(c.overlay)}))}
 if(data.media.reduce((n,m)=>n+m.cues.length,0)>1000)throw Error('More than 1,000 caption lines. Use local FFmpeg.')
 if(cuts.some(c=>c.b-c.a<.04))throw Error('Merge cuts shorter than 40 milliseconds before cloud rendering.')
 return {data,files}
}
async function cloudSample(){
 const frame=document.createElement('canvas');frame.width=320;frame.height=180
 const p=frame.getContext('2d'),stream=frame.captureStream(24),chunks=[]
 const mime=['video/webm','video/mp4'].find(m=>MediaRecorder.isTypeSupported(m))
 const rec=new MediaRecorder(stream,{mimeType:mime})
 const done=new Promise((ok,no)=>{rec.onstop=ok;rec.onerror=no})
 rec.ondataavailable=e=>chunks.push(e.data);rec.start()
 for(let i=0;i<24;i++){
  p.fillStyle='#171528';p.fillRect(0,0,320,180);p.fillStyle='#ccff84';p.fillRect(20+i*7,55,70,70)
  await new Promise(r=>setTimeout(r,43))
 }
 rec.stop();await done;stream.getTracks().forEach(t=>t.stop())
 const file=new File(chunks,'synthetic',{type:mime})
 return {files:[file],data:{ratio:0,media:[{name:'test',size:file.size,duration:1,cues:[]}],cuts:[{a:0,b:1,id:0,rate:1,vol:1,offset:0,text:'CutFrame test'}]}}
}
async function fingerprint(input){
 const bytes=new TextEncoder().encode(JSON.stringify([input.data,input.files.map(f=>[f.name,f.lastModified,f.size])]))
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).join('-')
}
async function uploadCloud(test,log){
 const input=test?await cloudSample():cloudInput()
 const signature=await fingerprint(input)
 if(cloudTask&&cloudTask.signature!==signature)throw Error('The source files or timeline changed. Restore the original edit or delete the pending job.')
 if(!cloudTask){
  log('Connecting to the Singapore queue…')
  keepTask({...await remoteCall('','POST',JSON.stringify(input.data)),signature,test,shorts:input.data.shorts?.length||0})
 }
 const state=await remoteCall()
 if(state.state!=='uploading')return
 for(const [i,file] of input.files.entries()){
  let at=state.offsets[i]
  while(at<file.size){
   if(cancelCloudTransfer)throw Error('Upload paused. Resume with the same files or delete this job.')
   log('Uploading source '+(i+1)+' of '+input.files.length+' · '+Math.floor(100*at/file.size)+'%')
   at=(await remoteCall('/'+i+'?offset='+at,'PUT',file.slice(at,at+4194304))).offset
  }
 }
 if(cancelCloudTransfer)throw Error('Upload paused. Resume to submit.')
 await remoteCall('/submit','POST','{}')
}
function cloudPanel(){
 popup('<h3>Cloud render · optional</h3><p>Render · Singapore · free shared queue</p><p>Uploading sends the complete source files used by this edit, including unused sections, source captions and edit settings. Keep this tab open for access. Uploads and queued jobs expire after about 30 minutes. Finished files expire 30 minutes after rendering. Restarts can remove jobs earlier. Delete your job when finished.</p><p class="note">720p · up to 8 minutes · 8 sources · 256 MiB total · 180 cuts · 1,000 captions. Renders stop after 40 minutes. A cold start may take a minute. Use local FFmpeg for private or longer footage.</p><button onclick="parallelPanel()">Parallel master + 3 Shorts</button><p id="cloudLog" role="status"></p><div id="cloudActions" class="tools"></div>')
 const box=$('cloudActions'),log=t=>$('cloudLog')&&($('cloudLog').textContent=t)
 const active=()=>box.isConnected&&modal.open
 function action(label,fn){
  const b=document.createElement('button');b.textContent=label;box.append(b)
  b.onclick=async()=>{
   if(cloudBusy)return
   cloudBusy=true;cancelCloudTransfer=false;box.replaceChildren();log('Working…')
   if(label==='Upload edit and render'||label==='Resume upload'){
    const pause=document.createElement('button');pause.textContent='Pause transfer'
    pause.onclick=()=>{cancelCloudTransfer=true;pause.disabled=true;log('Pausing after this chunk…')}
    box.append(pause)
   }
   try{await fn();if(active())log(cloudTask?'Checking job…':'Deleted.')}
   catch(e){if(active())log(e.message)}
   finally{cloudBusy=false;if(active())show()}
  }
 }
 let pending
 function show(state){
  clearTimeout(pending)
  if(!active())return
  box.replaceChildren()
  if(cloudBusy){log('A transfer is running. Reopen this panel after it finishes.');return}
  if(!cloudTask){
   action('Upload edit and render',()=>uploadCloud(false,log))
   action('Send synthetic test only',()=>uploadCloud(true,log))
   return
  }
  if(state==='complete'){
   action('Preview master',async()=>{
    const blob=await remoteCall('/file', 'GET', null, true)
    if(!active())return
    const video=document.createElement('video')
    video.controls=true;video.style.width='100%';video.src=URL.createObjectURL(blob)
    const old=modal.querySelector('video')
    if(old){old.pause();URL.revokeObjectURL(old.src);old.remove()}
    modal.append(video)
    modal.addEventListener('close',()=>{video.pause();URL.revokeObjectURL(video.src);video.remove()},{once:true})
   })
   const protect=document.createElement('button')
   protect.textContent='Keep encrypted copies'
   protect.onclick=()=>mediaSafe(Array.from({length:1+cloudTask.shorts},(_,n)=>[n?'Short '+n:'Master','mp4',()=>remoteCall('/file?short='+n,'GET',null,true)]))
   box.append(protect)
   for(let i=0;i<=cloudTask.shorts;i++)action(i?'Save Short '+i:'Save MP4',async()=>save(await remoteCall('/file?short='+i,'GET',null,true),'cutframe-'+i+'.mp4'))
  }
  if(state==='uploading'&&!cloudTask.test)action('Resume upload',()=>uploadCloud(false,log))
  const update=document.createElement('button');update.textContent='Check status';update.onclick=refresh;box.append(update)
  action('Cancel and delete',async()=>{
   let r=await remoteCall('','DELETE')
   while(r.stopping){await new Promise(ok=>setTimeout(ok,1000));r=await remoteCall('','DELETE')}
   const v=modal.querySelector('video')
   if(v){v.pause();URL.revokeObjectURL(v.src);v.remove()}
   keepTask(null)
  })
  if(!state||['queued','rendering'].includes(state))pending=setTimeout(refresh,2300)
 }
 async function refresh(){
  if(!active()||!cloudTask||cloudBusy)return
  const id=cloudTask.id
  try{
   const data=await remoteCall()
   if(!active()||id!==cloudTask?.id||cloudBusy)return
   const times=[data.queueSeconds!=null?'Wait '+data.queueSeconds+' s':'',data.renderSeconds!=null?'Processing '+data.renderSeconds+' s':'',data.expires?'Expires around '+new Date(data.expires*1000).toLocaleTimeString():''].filter(Boolean)
   log((cloudTask.test?'Synthetic test · ':'')+data.state+' · '+data.done+'/'+data.total+' clips '+data.error+' · '+times.join(' · '))
   show(data.state)
  }catch(e){if(active()){log(e.message);show('error')}}
 }
 if(cloudTask&&!cloudBusy)refresh();else show()
}
