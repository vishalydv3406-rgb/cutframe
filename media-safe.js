// Single-use key per file. Authenticate type, total size and position on every chunk.
const mediaChunk=4*1024*1024,mediaTypes=['cutframe','mp4','webm']
async function mediaHeader(file){
 const h=new Uint8Array(await file.slice(0,33).arrayBuffer())
 if(h.length!==33||new TextDecoder().decode(h.slice(0,8))!=='CFMEDIA1'||!mediaTypes[h[8]])throw Error('Choose an encrypted .cfmedia file.')
 const size=new DataView(h.buffer).getFloat64(9)
 if(!Number.isSafeInteger(size)||size<1||Math.ceil(size/mediaChunk)>4294967295||file.size!==33+size+16*Math.ceil(size/mediaChunk))throw Error('Incomplete file or incorrect size.')
 return {h,size,type:mediaTypes[h[8]]}
}
async function streamMedia(file,password,type,write,progress=()=>{}){
 const decrypt=!type
 let h,size
 if(decrypt)({h,size}=await mediaHeader(file))
 else{
  size=file.size
  if(!size||!mediaTypes.includes(type)||Math.ceil(size/mediaChunk)>4294967295)throw Error('Unsupported file.')
  h=new Uint8Array(33);h.set(new TextEncoder().encode('CFMEDIA1'))
  h[8]=mediaTypes.indexOf(type)
  new DataView(h.buffer).setFloat64(9,size)
  crypto.getRandomValues(h.subarray(17))
 }
 const key=await timelineKey(password,h.slice(17))
 if(!decrypt)await write(h)
 for(let i=0,at=0;at<size;at+=mediaChunk,i++){
  const iv=new Uint8Array(12)
  new DataView(iv.buffer).setUint32(8,i)
  const offset=at+(decrypt?33+16*i:0)
  const data=await file.slice(offset,offset+Math.min(mediaChunk,size-at)+(decrypt?16:0)).arrayBuffer()
  const value=await crypto.subtle[decrypt?'decrypt':'encrypt']({name:'AES-GCM',iv,additionalData:h},key,data)
  await write(new Uint8Array(value))
  progress(Math.min(size,at+mediaChunk)/size)
 }
}
async function writeSafe(handle,file,password,type,status){
 if(!handle&&file.size>256*1024**2)throw Error('For larger files use a desktop browser with file picker support.')
 const parts=[],out=handle?await handle.createWritable():null
 try{
  await streamMedia(file,password,type,data=>out?out.write(data):parts.push(data),x=>status.textContent=Math.round(x*100)+'% complete')
  if(out)await out.close()
  else save(new Blob(parts),'CutFrame-'+Date.now()+'.'+(type?'cfmedia':(await mediaHeader(file)).type))
 }catch(e){if(out)await out.abort().catch(()=>{});throw e}
}
function mediaSafe(outputs=[]){
 popup(`<h3>Encrypted media</h3><p>Choose a local folder or one you already sync. Your storage provider controls quotas and syncing. The project archive includes every original video, even unused material, plus timeline and captions. Session music, corner graphics and previous versions are excluded.</p>
 <p>Save finished videos separately before the render queue expires. Keep your passphrase privately. It cannot be recovered.</p>
 <label>Passphrase<input type="password" id="mediaPassword" autocomplete="new-password" class="wide" placeholder="At least 12 characters"></label>
 <div id="safeOptions"></div><hr>
 <label>Existing MP4 or WebM to protect<input type="file" accept=".mp4,.webm" id="mediaOriginal"></label>
 <button id="safeVideo">Encrypt video</button><hr>
 <label>Encrypted file to open<input type="file" id="lockedMedia" accept=".cfmedia"></label>
 <button id="safeOpen">Decrypt to file</button>
 <p>Decryption writes a readable copy. Choose a private location. Open restored .cutframe files through Portable backups → Open archive.</p>
 <button id="safeTest">Test with sample data</button><p role="status" id="safeStatus"></p>`)
 const pwd=$('mediaPassword'),status=$('safeStatus'),options=$('safeOptions')
 modal.addEventListener('close',()=>pwd.value='',{once:true})
 function bind(button,fn){
  button.onclick=async()=>{
   const controls=Array.from(modal.querySelectorAll('button,input'))
   controls.forEach(b=>b.disabled=true)
   try{status.textContent='Preparing…';status.textContent=await fn()}
   catch(e){status.textContent=e.name==='OperationError'?'Incorrect passphrase or damaged file.':e.name==='AbortError'?'Cancelled.':e.message}
   finally{controls.forEach(b=>b.disabled=false)}
  }
 }
 async function processFile(type,get,name){
  const password=pwd.value
  if(password.length<12)throw Error('Enter at least 12 characters.')
  const ext=type?'cfmedia':(await mediaHeader(await get())).type
  const handle=window.showSaveFilePicker?await showSaveFilePicker({suggestedName:name+'-'+Date.now()+'.'+ext}):null
  const file=await get()
  await writeSafe(handle,file,password,type,status)
  return handle?'File saved. Verify your folder has synced before removing any originals.':'Download requested.'
 }
 for(const [name,type,get] of [['Project','cutframe',()=>packProject(snapshot(),demo?[]:pool.map(a=>a.file))],...outputs]){
  const b=document.createElement('button');b.textContent='Encrypt '+name;b.className='accent';options.append(b)
  bind(b,()=>processFile(type,get,name))
 }
 bind($('safeVideo'),()=>{
  const f=$('mediaOriginal').files[0],ext=f?.name.split('.').pop().toLowerCase()
  if(!['mp4','webm'].includes(ext))throw Error('Choose an MP4 or WebM video.')
  return processFile(ext,()=>f,'Video')
 })
 bind($('safeOpen'),()=>{
  const f=$('lockedMedia').files[0]
  if(!f)throw Error('Select a .cfmedia file first.')
  return processFile(null,()=>f,'Restored')
 })
 bind($('safeTest'),async()=>{
  const key=crypto.randomUUID(),input=new Blob([new Uint8Array(mediaChunk),'ok']),parts=[],plain=[]
  await streamMedia(input,key,'webm',v=>parts.push(v))
  await streamMedia(new Blob(parts),key,null,v=>plain.push(v))
  const output=new Blob(plain)
  if(output.size!==input.size||await output.slice(-2).text()!=='ok')throw Error('Mismatch')
  return 'Passed · encrypted and restored a two-chunk sample on this device.'
 })
}
