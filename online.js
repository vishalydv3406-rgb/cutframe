// Keep credentials out of URLs, analytics, browser storage and project snapshots.
function recoveryCode(){
 return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll('+','-').replaceAll('/','_').slice(0,43)
}
async function vaultRequest(method,code,body){
 if(!/^[a-zA-Z0-9_-]{43}$/.test(code))throw Error('Enter the complete recovery code.')
 if(body?.size>262144)throw Error('Over 256 KiB. Use a local encrypted backup.')
 const res=await fetch(cloudHost+'/backups',{method,body,headers:{'X-Cutframe':'1',Authorization:'Bearer '+code,'Content-Type':'application/octet-stream'},referrerPolicy:'no-referrer',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(90000)})
 if(!res.ok){
  const detail=(await res.json().catch(()=>({}))).detail
  throw Error(typeof detail==='string'?detail:'Storage request failed ('+res.status+').')
 }
 return method==='GET'?res.blob():res.json()
}
async function vaultCheck(){
 const code=recoveryCode(),key=recoveryCode(),data={test:'CutFrame · 01'}
 const body=await lockTimeline(data,key)
 await vaultRequest('POST',code,body)
 try{
  const result=await unlockTimeline(await vaultRequest('GET',code),key)
  if(result.test!==data.test)throw Error('Backup mismatch.')
 }finally{await vaultRequest('DELETE',code)}
 return 'Verified encryption, cloud save, retrieval, decryption and removal.'
}
function onlinePanel(){
 popup(`<h3>Cloud backup · optional</h3>
 <p>Save one encrypted timeline to Neon via Render in Singapore. Up to 256 KiB including captions and filenames. No footage, music or graphics. Backups have no scheduled expiry. Keep an independent copy.</p>
 <p>Keep both your passphrase and recovery code. Anyone with the code can download the encrypted file or delete it. We cannot recover either value.</p>
 <label>Passphrase · 12+ characters<input id="passVault" type="password" autocomplete="new-password" class="wide"></label>
 <label>Recovery code<input id="codeVault" autocomplete="off" spellcheck="false" class="wide" placeholder="Generated when saving"></label>
 <button id="createVault" class="accent">Save new backup</button><button id="copyVault">Copy code</button>
 <button id="readVault">Restore</button><button id="fetchVault">Download encrypted file</button>
 <button id="deleteVault">Delete backup</button><button id="testVault">Test with synthetic data</button>
 <p role="status" id="vaultMessage"></p>`)
 const pass=$('passVault'),code=$('codeVault'),status=$('vaultMessage')
 const controls=Array.from(modal.querySelectorAll('button,input'))
 modal.addEventListener('close',()=>{pass.value='';code.value=''},{once:true})
 function bind(id,fn){
  $(id).onclick=async()=>{
   controls.forEach(b=>b.disabled=true)
   status.textContent='Connecting…'
   try{status.textContent=await fn(code.value.trim(),pass.value)}
   catch(e){status.textContent=e.name==='OperationError'?'Wrong passphrase or damaged file.':e.message}
   finally{controls.forEach(b=>b.disabled=false)}
  }
 }
 bind('createVault',async(old,key)=>{
  if(old)throw Error('Keep the previous code somewhere safe, then clear its field to create a different backup.')
  const body=await lockTimeline(snapshot(),key)
  code.value=recoveryCode()
  await vaultRequest('POST',code.value,body)
  pass.value=''
  return 'Saved. Copy your recovery code before closing.'
 })
 bind('copyVault',async id=>{if(!id)throw Error('Save a backup first.');await navigator.clipboard.writeText(id);return 'Code copied. Store it privately.'})
 bind('readVault',async(id,key)=>{
  const data=await unlockTimeline(await vaultRequest('GET',id),key)
  if(!modal.open||!status.isConnected)return ''
  try{validateProject(data,pool,demo)}catch{throw Error('Open the same sources in order first, or restart with the matching demo.')}
  if(confirm('Replace current edits and session layers with the cloud timeline?'))restore(data)
  return 'Ready.'
 })
 bind('fetchVault',async id=>{save(await vaultRequest('GET',id),'cutframe.cflock');return 'Download requested.'})
 bind('deleteVault',async id=>{
  if(!confirm('Permanently remove this encrypted backup from cloud storage?'))return 'Cancelled.'
  await vaultRequest('DELETE',id);code.value='';pass.value='';return 'Deleted.'
 })
 bind('testVault',vaultCheck)
}
