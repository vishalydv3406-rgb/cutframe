// Audio stays in this tab. Decode once for beat analysis and precise export.
let songRequest=0
function bpmEstimate(pcm,rate){
 const step=Math.max(1,Math.round(rate/100)),n=Math.min(6000,Math.floor(pcm.length/step))
 if(n<400)return 0
 const onset=new Float32Array(n)
 let prev=0
 for(let i=0;i<n;i++){
  let power=0
  for(let j=i*step;j<(i+1)*step;j+=4)power+=pcm[j]*pcm[j]
  const energy=Math.sqrt(power)
  onset[i]=Math.max(0,energy-prev)
  prev=energy
 }
 let best=.16,lag=0
 for(let k=33;k<=85;k++){
  let dot=0,a=0,b=0
  for(let i=k;i<n;i++){dot+=onset[i]*onset[i-k];a+=onset[i]**2;b+=onset[i-k]**2}
  const score=dot/(Math.sqrt(a*b)||1)
  if(score>best){best=score;lag=k}
 }
 return lag?Math.round(60*rate/step/lag):0
}
async function setSoundtrack(file,valid=()=>true){
 if(!file)return
 if(file.size>180*1024**2)throw Error('Choose a song under 180 MiB.')
 const ticket=++songRequest
 halt()
 ctx??=new AudioContext();bus??=ctx.createMediaStreamDestination()
 const bytes=await file.arrayBuffer()
 let decoded
 try{decoded=await ctx.decodeAudioData(bytes)}
 catch{throw Error('Cannot decode this audio. Try an unprotected MP3, WAV, M4A or OGG file.')}
 if(!decoded.duration||!valid()||ticket!==songRequest)return
 const track=new Audio(URL.createObjectURL(file))
 track.loop=true;track.preload='auto'
 try{
  await new Promise((resolve,reject)=>{
   const timeout=setTimeout(()=>finish(false),15000)
   function finish(ok){clearTimeout(timeout);track.onloadedmetadata=track.onerror=null;ok?resolve():reject(Error('Cannot play this file. Try MP3 or WAV.'))}
   track.onloadedmetadata=()=>finish(Number.isFinite(track.duration)&&track.duration>0)
   track.onerror=()=>finish(false)
   track.load()
  })
  if(!valid()||ticket!==songRequest){URL.revokeObjectURL(track.src);return}
  const gain=ctx.createGain(),node=ctx.createMediaElementSource(track)
  node.connect(gain);gain.connect(bus);gain.connect(ctx.destination)
  clearBed()
  mixLevel=.45;gain.gain.value=mixLevel
  bed={track,node,gain,decoded,name:file.name,offset:0,bpm:bpmEstimate(decoded.getChannelData(0),decoded.sampleRate)}
  refreshSong();render();draw()
 }catch(e){URL.revokeObjectURL(track.src);throw e}
}
function refreshSong(){
 const button=$('pickSong')
 if(button){button.textContent=bed?'♫ '+bed.name:'♫ Add your song';button.title=bed?.name||'Choose a song from your device'}
}
const songTypes='audio/*,.mp3,.wav,.m4a,.aac,.flac,.ogg,.opus'
function songPanel(){
 popup(`<h3>♫ Your soundtrack</h3><p>Choose a song from your device. It stays in this session. Use browser export to include the mix.</p>
 <input type="file" id="directSong" hidden accept="${songTypes}">
 <button class="accent" id="browseSong">Choose audio file</button><button id="removeTrack">Remove song</button>
 <p role="status" id="songInfo"></p>
 <div id="songControls"><label>Start at <output id="songTime"></output><input class="wide" type="range" id="musicStart" min="0" step=".1"></label>
 <label>Music volume <output id="mixRead"></output><input class="wide" type="range" id="customVolume" min="0" max="100"></label>
 <button id="audition">▶ Preview song</button></div>
 <p><button onclick="modal.close()">Done</button><button class="accent" id="songAuto">✦ Auto-edit video</button></p>`)
 const info=$('songInfo'),pick=$('directSong'),start=$('musicStart'),vol=$('customVolume'),listen=$('audition')
 function stop(){bed?.track.pause();listen.textContent='▶ Preview song'}
 modal.addEventListener('close',stop,{once:true})
 function update(){
  refreshSong();$('songControls').hidden=!bed;$('removeTrack').disabled=!bed
  info.textContent=bed?bed.name+' · '+stamp(bed.track.duration)+(bed.bpm?' · about '+bed.bpm+' BPM':''):'MP3, WAV, M4A, AAC, FLAC or OGG where supported.'
  if(!bed)return
  start.max=Math.max(0,bed.track.duration-.1);start.value=bed.offset
  vol.value=Math.round(mixLevel*100);$('mixRead').textContent=vol.value+'%';$('songTime').textContent=stamp(bed.offset)
 }
 update()
 $('browseSong').onclick=()=>pick.click()
 pick.onchange=async()=>{
  const f=pick.files[0];pick.value='';if(!f)return
  stop();info.textContent='Reading audio…'
  try{await setSoundtrack(f,()=>modal.open&&info.isConnected);if(info.isConnected)update()}catch(e){info.textContent=e.message}
 }
 start.oninput=()=>{bed.offset=+start.value;bed.track.currentTime=bed.offset;$('songTime').textContent=stamp(bed.offset)}
 vol.oninput=()=>{mixLevel=+vol.value/100;bed.gain.gain.value=mixLevel;$('mixRead').textContent=vol.value+'%'}
 listen.onclick=async()=>{if(!bed.track.paused)return stop();try{await wakeAudio();bed.track.currentTime=bed.offset;await bed.track.play();listen.textContent='Ⅱ Pause'}catch(e){info.textContent=e.message}}
 $('removeTrack').onclick=()=>{songRequest++;stop();clearBed();render();draw();update()}
 $('songAuto').onclick=()=>{stop();modal.close();if(demo)$('autoFiles').click();else autoCut(+$('quickLength').value,"pulse",$('songOnly').checked)}
}
async function importMedia(list,automatic=false,config={}){
 if(importing||recording)return
 const music=list.filter(f=>f.type.startsWith('audio/')||/\.(mp3|aac|wav|m4a|flac|ogg|opus)$/i.test(f.name))
 const video=list.filter(f=>!music.includes(f))
 if(music.length>1)return alert('Choose one song at a time.')
 if(video.length&&!await ingest(video))return
 if(music.length){
  try{await setSoundtrack(music[0]);msg('Added '+bed.name)}
  catch(e){alert(e.message);return}
 }
 if(video.length&&automatic)await autoCut(+$('quickLength').value,config.style||'pulse',$('songOnly').checked,config)
 else if(!video.length&&music.length)songPanel()
}
async function analyzeSources(list,active,report){
 for(const id of new Set(list.map(c=>c.id))){
  const a=pool[id]
  if(!active())return
  if(a.analysis||a.silent||!a.file||a.duration>1200||a.file.size>200*1024**2)continue
  report('Checking speech and pauses · '+a.name)
  try{
   const buffer=await new OfflineAudioContext(1,1,16000).decodeAudioData(await a.file.arrayBuffer())
   const data=analyze(buffer.getChannelData(0))
   if(data.max>.01)a.analysis=data
  }catch{} // Visual editing remains available when the browser cannot decode the audio.
 }
}
function quickPlan(list,samples,seconds,style,mix,muted){
 const plan=reelPlan(list,samples,{style,seconds,mix,hook:'',chronological:true})
 for(const c of plan.clips){
  c.autoSummary=true
  const peak=pool[c.id].analysis?.max
  if(muted)c.vol=0
  else if(peak&&c.vol)c.vol=Math.min(1.6,.84/peak,c.vol*1.5)
 }
 return plan
}
async function autoCut(seconds=15,style='pulse',muted=false,config={}){
 if(importing||recording)return
 if(demo){$('autoFiles').click();return}
 if(total()<.1)return alert('Use a longer recording.')
 const kind=config.kind||$('autoKind').value
 popup('<h3>✦ Editing your video</h3><p id="autoStatus" role="status">Choosing highlights…</p><progress class="wide"></progress><p>Checking timing, balancing audio and preparing the timeline. Your original files stay on this device.</p><button onclick="modal.close()">Cancel</button>')
 const status=$('autoStatus'),active=()=>modal.open&&status.isConnected,report=t=>status.textContent=t
 try{
  let input=config.input||cuts
  await analyzeSources(input,active,report)
  if(!active())return
   if(config.speech){
    const skip=document.createElement('button')
    skip.textContent='Skip transcription';status.after(skip)
    let skipped=false
    skip.onclick=()=>{skipped=true;for(const c of input)if(!pool[c.id].cues.length)pool[c.id].speechIssue='Transcription skipped. Retry when ready.';skip.disabled=true;report('Continuing with visual analysis…')}
    try{await readMomentSpeech(input,report,()=>active()&&!skipped,config)}catch{report('Speech unavailable · checking scenes')}finally{skip.remove()}
    if(!active())return
   }
  const source=span(input)
  if(config.smart&&!config.continuous&&kind!=='full'){
   const trimmed=cutSilence(input,.95)
   if(trimmed.length&&trimmed.length<=300&&span(trimmed)>=Math.min(source,kind==='three'?3:1))input=trimmed
   if(style==='smart'){
    const pauses=input.some(c=>pool[c.id].analysis?.quiet?.length)
    style=bed?'pulse':pauses&&!muted?'story':source<9?'cinema':'pulse'
   }
  }
  const mix=config.mix??(bed?0:.20)
  let plan,versions=[]
  if(kind==='full'){
   const result=await buildEdit(input,[{op:'dedupe'},{op:'tighten',minimum:.75},{op:'normalize'},{op:'hook',seconds:3,rate:1.5}])
   const clips=result.list.map(c=>({...c,autoSummary:true,reelMix:mix,vol:muted?0:c.vol,fx:{...c.fx,contrast:108,saturation:105},followUp:0}))
   plan={clips,shots:clips}
  }else if(config.continuous){
   const count=kind==='three'?3:1
   if(source<count)throw Error('Please choose a longer video.')
   const samples=await reelSamples(input,'moment','',false,report,active)
   if(!active())return
   const choices=momentChoices(input,seconds,count,samples,config.topic)
   if(choices.length!==count)throw Error('Choose a longer recording or select One Reel.')
   if(count===3)versions=choices.map((x,i)=>[{...momentClip(x,mix,muted),autoIndex:i}])
   const clips=count===3?clone(versions[0]):[momentClip(choices[0],mix,muted)]
   plan={clips,shots:clips}
  }else{
   const samples=await reelSamples(input,style,config.topic||'',!!config.ai,report,active)
   if(!active())return
   if(kind==='three'){
    const plans=splitAutoPlans(input,samples,seconds,style,mix,muted)
    versions=plans.map((p,i)=>p.clips.map(c=>({...c,autoIndex:i})))
    plan={clips:clone(versions[0]),shots:plans[0].shots}
   }else plan=quickPlan(input,samples,Math.min(seconds,source),style,mix,muted)
   if(config.hook)plan.clips[0].text=config.hook
  }
  if(!active())return
  if(config.prepare){
   for(const group of [plan.clips,...versions])config.prepare(group)
  }
  autoVersions=versions
  modal.close();if(original)compareGrade()
  edit(()=>{cuts=plan.clips;if(kind!=='full')ratio.selectedIndex=1;else if(config.input)ratio.selectedIndex=pool[input[0].id].v.videoHeight>pool[input[0].id].v.videoWidth?1:0},0);aspect()
  const summary=source.toFixed(1)+' s → '+total().toFixed(1)+' s · '+plan.shots.length+' shots · '+(bed?bed.name:'Lift')
  $('autoResult').hidden=false;$('autoSummary').textContent=summary
  msg(summary+' · Undo to restore the full recording.')
  if(config.ready)config.ready()
  else await toggle()
 }catch(e){if(active())status.textContent=e.message;else msg(e.message)}
}

