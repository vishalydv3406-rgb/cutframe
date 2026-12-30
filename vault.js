// Files are opt-in. Draft metadata remains compatible with v3 installs.
function vault(key,action,value){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('cutframe-media',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('originals')
  req.onerror=()=>reject(req.error)
  req.onsuccess=()=>{
   const db=req.result,tx=db.transaction('originals',action==='get'?'readonly':'readwrite'),s=tx.objectStore('originals')
   const op=action==='put'?s.put(value,key):s[action](key)
   tx.oncomplete=()=>{db.close();resolve(op.result)}
   tx.onabort=()=>{db.close();reject(tx.error)}
  }
 })
}
let remember=false,versions=[],lastSaved='',saving=Promise.resolve()
function saveVersion(){
 if(!projectId||recording)return
 const data=snapshot(),fingerprint=JSON.stringify([cuts,data.ratio,data.media.map(m=>m.cues)])
 if(lastSaved===fingerprint)return
 let history=versions.slice(-4)
 if(lastSaved&&localStorage.getItem(projectId)){
  const old=JSON.parse(localStorage[projectId]);delete old.history
  if(old.media.length===data.media.length)history.push(old)
  else history=[]
 }
 while(true){
  try{
   localStorage.setItem(projectId,JSON.stringify({...data,history,remember}))
   versions=history;lastSaved=fingerprint;break
  }catch(e){if(!history.length)throw e;history.shift()}
 }
}
async function keepFiles(){
 const id=projectId
 if(!remember||!id||demo)return
 const sources=pool.map(a=>a.file)
 $('session').textContent='Storing media…'
 saving=saving.then(()=>vault(id,'put',sources)).catch(()=>{
  if(projectId===id){
   remember=false;lastSaved='';autosave()
   alert('Browser storage unavailable. Timeline saved separately if space permits. Keep originals and export JSON.')
  }
 })
 await saving
 if(projectId===id&&remember&&lastSaved)$('session').textContent='✓ Media saved'
}
async function openDraft(p,key){
 if(importing||recording)return
 try{
  if(p.demo&&!demo){alert('Restart with the demo before loading a demo draft.');return}
  if(!p.demo&&p.remember){
   const files=await vault(key,'get')
   if(files?.length===p.media.length){
    if(!demo&&!confirm('Replace the current session with this draft? Save unsaved changes first.'))return
    modal.close()
    if(!await ingest(files,true))return
   }else if(demo)throw Error('Media missing')
  }
  restore(p,key);remember=!!p.remember;versions=p.history||[];lastSaved=JSON.stringify([cuts,p.ratio,p.media.map(m=>m.cues)])
 }catch{alert('Could not load this draft. Reimport the original sources in order or open a backup JSON.')}
}
function showVersions(){
 popup('<h3>Version history</h3><p class="note">The last five changes in a named draft are kept when space permits. Restoring creates a new revision.</p>')
 if(!versions.length)modal.append('No previous versions for this session.')
 for(let p of [...versions].reverse()){
  const b=document.createElement('button')
  b.textContent=new Date(p.updated).toLocaleTimeString()+' · '+p.cuts.length+' clips · '+p.cuts.reduce((n,c)=>n+lengthOf(c),0).toFixed(2)+' s'
  b.onclick=()=>{const keep=versions,prev=lastSaved,flag=remember;restore(clone(p),projectId);versions=keep;lastSaved=prev;remember=flag;autosave()}
  modal.append(b)
 }
}
function release(a){
 if(!a.v)return
 a.gain.disconnect()
 URL.revokeObjectURL(a.v.src)
 for(const v of [a.v,a.bv]){v.onseeked=null;v.pause();v.removeAttribute('src');v.load()}
}
async function readVideo(v){
 function wait(type,trigger){
  return new Promise((ok,no)=>{
   const finish=cb=>{clearTimeout(timer);v.removeEventListener(type,done);v.removeEventListener('error',fail);cb()}
   const done=()=>finish(ok),fail=()=>finish(()=>no(Error('Cannot decode video')))
   const timer=setTimeout(fail,20000)
   v.addEventListener(type,done);v.addEventListener('error',fail);trigger?.()
  })
 }
 if(v.readyState<2)await wait('loadeddata')
 if(!Number.isFinite(v.duration)){
  await wait('seeked',()=>v.currentTime=1e9)
  await wait('seeked',()=>v.currentTime=0)
 }
 if(!(Number.isFinite(v.duration)&&v.duration>0&&v.videoWidth))throw Error('No video')
}
