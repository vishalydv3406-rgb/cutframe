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
 popup('<h3>Portable backups</h3><p>Save this timeline, captions and every original video together. Choose a folder on your device or a folder you already sync with cloud storage. This file contains unencrypted originals, including unused footage. Session music, corner graphics, older versions and render jobs are excluded.</p><button class="accent" onclick="mediaSafe()">Encrypted media</button><button class="accent" onclick="onlinePanel()">Cloud backup</button><button onclick="lockedPanel()">Encrypted timeline only</button><button class="accent" id="pack">Save full archive</button><button id="unpack">Open archive</button><input id="backupFile" type="file" hidden accept=".cutframe"><button id="persist">Request persistent browser storage</button><hr><h3>Split between devices</h3><p>Render the master here. Save individual vertical projects to open and export on other devices. Each includes full referenced videos and their captions, even outside the excerpt. Share only with trusted devices.</p><div id="pieces"></div><p role="status" id="backupState"></p>')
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

// Passwords and derived keys are never persisted by the editor.
async function timelineKey(password,salt){
 if(password.length<12)throw Error('Use a passphrase with at least 12 characters.')
 const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
async function lockTimeline(data,password){
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12))
 const plain=new TextEncoder().encode(JSON.stringify(data))
 if(plain.length>16777216)throw Error('Timeline data exceeds 16 MiB.')
 const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},await timelineKey(password,salt),plain)
 return new Blob(['CFLOCK01',salt,iv,encrypted],{type:'application/octet-stream'})
}
async function unlockTimeline(file,password){
 if(file.size>16777216+52||file.size<54||await file.slice(0,8).text()!=='CFLOCK01')throw Error('Invalid encrypted timeline.')
 const bytes=new Uint8Array(await file.arrayBuffer())
 const key=await timelineKey(password,bytes.slice(8,24))
 const result=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(24,36)},key,bytes.slice(36))
 return JSON.parse(new TextDecoder().decode(result))
}
function lockedPanel(){
 popup('<h3>Encrypted timeline</h3><p>Back up edit decisions, filenames and captions to your device or a synced folder. Keep original videos separately. Load the same videos in order before restoring. Lost passphrases cannot be recovered.</p><input id="phrase" type="password" autocomplete="new-password" aria-label="Backup passphrase" placeholder="Passphrase · 12+ characters"><input type="file" id="lockedFile" accept=".cflock" hidden><p><button id="lock">Encrypt and save</button><button id="unlock">Open encrypted timeline</button></p><p id="lockStatus" role="status"></p>')
 const status=$('lockStatus'),field=$('phrase')
 modal.addEventListener('close',()=>field.value='',{once:true})
 $('lock').onclick=async()=>{
  try{
   if(!confirm('Keep a copy of your passphrase. Without it this backup cannot be opened. Continue?'))return
   const data=snapshot(),password=field.value
   if(password.length<12)throw Error('Use 12 or more characters.')
   const name='timeline-'+Date.now()+'.cflock'
   const target=window.showSaveFilePicker?await showSaveFilePicker({suggestedName:name}):null
   const blob=await lockTimeline(data,password)
   if(target)await blob.stream().pipeTo(await target.createWritable())
   else save(blob,name)
   field.value='';status.textContent=target?'Timeline saved.':'Download requested.'
  }catch(e){status.textContent=e.message}
 }
 $('unlock').onclick=()=>$('lockedFile').click()
 $('lockedFile').onchange=async e=>{
  const file=e.target.files[0];e.target.value=''
  if(!file)return
  try{
   const data=await unlockTimeline(file,field.value)
   if(!status.isConnected||!modal.open)return
   try{validateProject(data,pool,demo)}catch{throw Error('Open the matching sources in order first.')}
   if(confirm('Replace current edits and session layers with the saved timeline?'))restore(data)
  }catch(e){status.textContent=e.name==='OperationError'?'Incorrect passphrase or damaged file.':e.message}
 }
}
