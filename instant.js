// Minimal local workflow. Keep the studio's real canvas, timeline and audio graph.
;(()=>{
 if(location.hash&&location.hash!=='#auto')return
 const root=document.createElement('div')
 root.id='instant'
 root.innerHTML=`
 <div class="inTop"><b><i>◢</i> CutFrame</b><button id="inStudio">Open studio</button></div>
 <div class="inGrid">
 <div id="inLeft">
 <small id="inLabel">✦　AUTO EDIT</small>
 <h1 id="inTitle">Drop a video.<br><em>Get a Reel.</em></h1>
 <p id="inNote">Find one moment up to 60 seconds. Get a vertical edit with music, smart framing and captions when speech is detected.</p>
 <label>Spoken language<select id="spokenLang"><option value="">Auto · original language</option><option value="hindi">Hindi / Hinglish</option><option value="english">English</option></select></label>
 <div id="inDrop"><button id="inPick" class="inPrimary">↑　Choose video</button><span>or drop clips here to start</span></div>
 <input type="file" id="inFiles" hidden multiple accept="video/*,audio/*">
 <input type="file" id="inMusic" hidden accept="${songTypes}">
 <div id="inActions" hidden>
 <div id="inVersions"></div><div id="momentBox"><b id="momentRange"></b><input id="momentStart" type="range" min="0" step=".1" aria-label="Start in source"><div id="momentReason"></div></div>
 <div id="spokenPanel"><div class="inRow"><b>Spoken highlights</b><button id="spokenAll">All lines</button></div>
 <div id="spokenStatus" role="status"></div><div id="spokenList"></div>
 <div class="inRow"><button id="spokenRetry">Retry speech</button><button id="spokenImport">Import SRT / VTT</button></div>
 <input type="file" hidden id="spokenFile" accept=".srt,.vtt"></div>
 <div class="inRow" id="inStyles"><button data-look="smart">One scene</button><button data-look="pulse">Beat montage</button><button data-look="cinema">Cinema mix</button></div>
 </div>
 <div class="inRow"><button id="inCatalog">♫　Choose music</button><button id="inSong">Upload song</button><button id="inSound" title="Song settings" hidden>Adjust</button></div>
 <details id="inOptions"><summary>Edit preferences</summary>
 <label>Speech model<select id="spokenModel"><option value="tiny">Fast · Tiny</option><option value="base">Larger · Base</option></select></label>
 <label>Find spoken topic<input id="inTopic" placeholder="Optional keyword" maxlength="90"></label>
 <label>AI speech analysis<input id="inSpeech" type="checkbox" checked></label><label>Show captions<input id="inCaptions" type="checkbox" checked></label>
 <small class="inHint">Speech analysis downloads a model on first use. Up to 20 min and 200 MiB per file.</small>
 <label>Output<select id="inMode"><option value="one">One Reel</option><option value="three">Three Reels</option><option value="full">Full video</option></select></label>
 <label id="inDuration">Max length<select id="inLength"><option>8</option><option>15</option><option>30</option><option>45</option><option selected>60</option></select></label>
 <label id="inFitLabel">Keep full frame<input id="inFit" type="checkbox"></label>
 <label>Mute camera audio<input id="inMute" type="checkbox"></label>
 <label>Music level<input id="inGain" type="range" min="0" max="100" value="20"></label>
 <label>Opening text<input id="inHook" maxlength="75" placeholder="Optional title"></label>
 <button hidden id="inApply">Apply changes</button></details>
 <div id="inFinish" hidden><button id="inExport" class="inPrimary">Download video ↓</button>
 <div class="inRow"><button id="inAgain">New video</button><button id="inAdvanced">Edit timeline</button></div></div>
 <div id="inInfo" role="status">Local editing · First speech edit downloads an AI model</div>
 </div>
 <div id="inShow">
 <div id="inPoster"><canvas width="540" height="960" id="inArt"></canvas><div class="inFilm">●　SAMPLE EDIT</div>
 <div class="inCaption">Somewhere<br><em>after sunset.</em></div><div id="inBars"></div></div>
 <div id="inPlayer" hidden><div id="inScreen"></div><div class="inRow"><button id="inPlay" aria-label="Play or pause">▶</button><input type="range" min="0" max="10000" value="0" id="inSeek" aria-label="Preview position"><span id="inClock"></span></div></div>
 </div></div>`
 $('app').prepend(root);$('app').classList.add('focused')
 const home=view.parentNode
 let input=null,style='smart',busy=false,ready=false,dirty=false
 const info=t=>$('inInfo').textContent=t
 const song=()=>{$('inCatalog').textContent=bed?'♫ '+bed.name.replace(/\.mp3$/i,''):'♫ Choose music';$('inSound').hidden=!bed}
 const poster=$('inArt'),p=poster.getContext('2d')
 p.drawImage(pool[0].art,420,0,510,900,0,0,540,960)
 $('inBars').innerHTML=Array.from({length:56},(_,i)=>'<i style="height:'+Math.round(6+30*Math.sin(i*7)**2*Math.cos(i*.34)**2)+'px"></i>').join('')
 function studio(){
  if(busy||recording)return
  halt();root.hidden=true;$('app').classList.remove('focused')
  view.onclick=null;home.insertBefore(view,$('scrub'));enter();render();draw()
 }
 $('inStudio').onclick=$('inAdvanced').onclick=studio
 function lock(v){busy=v;root.inert=v}
 function clock(){
  if(root.hidden||!ready)return
  $('inSeek').value=10000*pos/total()
  $('inPlay').textContent=playing?'Ⅱ':'▶'
  $('inClock').textContent=stamp(pos)+' / '+stamp(Math.round(total()))
  if(playing||recording)requestAnimationFrame(clock)
 }
 function playNow(){toggle();clock()}
 $('inPlay').onclick=playNow
 $('inSeek').oninput=e=>{seek(total()*e.target.value/10000,true);clock()}
 document.addEventListener('keydown',e=>{
  if(!root.hidden&&ready&&!modal.open&&!busy&&!recording&&e.code==='Space'&&!/BUTTON|INPUT|SELECT|SUMMARY/.test(e.target.tagName)){e.preventDefault();playNow()}
 })
  function showMoment(){
  const first=cuts[0],asset=pool[first.id],end=cuts.at(-1).b
  $('momentBox').hidden=!first.continuous
  if(!first.continuous)return
  const slider=$('momentStart')
  slider.max=Math.max(0,asset.duration-total());slider.value=first.a;slider.hidden=slider.max<.1||autoVersions.length>0
  $('momentRange').textContent=asset.name+' · '+stamp(first.a)+' – '+stamp(end)
  if(asset.cues.length&&!asset.aiSpeech){$('momentReason').textContent='Imported subtitles';return}
  const speech=!asset.silent&&($('inSpeech').checked||$('inTopic').value.trim())
  $('momentReason').textContent=first.manual?'Your selected range':first.reason?
   (asset.aiSpeech?'AI transcript · ':'')+($('inTopic').value.trim()&&!first.matched?'No keyword match · ':'')+(asset.cues.find(q=>q.a>=first.a-.2&&q.a<end)?.text||first.reason):
   (speech?'Transcript unavailable · ':'')+(slider.max<.1?'Full clip · auto framing':autoVersions.length?'Separate source range':asset.analysis?'Scene & audio analysis':'Scene analysis · drag to change start')
  $('inNote').textContent=total().toFixed(1)+'s · Continuous video · 9:16'
 }
 $('momentStart').oninput=e=>{
  halt()
  const t=+e.target.value
  $('momentRange').textContent=stamp(t)+' – '+stamp(t+total())
 }
 $('momentStart').onchange=e=>{
  const delta=+e.target.value-cuts[0].a
  edit(()=>{cuts=cuts.map(c=>({...c,manual:true,a:c.a+delta,b:c.b+delta}))},0)
  summary();playNow()
 }
 function updateMusic(){
  song()
  const volume=+$('inGain').value/100
  if(bed){mixLevel=volume;bed.gain.gain.value=volume}
  for(const group of [cuts,...autoVersions])if(ready)for(const c of group)c.reelMix=volume
  info(volume?'Music · '+(bed?.name||'Lift'):'Music off')
  if(ready){halt();seek(0);playNow()}
 }
 $('inCatalog').onclick=()=>{
  const options=[['lift','Lift','Bright pop'],['chai','Chai','Lo-fi · soft tabla'],['dawn','Dawn','Cinematic piano'],['drift','Drift','Energetic funk']]
  popup('<h3>Choose music</h3><p>Original instrumental loops · Preview before applying</p><div id="trackRows"></div><p id="musicNotice" role="status"></p><button id="noSong">No music</button> <button id="ownSong">Upload song</button>')
  const rows=$('trackRows'),notice=$('musicNotice'),player=new Audio()
  player.loop=true;player.volume=.5
  let last=null
  function stop(){player.pause();if(last)last.textContent='Preview';last=null}
  modal.addEventListener('close',stop,{once:true})
  for(const [key,name,mood] of options){
   const row=document.createElement('div')
   row.innerHTML='<div><b>'+name+'</b><br><small>'+mood+'</small></div><button>Preview</button><button class="accent">Use '+name+'</button>'
   const [preview,use]=row.querySelectorAll('button')
   preview.onclick=async()=>{
    const pause=last===preview;stop();if(pause)return
    player.src=key+'.mp3';last=preview;preview.textContent='Stop'
    try{await player.play()}catch{if(last===preview){stop();notice.textContent='Preview unavailable.'}}
   }
   use.onclick=async()=>{
    stop();notice.textContent='Loading '+name+'…';rows.inert=true
    const valid=()=>modal.open&&rows.isConnected
    try{
     const res=await fetch(key+'.mp3')
     if(!res.ok)throw Error('Music unavailable. Try another track.')
     const f=new File([await res.blob()],name+'.mp3',{type:'audio/mpeg'})
     if(!valid())return
     await setSoundtrack(f,valid)
     if(!valid())return
     modal.close();$('inGain').value=22;updateMusic()
    }catch(e){notice.textContent=e.message}finally{rows.inert=false}
   }
   rows.append(row)
  }
  $('noSong').onclick=()=>{modal.close();clearBed();$('inGain').value=0;updateMusic()}
  $('ownSong').onclick=()=>{modal.close();$('inMusic').click()}
 }

 const updateSpoken=spokenPanel(()=>{style='smart';$('inMode').value='one';summary()},playNow,summary)
 $('spokenRetry').onclick=()=>{$('inSpeech').checked=true;$('inCaptions').checked=true;create(true)}
 $('spokenLang').onchange=()=>{if(ready)$('spokenRetry').click()}
 function summary(){
  updateSpoken()
  $('inNote').textContent=span(input).toFixed(1)+'s → '+total().toFixed(1)+'s　·　'+cuts.length+' clips　·　'+ratio.value
  showMoment()
  $('inVersions').replaceChildren()
  autoVersions.forEach((_,i)=>{
   const b=document.createElement('button');b.textContent='Reel '+(i+1);b.disabled=cuts[0].autoIndex===i
   b.onclick=()=>{chooseAutoVersion(i);summary();clock()};$('inVersions').append(b)
  })
  for(const b of $('inStyles').children)b.setAttribute('aria-pressed',b.dataset.look===style)
  $('inStyles').hidden=$('inMode').value==='full'
  $('inExport').textContent='Download '+(mp4()?'MP4':'WebM')+' ↓'
 }
 function finish(){
  ready=true;dirty=false
  for(const id of ['inPoster','inDrop'])$(id).hidden=true
  for(const id of ['inPlayer','inActions','inFinish','inApply'])$(id).hidden=false
  $('inOptions').open=false
  $('inScreen').append(view);view.onclick=playNow
  $('inTitle').textContent='Your edit is ready.'
  $('inLabel').textContent='✓　AUTO EDIT'
  root.classList.add('done')
  summary();song();info(bed?'Music · '+(bed.bpm?bed.bpm+' BPM':'Local audio'):$('inGain').value>0?'Soundtrack · Lift':'Music off')
  draw();playNow()
 }
 async function create(retry=false){
  if(!input||busy||recording)return
  lock(true);halt()
  const kind=$('inMode').value,seconds=+$('inLength').value
  const level=+$('inGain').value/100
  if(bed){mixLevel=level;bed.gain.gain.value=level}
  try{
   await autoCut(seconds,style,$('inMute').checked,{kind,input,retry:retry===true,language:$('spokenLang').value,model:$('spokenModel').value,smart:true,continuous:style==='smart',speech:$('inSpeech').checked||!!$('inTopic').value.trim(),topic:$('inTopic').value.trim(),mix:level,ready:finish,prepare(group){
    for(const c of group)c.hideCaptions=!$('inCaptions').checked
    for(const c of group)if(kind!=='full'&&$('inFit').checked){c.fitFrame=true;c.fx={...c.fx,zoom:100,endZoom:100}}
    const title=$('inHook').value.trim()
    if(title&&group.length){
     const c=group[0]
     if(lengthOf(c)>3.1)group.splice(0,1,slice(c,0,3),slice(c,3,lengthOf(c)-3))
     group[0].text=title
    }
   }})
  }finally{lock(false);if(!ready){$('inPick').textContent='Retry auto-edit';info('Retry or open the studio to edit your clips.')}}
 }
 async function load(list){
  if(busy||recording||!list.length)return
  const audio=list.filter(f=>f.type.startsWith('audio/')||/\.(mp3|m4a|wav|flac|ogg|aac|opus)$/i.test(f.name))
  const videos=list.filter(f=>!audio.includes(f))
  if(audio.length>1)return info('Choose one song at a time.')
  if(videos.length&&input)return info('Choose New video to start over.')
  lock(true);info('Reading your files…')
  try{
   if(audio.length){await setSoundtrack(audio[0]);song();$('inGain').value=22;info('Song loaded · '+(bed.bpm?bed.bpm+' BPM':'ready'))}
   if(videos.length){
    if(!await ingest(videos))return info('Try an MP4 with H.264 video.')
    input=clone(cuts)
   }
  }catch(e){info(e.message);return}finally{lock(false)}
  if(input&&videos.length)await create();else updateMusic()
 }
 $('inPick').onclick=()=>input?create():$('inFiles').click()
 $('inSong').onclick=()=>$('inMusic').click()
 for(const id of ['inFiles','inMusic'])$(id).onchange=e=>{const list=[...e.target.files];e.target.value='';load(list)}
 $('inSound').onclick=()=>{
  songPanel();$('songAuto').hidden=true
  modal.addEventListener('close',()=>{
   song();$('inGain').value=bed?mixLevel*100:20
   updateMusic()
  },{once:true})
 }
 root.ondragover=e=>{e.preventDefault();root.classList.add('over')}
 root.ondragleave=e=>{if(!root.contains(e.relatedTarget))root.classList.remove('over')}
 root.ondrop=e=>{e.preventDefault();root.classList.remove('over');load([...e.dataTransfer.files])}
 $('inAgain').onclick=()=>{if(confirm('Start over? Download this edit first if you want to keep it.'))location.reload()}
 $('inOptions').oninput=()=>{
  dirty=true
  if(ready)$('inExport').textContent='Update preview'
  $('inDuration').hidden=$('inFitLabel').hidden=$('inMode').value==='full'
  if(ready)info('Apply changes to preview your new settings.')
 }
 $('inApply').onclick=create
 for(const b of $('inStyles').children)b.onclick=()=>{style=b.dataset.look;create()}
 function mp4(){return window.MediaRecorder?.isTypeSupported('video/mp4')}
 $('inExport').onclick=async()=>{
  if(dirty){await create();return}
  halt();lock(true)
  let cancelled=false
  const cancel=()=>{cancelled=true}
  $('stop').addEventListener('click',cancel)
  const ext=mp4()?'mp4':'webm'
  const compatible='video/mp4;codecs="avc1.42E01F,mp4a.40.2"'
  info('Rendering · Keep this tab visible')
  try{
   if(!window.MediaRecorder?.isTypeSupported('video/'+ext)){exportsMenu();return}
   let blob
   if(ext==='mp4'&&MediaRecorder.isTypeSupported(compatible))blob=await record(false,ext,compatible)
   if(!blob&&!cancelled)blob=await record(false,ext)
   if(!blob){info('Export interrupted. Try the studio export options.');return}
   const name='CutFrame-'+(cuts[0].autoIndex!=null?'Reel-'+(cuts[0].autoIndex+1):'Edit')+'.'+ext
   save(blob,name);info('Download started · '+name)
  }catch(e){info(e.message)}finally{$('stop').removeEventListener('click',cancel);lock(false);clock()}
 }
})()
