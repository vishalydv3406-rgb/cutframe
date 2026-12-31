// A self-contained backup can be stored in any folder the user controls.
function packProject(project,files){
 const parts=files.map(f=>({size:f.size,type:f.type,modified:f.lastModified}))
 const manifest=new TextEncoder().encode(JSON.stringify({project,parts}))
 if(manifest.length>16777216)throw Error('Timeline data exceeds 16 MiB.')
 return new Blob(['CUTFRAME1',String(manifest.length).padStart(8,'0'),manifest,...files],{type:'application/octet-stream'})
}
async function unpackProject(blob){
 const header=await blob.slice(0,17).text()
 if(!/^CUTFRAME1\d{8}$/.test(header))throw Error('Not a CutFrame archive.')
 const n=Number(header.slice(9))
 if(n>16777216||blob.size<17+n)throw Error('Invalid manifest.')
 const {project,parts}=JSON.parse(await blob.slice(17,17+n).text())
 if(!Array.isArray(parts)||!Array.isArray(project.media)||!Array.isArray(project.cuts)||!project.cuts.length||parts.length>100||parts.length!==(project.demo?0:project.media.length))throw Error('Invalid media inventory.')
 let offset=n+17
 const files=parts.map((part,i)=>{
  if(!Number.isSafeInteger(part.size)||part.size<1||offset+part.size>blob.size||typeof project.media[i].name!=='string')throw Error('Incomplete source.')
  const file=new File([blob.slice(offset,offset+part.size)],project.media[i].name,{type:part.type,lastModified:part.modified})
  offset+=part.size
  return file
 })
 if(offset!==blob.size)throw Error('Incorrect archive length.')
 return {project,files}
}
function splitTask(project,index){
 const {start,end}=discoverShorts(project.cuts)[index]
 const clips=range(project.cuts,start,end).map(c=>({...c,followUp:0}))
 const ids=project.demo?project.media.map((_,i)=>i):[...new Set(clips.flatMap(c=>[c.id,c.overlay]).filter(i=>i!=null))]
 const cuts=clips.map(c=>({...c,id:ids.indexOf(c.id),overlay:c.overlay==null?null:ids.indexOf(c.overlay)}))
 return {project:{...project,cuts,ratio:1,shorts:[],media:ids.map(i=>project.media[i]),name:(project.name||'Edit')+' Short '+(index+1)},ids}
}
async function writePackage(index){
 const {project,ids}=index==null?{project:snapshot(),ids:pool.map((_,i)=>i)}:splitTask(snapshot(),index)
 const blob=packProject(project,demo?[]:ids.map(i=>pool[i].file))
 const name=(project.name||'CutFrame').replace(/[^a-z0-9_-]/gi,'_')+'.cutframe'
 if(!window.showSaveFilePicker)return save(blob,name)
 const target=await showSaveFilePicker({suggestedName:name})
 const stream=await target.createWritable()
 await blob.stream().pipeTo(stream)
 return 'Saved '+(blob.size/1048576).toFixed(1)+' MiB'
}
function recoveryPanel(){
 popup('<h3>Portable backups</h3><p>Save this timeline, captions and every original video together. Choose a folder on your device or a folder you already sync with cloud storage. This file contains unencrypted originals, including unused footage. Session music, corner graphics, older versions and render jobs are excluded.</p><button class="accent" id="pack">Save full archive</button><button id="unpack">Open archive</button><input id="backupFile" type="file" hidden accept=".cutframe"><button id="persist">Request persistent browser storage</button><hr><h3>Split between devices</h3><p>Render the master here. Save individual vertical projects to open and export on other devices. Each includes full referenced videos and their captions, even outside the excerpt. Share only with trusted devices.</p><div id="pieces"></div><p role="status" id="backupState"></p>')
 const status=$('backupState')
 const run=async fn=>{try{status.textContent=await fn()||'Download requested.'}catch(e){status.textContent=e.name==='AbortError'?'Cancelled.':e.message||'Could not read project.'}}
 discoverShorts(cuts).forEach(({start,end},i)=>{
  const b=document.createElement('button')
  b.textContent='Short '+(i+1)+' · '+stamp(start)+'–'+stamp(end)
  b.onclick=()=>run(()=>writePackage(i))
  $('pieces').append(b)
 })
 $('pack').onclick=()=>run(writePackage)
 $('persist').onclick=()=>run(async()=>{
  if(!navigator.storage?.persist)return 'Your browser does not support storage persistence.'
  return await navigator.storage.persist()?'Persistence granted. Clearing site data will still delete drafts.':'Persistence not granted. Save an archive instead.'
 })
 $('unpack').onclick=()=>$('backupFile').click()
 $('backupFile').onchange=e=>run(async()=>{
  const file=e.target.files[0];if(!file)return 'No archive selected.'
  const result=await unpackProject(file)
  validateProject(result.project,result.project.media,result.project.demo)
  if(!confirm('Replace your current session with this archive? Save unsaved edits first.'))return 'Cancelled.'
  if(result.project.demo&&!demo)throw Error('Restart with the illustrated sample before loading a demo archive.')
  if(!result.project.demo&&!await ingest(result.files,true,result.project))throw Error('Could not open the archived videos.')
  restore(result.project)
  return 'Restored.'
 })
}
