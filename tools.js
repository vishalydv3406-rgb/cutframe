function timelineCues(){
 let rows=[],at=0
 for(let [index,c] of cuts.entries()){
  let source=pool[c.id],items=c.text?[c]:source.cues
  for(let q of items){
   let left=Math.max(c.a,q.a),right=Math.min(c.b,q.b)
   if(right>left)rows.push({index,a:at+(left-c.a)/c.rate,b:at+(right-c.a)/c.rate,text:q.text})
  }
  at+=lengthOf(c)
 }
 return rows.sort((a,b)=>a.a-b.a)
}
function srtTime(t){
 let ms=Math.round(t*1000),pad=x=>String(x).padStart(2,'0')
 return pad(Math.floor(ms/3600000))+':'+pad(Math.floor(ms/60000)%60)+':'+pad(Math.floor(ms/1000)%60)+','+String(ms%1000).padStart(3,'0')
}
function captionsFile(){
 let rows=timelineCues()
 if(!rows.length)return alert('Add a caption or transcribe your source first.')
 save(new Blob([rows.map((q,i)=>[i+1,srtTime(q.a)+' --> '+srtTime(q.b),q.text,''].join('\n')).join('\n')],{type:'text/plain'}),'cutframe.srt')
}
function excludeInterval(a,b){
 let list=range(cuts,0,a).concat(range(cuts,b,total()))
 if(!list.length)return alert('Keep at least one clip.')
 modal.close();edit(()=>cuts=list,0);seek(Math.min(total(),a));msg('Removed '+(b-a).toFixed(2)+' seconds. Undo restores it.')
}
function transcript(){
 popup('<h3>Timeline transcript</h3><input class="wide" id="findText" placeholder="Find a phrase…" aria-label="Search transcript"><p id="matches"></p><div id="lines"></div><button onclick="captionsFile()">SRT</button><button onclick="textFile(\'vtt\')">VTT</button><button onclick="textFile(\'txt\')">TXT</button><button onclick="textFile(\'json\')">JSON</button><button onclick="modal.close();srt.click()">Load SRT</button>')
 let rows=timelineCues()
 function show(){
  let found=rows.filter(q=>q.text.toLowerCase().includes($('findText').value.toLowerCase()))
  $('matches').textContent=rows.length?found.length+' matches · click a line to jump to it. Cut removes its video and audio.':'Add captions, load SRT, or use AI transcription.'
  $('lines').replaceChildren()
  for(let q of found.slice(0,300)){
   let row=document.createElement('div');row.className='row'
   let b=document.createElement('button');b.className='grow';b.textContent=stamp(q.a)+'　'+q.text;b.onclick=()=>{modal.close();seek(q.a)}
   let x=document.createElement('button');x.textContent='Cut';x.onclick=()=>excludeInterval(q.a,q.b)
   row.append(b,x);$('lines').append(row)
  }
 }
 $('findText').oninput=show;show();$('findText').focus()
}
function report(){
 let rows=timelineCues(),end=0,covered=0,words=0
 for(let q of rows){covered+=Math.max(0,q.b-Math.max(end,q.a));end=Math.max(end,q.b);words+=q.text.trim().split(/\s+/).length}
 let broll=cuts.reduce((n,c)=>n+Math.min(lengthOf(c),Math.max(0,(pool[c.overlay]?.duration||0)-c.offset)),0)
 popup('<h3>Edit report</h3><div id="metrics"></div><p class="note">Coverage counts timed captions including manually added text. Check every cut for clipped words before publishing.</p><button onclick="transcript()">Review transcript</button>')
 for(let [name,val] of [['Timeline',total().toFixed(2)+' s'],['Average clip',(total()/cuts.length).toFixed(2)+' s'],['Clips below 0.5 s',cuts.filter(c=>lengthOf(c)<.5).length],['B-roll coverage',Math.round(100*broll/total())+'%'],['Muted clips',cuts.filter(c=>!c.vol).length],['Caption coverage',Math.round(covered*100/total())+'%'],['Caption words',words],['Segments left uncaptioned',cuts.filter(c=>!c.text&&!pool[c.id].cues.some(q=>q.b>c.a&&q.a<c.b)).length]]){
  let div=document.createElement('div');div.className='row metric';let b=document.createElement('b');b.textContent=val;div.append(name,b);$('metrics').append(div)
 }
}
function analyze(samples){
 const peaks=[],quiet=[];let first=null,max=0
 for(let i=0;i<samples.length;i+=800){
  let peak=0,energy=0,n=Math.min(samples.length-i,800)
  for(let j=0;j<n;j++){let s=samples[i+j];peak=Math.max(peak,Math.abs(s));energy+=s*s}
  max=Math.max(max,peak);peaks.push(peak)
  if(Math.sqrt(energy/n)<.012){if(first===null)first=i/16000}
  else if(first!==null){if(i/16000-first>=.6)quiet.push([first+.1,i/16000-.1]);first=null}
 }
 if(first!==null&&samples.length/16000-first>=.6)quiet.push([first+.1,samples.length/16000])
 return {peaks,quiet,max}
}
function cutSilence(list,minimum=0){
 return list.flatMap(c=>{
  let at=c.a,out=[]
  for(let [a,b] of pool[c.id].analysis?.quiet||[]){
   if(b-a+.2<minimum||b<=at||a>=c.b)continue
   if(a-at>.05)out.push(slice(c,(at-c.a)/c.rate,(a-at)/c.rate))
   at=Math.max(at,b)
  }
  if(c.b-at>.05)out.push(slice(c,(at-c.a)/c.rate,(c.b-at)/c.rate))
  return out
 })
}
function waveform(d,c){
 let data=pool[c.id].analysis
 if(!data?.peaks||!c.vol)return
 let key=c.a+'-'+c.b
 data.images??=new Map()
 if(data.images.has(key)){d.style.backgroundImage=data.images.get(key);d.style.backgroundSize='100% 100%';return}
 let canvas=document.createElement('canvas');canvas.width=500;canvas.height=40
 let p=canvas.getContext('2d');p.fillStyle='#61d7b49c'
 for(let i=0;i<500;i++){
  let a=Math.floor((c.a+(c.b-c.a)*i/500)*20),b=Math.ceil((c.a+(c.b-c.a)*(i+1)/500)*20)
  let h=36*Math.max(0,...data.peaks.slice(a,b))/(data.max||1)
  p.fillRect(i,20-h/2,1,h)
 }
 d.style.backgroundImage='url('+canvas.toDataURL()+')';d.style.backgroundSize='100% 100%'
 if(data.images.size>=512)data.images.clear();data.images.set(key,d.style.backgroundImage)
}
function audioLab(){
 if(demo){popup('<h3>Audio lab</h3><p>The animated sample is silent. <a href="speaker-check.html" target="_blank" rel="noopener">Test two voice grouping methods ↗</a> Import a video with sound to build waveforms, find quiet gaps or run Whisper on your device.</p><button class="accent" onclick="modal.close();files.click()">Import video</button>');return}
 let a=pool[cuts[idx].id]
 popup('<h3>Audio lab</h3><b id="audioName"></b><p class="note">Analyze the selected source locally. Browser decoding supports up to 20 minutes and 350 MB per file here. For longer sources use the offline tool and load SRT.</p><button id="scan">Analyze waveform</button><hr><h3>Whisper captions</h3><select id="model"><option value="tiny">Tiny · faster</option><option value="base">Base · larger</option></select><select id="lang"><option value="">Auto language</option><option>english</option><option>hindi</option><option>tamil</option><option>telugu</option><option>french</option><option>spanish</option></select><p class="note">Transcribe downloads the model and runtime from Hugging Face and jsDelivr. Inference runs in this browser. Successful results replace this source’s SRT cues.</p><button class="accent" id="asr">Transcribe</button><hr><h3>Voice groups · experimental</h3><p class="note">Use timed SRT or Whisper lines. Similar sounding lines are grouped on device. Overlap, noise and changes of microphone can confuse the grouping. Review before applying.</p><label><input type="checkbox" id="useEcapa"> Use ECAPA · 42 MB download from Hugging Face, runtime from jsDelivr</label><p><label>Choose the known speaker count when possible. Automatic grouping can split one voice into several groups.<br>ECAPA speakers <select id="voiceCount"><option value="0">Estimate</option><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option><option>6</option></select></label></p><button id="voiceScan">Group voices</button><button id="voiceUndo">Restore previous labels</button><div id="voiceReview"></div><p id="job" aria-live="polite"></p>')
 $('audioName').textContent=a.name
 let worker,cancelled=false,job=$('job')
 const canRestore=()=>a.voiceBackup&&a.voiceBackup.applied===a.cues
 $('voiceUndo').disabled=!canRestore()
 $('voiceUndo').onclick=()=>{
  if(!canRestore())return
  a.cues=a.voiceBackup.previous;delete a.voiceBackup
  render();draw();autosave();modal.close();msg('Restored the previous transcript.')
 }
 modal.onclose=()=>{cancelled=true;worker?.terminate();modal.onclose=null}
 async function processAudio(speech){
  if(a.duration>1200||a.file.size>350e6){job.textContent='Source exceeds browser limit. Use the offline tool.';return}
  if(speech==='voices'&&!a.cues.length){job.textContent='Load SRT or transcribe this source first.';return}
  if(speech==='voices'&&a.cues.some(q=>/^[^:：]{1,32}[:：]\s+/.test(q.text))){job.textContent='Existing speaker prefixes are protected. Load an unlabelled transcript to group it.';return}
  $('voiceCount').onchange=null;$('voiceReview').replaceChildren()
  $('voiceScan').disabled=$('voiceUndo').disabled=$('scan').disabled=$('asr').disabled=true;job.textContent='Decoding audio…'
  try{
   const offline=new OfflineAudioContext(1,1,16000)
   let buffer=await offline.decodeAudioData(await a.file.arrayBuffer())
   if(cancelled)return
   let mono=new Float32Array(buffer.length)
   for(let k=0;k<buffer.numberOfChannels;k++){
    let channel=buffer.getChannelData(k)
    for(let i=0;i<mono.length;i++)mono[i]+=channel[i]/buffer.numberOfChannels
   }
   a.analysis=analyze(mono);render();draw()
   if(a.analysis.max<.001)throw Error('No audible signal detected.')
   if(!speech){job.textContent=a.analysis.quiet.length+' quiet gaps ≥ 0.6 s. Try “Remove silence” or “Normalize audio”.';return}
   if(speech==='voices'){
    worker=new Worker($('useEcapa').checked?'speaker.js?v=28':'voice-worker.js')
    const answer=await new Promise((ok,no)=>{
     worker.onerror=()=>no(Error('Voice analysis unavailable'))
     worker.onmessage=({data})=>{if(data.error)no(Error(data.error));else if(data.groups)ok(data);else job.textContent=data.status}
     worker.postMessage({audio:mono,preview:true,count:+$('voiceCount').value,cues:a.cues.map(({a,b})=>({a,b}))},[mono.buffer])
    })
    if(cancelled)return
    const box=$('voiceReview')
    function review(choice){
    const groups=choice.slice(),names=new Map()
    box.replaceChildren()
    for(const id of new Set(groups.filter(Boolean))){
     const p=document.createElement('p'),input=document.createElement('input'),lines=a.cues.filter((q,i)=>groups[i]===id)
     input.maxLength=32;input.value='Voice '+id;input.setAttribute('aria-label','Label for voice '+id)
     names.set(id,input);p.append(input,' · '+lines.length+' lines · '+lines[0].text.slice(0,70));box.append(p)
    }
    if(!names.size){job.textContent='No long enough audible lines.';return}
    job.textContent=groups.filter(n=>!n).length+' ungrouped lines. Rename or merge groups by typing the same name.'
    const editor=document.createElement('details'),summary=document.createElement('summary'),page=document.createElement('div')
    summary.textContent='Correct individual lines'
    editor.append(summary,page);box.append(editor)
    function linesAt(start){
     page.replaceChildren()
     for(let i=start;i<Math.min(a.cues.length,start+10);i++){
      const q=a.cues[i],p=document.createElement('p'),pick=document.createElement('select')
      pick.setAttribute('aria-label','Speaker for line '+(i+1))
      pick.add(new Option('No label',''))
      for(const [n,label] of names)pick.add(new Option(label.value,String(n)))
      pick.value=groups[i]?String(groups[i]):''
      pick.onchange=()=>{groups[i]=Number(pick.value)||null}
      p.append(pick,' '+stamp(q.a)+' · '+q.text);page.append(p)
     }
     for(const [label,offset] of [['Previous',-10],['Next',10]]){
      const button=document.createElement('button');button.textContent=label
      button.disabled=start+offset<0||start+offset>=a.cues.length
      button.onclick=()=>linesAt(start+offset);page.append(button)
     }
    }
    editor.ontoggle=()=>{if(editor.open)linesAt(0)}
    const b=document.createElement('button');b.className='accent';b.textContent='Apply labels'
    b.onclick=()=>{
     const previous=a.cues
     const applied=previous.map((q,i)=>{
      const name=names.get(groups[i])?.value.trim().replace(/[:：]/g,'')
      return name?{...q,text:name+': '+q.text}:q
     })
     a.voiceBackup={previous,applied};a.cues=applied;render();draw();autosave();modal.close();msg('Voice labels applied. Use Audio lab to restore them in this session.')
    }
    box.append(b)
    }
    if(answer.variants){
     const count=$('voiceCount')
     let current=count.value
     count.onchange=()=>{
      if(!confirm('Regroup these lines? This resets pending names and line corrections.')){count.value=current;return}
      current=count.value;review(answer.variants[+current])
     }
     review(answer.variants[+current])
    }else review(answer.groups)
    return
   }
   job.textContent='Loading speech engine…'
   worker=new Worker('speech.js',{type:'module'})
   let cues=await new Promise((resolve,reject)=>{
    worker.onerror=()=>reject(Error('Could not load speech worker.'))
    worker.onmessage=({data})=>{if(data.error)reject(Error(data.error));else if(data.cues)resolve(data.cues);else job.textContent=data.status}
    worker.postMessage({audio:mono,language:$('lang').value,model:$('model').value},[mono.buffer])
   })
   if(cues.length){a.cues=cues;render();draw();autosave()}
   job.textContent=cues.length+' cues generated. Review the transcript before export.'
  }catch(e){job.textContent='Audio processing failed. '+e.message+' Try importing SRT.'}
  finally{worker?.terminate();if(!cancelled&&job.isConnected){$('voiceScan').disabled=$('scan').disabled=$('asr').disabled=false;$('voiceUndo').disabled=!canRestore()}}
 }
 $('voiceScan').onclick=()=>processAudio('voices');$('scan').onclick=()=>processAudio(false);$('asr').onclick=()=>processAudio(true)
}
let projectId='',projectName=''
function snapshot(){
 return {demo,shorts:delivery(cuts)?discoverShorts(cuts):[],media:pool.map(({name,duration,cues})=>({name,duration,cues})),cuts,ratio:ratio.selectedIndex,name:projectName,updated:Date.now()}
}
function autosave(){
 if(!projectId||recording)return
 try{
  saveVersion()
  $('session').textContent='✓ Saved locally'
 }catch{$('session').textContent='Storage full';msg('Download the project JSON to keep these changes.')}
}
function projects(){
 popup('<h3>My projects</h3><p class="note">Save a named draft to enable autosave on this device. Drafts include filenames and captions. Enable offline media to reopen without reimporting. This stores a copy of your footage in this browser until deleted or evicted. Keep a separate backup.</p><input id="draftName" maxlength="60" placeholder="Project name"><button id="storeDraft" class="accent">Save copy</button><p><label><input type="checkbox" id="rememberFiles"> Include original videos on this device</label></p><button onclick="recoveryPanel()">Portable backups</button><button onclick="showVersions()">Version history</button><div id="drafts"></div><hr><button onclick="project()">Import / export JSON</button><button onclick="location.reload()">Restart with demo</button>')
 $('draftName').value=projectName||$('title').textContent
 $('rememberFiles').disabled=demo;$('storeDraft').onclick=async()=>{
  let name=$('draftName').value.trim();if(!name)return
  remember=!demo&&$('rememberFiles').checked;versions=[];lastSaved='';projectId='cutframe:v3:'+crypto.randomUUID();projectName=name;$('title').textContent=name
  autosave();modal.close();if(lastSaved)await keepFiles()
 }
 try{
 let entries=Object.keys(localStorage).filter(k=>k.startsWith('cutframe:v3:')).map(k=>[k,JSON.parse(localStorage[k])]).sort((a,b)=>b[1].updated-a[1].updated)
 for(let [key,p] of entries){
  let row=document.createElement('div');row.className='row metric';let b=document.createElement('button');b.className='grow'
  b.textContent=p.name+' · '+p.cuts.length+' clips · '+new Date(p.updated).toLocaleDateString()
  b.onclick=()=>openDraft(p,key)
  let x=document.createElement('button');x.textContent='Delete';x.onclick=async()=>{if(confirm('Delete this draft, all its versions and locally cached video copies?')){
   await saving
   try{if(p.remember)await vault(key,'delete')}catch{alert('Could not remove cached media. Please retry.');return}
   localStorage.removeItem(key);row.remove();if(projectId===key){projectId='';versions=[];remember=false;$('session').textContent='Local session'}
  }}
  row.append(b,x);$('drafts').append(row)
 }
 }catch{$('drafts').textContent='Local drafts unavailable. Use JSON instead.'}
}
function trim(side){
 let c=cuts[idx],d=lengthOf(c),t=pos-start(idx)
 if(t<.05||d-t<.05)return msg('Place the playhead inside a clip to trim it.')
 edit(()=>cuts[idx]=side==='in'?slice(c,t,d-t):slice(c,0,t))
}

function plan(raw){
 if(/\b(?:reels?|shorts?|tiktok)\b/i.test(raw)&&!/(?:3|three)\s+(?:vertical\s+)?(?:shorts|reels)|after (?:the )?final|\bshort (?:pause|fade|intro|hook|clip)\b/i.test(raw))return magicReels(raw)
 return direct(raw)
}