function splitAutoPlans(source,samples,seconds,style,mix,mute){
 const block=span(source)/3
 if(block<1)throw Error('Use at least three seconds of footage for three Reels.')
 return [0,1,2].map(i=>{
  const begin=i*block,end=begin+block
  const options=samples.filter(x=>x.at+x.len>begin+.05&&x.at<end-.05).map(s=>{
   const at=Math.max(begin,s.at),len=Math.min(end,s.at+s.len)-at
   return {...s,at,len,score:s.score-(len<s.len*.35?2:0)}
  })
  if(!options.length)options.push({at:begin,len:block,score:0})
  return quickPlan(source,options,Math.min(seconds,block),style,mix,mute)
 })
}
let autoVersions=[]
function chooseAutoVersion(n){
 if(recording||importing||!autoVersions[n])return
 const current=cuts[0]?.autoIndex
 if(current!=null&&autoVersions[current])autoVersions[current]=clone(cuts)
 edit(()=>{cuts=clone(autoVersions[n]);ratio.selectedIndex=1},0)
 aspect();toggle()
}
function resetAutoVersions(){
 autoVersions=[]
 $('autoTabs')?.replaceChildren()
}
function renderAutoTabs(){
 const row=$('autoTabs')
 row.replaceChildren()
 if(autoVersions.length!==3||cuts[0]?.autoIndex==null)return
 autoVersions.forEach((v,i)=>{
  const b=document.createElement('button')
  b.textContent='Reel '+(i+1)
  b.disabled=cuts[0].autoIndex===i
  b.onclick=()=>chooseAutoVersion(i);row.append(b)
 })
}
