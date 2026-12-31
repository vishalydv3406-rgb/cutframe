// Each slot has a fixed destination and its own isolated job capability.
const renderNodes=[cloudHost,'https://cutframe-worker-v3406.onrender.com']
let batchJobs=[null,null],batchBusy=false,stopBatch=false
try{
 const saved=JSON.parse(sessionStorage.getItem('cf-pair'))
 if(Array.isArray(saved)&&saved.length===2)batchJobs=saved
}catch{}
function rememberBatch(i,job){
 batchJobs[i]=job
 try{sessionStorage.setItem('cf-pair',JSON.stringify(batchJobs))}catch{}
}
function distribute(input,segments){
 const {data,files}=input,clips=[],shorts=[]
 if(segments.length!==3)throw Error('Use a longer timeline for three Shorts.')
 let at=0
 for(const {start,end} of segments){
  const items=range(data.cuts,start,end)
  const duration=span(items)
  if(!items.length||items.some(c=>c.b-c.a<.04))throw Error('Short boundary too close to a cut. Use single-worker cloud export.')
  clips.push(...items);shorts.push({start:at,end:at+duration});at+=duration
 }
 if(clips.length>180)throw Error('Too many Short clips. Use single-worker export.')
 const ids=[...new Set(clips.flatMap(c=>[c.id,c.overlay]).filter(x=>x!=null))]
 const mapped=clips.map(c=>({...c,id:ids.indexOf(c.id),overlay:c.overlay==null?null:ids.indexOf(c.overlay)}))
 return [{data:{...data,shorts:[]},files},{data:{ratio:data.ratio,cuts:mapped,shorts,media:ids.map(i=>data.media[i])},files:ids.map(i=>files[i])}]
}
async function nodeRequest(i,path='',method='GET',body,job=batchJobs[i]){
 const headers={'X-Cutframe':'1'}
 if(job)headers.Authorization='Bearer '+job.token
 if(typeof body==='string')headers['Content-Type']='application/json'
 const res=await fetch(renderNodes[i]+'/renders'+(job?'/'+encodeURIComponent(job.id):'')+path,{method,body,headers,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(120000)})
 if(!res.ok){
  if(res.status===404&&!path&&batchJobs[i]===job)rememberBatch(i,null)
  const error=(await res.json().catch(()=>({}))).detail
  throw Error(typeof error==='string'?error:'Worker request failed ('+res.status+').')
 }
 return path.startsWith('/file')?res.blob():res.json()
}
async function sendPart(i,input,log,test){
 const signature=await fingerprint(input)
 if(batchJobs[i]&&batchJobs[i].signature!==signature)throw Error('Timeline changed. Restore it to resume.')
 if(!batchJobs[i]){
  log('Connecting…')
  rememberBatch(i,{...await nodeRequest(i,'','POST',JSON.stringify(input.data)),signature,test})
 }
 const state=await nodeRequest(i)
 if(state.state!=='uploading')return
 for(const [n,file] of input.files.entries()){
  let offset=state.offsets[n]
  while(offset<file.size){
   if(stopBatch)throw Error('Paused.')
   log('Sending '+(n+1)+' / '+input.files.length+' · '+Math.floor(offset/file.size*100)+'%')
   offset=(await nodeRequest(i,'/'+n+'?offset='+offset,'PUT',file.slice(offset,offset+4194304))).offset
  }
 }
 if(stopBatch)throw Error('Paused.')
 await nodeRequest(i,'/submit','POST','{}')
 log('Queued')
}
function parallelPanel(){
 popup(`<h3>Parallel export</h3><p>Two independent free Render services in Singapore. The first receives the full edit. The second receives all complete originals used in the three highlights, including unused sections, captions and settings. Shared sources upload twice. This uses more bandwidth and free service hours.</p>
 <p>Each worker allows 256 MiB. Files expire after about 30 minutes and restarts can clear them sooner. Keep this tab open. Download both sets before deleting.</p>
 <section><b>01　Master</b><p role="status" id="part0"></p><div id="downloads0"></div></section>
 <section><b>02　Vertical Shorts</b><p role="status" id="part1"></p><div id="downloads1"></div></section>
 <div id="batchActions"></div><p role="status" id="batchNote"></p>`)
 const actions=$('batchActions'),note=$('batchNote'),active=()=>actions.isConnected&&modal.open
 const log=[0,1].map(i=>{const p=$('part'+i);return t=>p.textContent=t})
 const downloads=[0,1].map(i=>$('downloads'+i))
 let timer,checking=false
 function button(box,label,fn){
  const b=document.createElement('button');b.textContent=label;box.append(b)
  b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){note.textContent=e.message}finally{b.disabled=false}}
 }
 function controls(){
  actions.replaceChildren()
  if(batchBusy){button(actions,'Pause uploads',()=>{stopBatch=true});return}
  if(!batchJobs.some(Boolean)){
   button(actions,'Upload to both workers',()=>launch(false))
   button(actions,'Test both with synthetic video',()=>launch(true))
  }else{
   button(actions,'Refresh both',refresh)
   if(!batchJobs.some(j=>j?.test))button(actions,'Resume missing uploads',()=>launch(false))
   button(actions,'Cancel and delete both',async()=>{
    if(!confirm('Cancel and delete both temporary render jobs?'))return
    await runPair(async i=>{
     if(!batchJobs[i])return
     let result=await nodeRequest(i,'','DELETE')
     while(result.stopping){await new Promise(r=>setTimeout(r,1200));result=await nodeRequest(i,'','DELETE')}
     rememberBatch(i,null);downloads[i].replaceChildren();log[i]('Deleted')
    })
   })
  }
 }
 async function runPair(fn){
  if(batchBusy||checking)return
  clearTimeout(timer);batchBusy=true;stopBatch=false;controls();note.textContent=''
  try{
   const results=await Promise.allSettled([0,1].map(fn))
   results.forEach((r,i)=>{if(r.status==='rejected')note.textContent+=(i?' Shorts · ':' Master · ')+r.reason.message})
  }finally{batchBusy=false;if(active())refresh()}
 }
 async function launch(test){
  if(batchBusy||checking)return
  const input=test?await cloudSample():cloudInput()
  const parts=distribute(input,test?[{start:0,end:.25},{start:.35,end:.6},{start:.65,end:.9}]:discoverShorts(cuts))
  if(active())await runPair(i=>sendPart(i,parts[i],log[i],test))
 }
 async function refresh(){
  if(!active()||checking)return
  clearTimeout(timer)
  if(batchBusy){controls();timer=setTimeout(refresh,1500);return}
  checking=true;actions.replaceChildren()
  let again=false
  await Promise.all([0,1].map(async i=>{
   downloads[i].replaceChildren()
   if(!batchJobs[i])return log[i]('Ready')
   try{
    const state=await nodeRequest(i)
    log[i]((batchJobs[i]?.test?'Test · ':'')+state.state+' · '+state.done+'/'+state.total+' clips · '+(state.renderSeconds??0)+' s '+(state.error||''))
    if(['rendering','queued'].includes(state.state))again=true
    if(state.state==='complete')button(downloads[i],i?'Protect Shorts':'Protect master',()=>mediaSafe((i?[1,2,3]:[0]).map(n=>[n?'Short '+n:'Master','mp4',()=>nodeRequest(i,'/file?short='+n)])))
    if(state.state==='complete')for(const n of i?[1,2,3]:[0]){
     const name=n?'Short '+n:'Master'
     button(downloads[i],'Save '+name,async()=>save(await nodeRequest(i,'/file?short='+n),name+'.mp4'))
    }
   }catch(e){log[i](e.message)}
  }))
  checking=false
  if(active()){controls();if(again)timer=setTimeout(refresh,3000)}
 }
 refresh()
}
