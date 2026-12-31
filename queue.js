// Only available on the same origin when started with server.py.
const onWorkstation=['127.0.0.1:8765','localhost:8765'].includes(location.host)
async function api(path='',method='GET',body){
 const r=await fetch('/api/jobs'+path,{method,body,headers:{'X-Cutframe':'1',...(typeof body==='string'?{'Content-Type':'application/json'}:{})}})
 const data=await r.json()
 if(!r.ok)throw Error(typeof data.detail==='string'?data.detail:'Invalid job parameters')
 return data
}
let sending=false
async function sendJob(id,index=false,farm=false){
 if(sending)return
 if(!index&&(bed||logoArt||hasLift()))return alert('Use browser recording for master layers or remove them before FFmpeg export.')
 if(demo)return alert('Import a real video first.')
 const media=pool.map(a=>a.file),manifest=snapshot(),label=$('transfer')
 const signature=JSON.stringify(media.map(f=>[f.size,f.name,f.lastModified]))
 sending=true
 try{
  if(!id){
   manifest.media.forEach((a,i)=>a.size=media[i].size)
   if(!index&&delivery(cuts))manifest.shorts=discoverShorts(cuts)
   id=(await api(index?'?index=true':farm?'?farm=true':'','POST',JSON.stringify(manifest))).id
   localStorage.setItem('queue:'+id,signature)
  }
  if(localStorage.getItem('queue:'+id)!==signature)throw Error('Reopen the original source files in order before resuming.')
  const offsets=(await api('/'+id)).offsets
  for(let [i,file] of media.entries()){
   let n=offsets[i]
   while(n<file.size){
    const data=await api('/'+id+'/'+i+'?offset='+n,'PUT',file.slice(n,n+4194304))
    n=data.offset;label.textContent='Copying source '+(i+1)+' · '+Math.floor(100*n/file.size)+'%'
   }
  }
  await api('/'+id+'/submit','POST');label.textContent='Queued for processing'
 }catch(e){label.textContent=e.message}finally{sending=false}
}
function queuePanel(){
 if(!onWorkstation)return popup('<h3>Local FFmpeg queue</h3><p>Open the editor with the local server to use background MP4 rendering. GitHub Pages only runs browser exports.</p><a href="https://github.com/vishalydv3406-rgb/cutframe#local-render-queue" target="_blank" rel="noopener">Installation guide ↗</a>')
 popup('<h3>Local render queue</h3><p>720p MP4 · 30 fps. Files are copied to the local server and remain there until removed. Keep the server running.</p><button class="accent" onclick="sendJob()">Queue current edit</button><button onclick="sendJob(null,true)">Index sources</button><button hidden id="sshFarm">Send to private worker</button><p id="timings"></p><p id="transfer"></p><div id="jobs"></div>')
 const box=$('jobs')
 async function refresh(){
  if(!box.isConnected||!modal.open)return
  try{
   const items=await api();if(!box.isConnected)return
   const stats=await (await fetch('/api/metrics')).json()
   if(!box.isConnected)return
   $('sshFarm').hidden=!stats.privateWorkers
   $('sshFarm').onclick=()=>{if(confirm('Transfer the full media pool and captions to a configured SSH machine for rendering?'))sendJob(null,false,true)}
   $('timings').textContent=(stats.privateWorkers?stats.privateWorkers+' private · ':'')+stats.workers+' workers · '+stats.render.count+' completed renders'+(stats.render.count?' · p95 queue '+stats.render.queue_p95_ms+' ms · render '+stats.render.processing_p95_ms+' ms':'')
   box.replaceChildren()
   for(let job of items){
    const row=document.createElement('div'),path='/'+job.id
    row.className='metric'
    row.append(job.kind+' · '+new Date(job.created*1000).toLocaleTimeString()+' · '+job.state+' · '+job.done+'/'+job.total+' clips '+job.error)
    function action(label,fn){let b=document.createElement('button');b.textContent=label;b.onclick=async()=>{try{await fn()}catch(e){alert(e.message)}};row.append(b)}
    if(job.state==='complete'&&job.kind==='index')action('Use index',()=>loadIndex(job.id))
    if(job.state==='complete'&&job.kind==='render'){let a=document.createElement('a');a.href='/api/jobs'+path+'/video';a.textContent='MP4 ↓';row.append(a)
     for(let i=1;i<=job.excerpts;i++){let link=document.createElement('a');link.href=a.href+'?short='+i;link.textContent='Short '+i;row.append(link)}
    }
    if(job.state==='uploading'&&!sending)action('Resume',()=>sendJob(job.id))
    if(['failed','cancelled'].includes(job.state))action('Retry',()=>api(path+'/submit','POST'))
    if(['queued','rendering'].includes(job.state))action('Cancel',()=>api(path+'/cancel','POST'))
    else if(!sending)action('Remove',async()=>{if(confirm('Delete the local server copies and rendered file?')){await api(path,'DELETE');localStorage.removeItem('queue:'+job.id)}})
    box.append(row)
   }
  }catch{box.textContent='Cannot reach the local server.'}
  setTimeout(refresh,2000)
 }
 refresh()
}
