// Magic Reels keeps source timing, overlays and original media intact.
let liftAudio=null,liftSource=null,liftGain=null,liftStart=0
function reelLevel(c){
 return !bed&&Number.isFinite(c?.reelMix)?Math.max(0,Math.min(1,c.reelMix)):0
}
function hasLift(){return cuts.some(c=>reelLevel(c)>0)}
async function loadLift(){
 if(!liftAudio){
  const response=await fetch('lift.mp3')
  if(!response.ok)throw Error('Song unavailable. Disable Lift or retry.')
  liftAudio=await new OfflineAudioContext(2,1,48000).decodeAudioData(await response.arrayBuffer())
 }
 return liftAudio
}
async function prepareLift(){
 if(!hasLift())return
 ctx??=new AudioContext();bus??=ctx.createMediaStreamDestination()
 await Promise.all([wakeAudio(),loadLift()])
}
function stopLift(){
 if(liftSource){liftSource.stop();liftSource.disconnect();liftGain.disconnect();liftSource=null}
}
function syncLift(c,t){
 const level=reelLevel(c)
 if(!level){stopLift();return}
 if(liftSource&&Math.abs(ctx.currentTime-liftStart-t)>.09)stopLift()
 if(!liftSource){
  liftGain=ctx.createGain();liftSource=ctx.createBufferSource()
  liftSource.buffer=liftAudio;liftSource.loop=true;liftSource.connect(liftGain)
  liftGain.connect(ctx.destination);liftGain.connect(bus)
  liftStart=ctx.currentTime-t;liftSource.start(0,t%liftAudio.duration)
 }
 liftGain.gain.value=level
}
function reelText(p,c,t,w,h,line,cue){
 if(!line)return
 const words=line.trim().split(/\s+/)
 const duration=cue?cue.b-cue.a:lengthOf(c)
 const time=cue?c.a+t*c.rate-cue.a:t
 const index=Math.min(words.length-1,Math.floor(Math.max(0,time)*words.length/Math.max(.01,duration)))
 const part=words.slice(index-index%3,index-index%3+3)
 const key=!!cue?.keyLine
 const accent=c.reelStyle==='pulse'?'#c8ff61':'#ffcf85'
 p.save();p.textAlign='center';p.textBaseline='middle'
 const size=w*.077
 p.font='800 '+size+'px Arial, "Noto Sans Devanagari", sans-serif'
 const caps=part.map(x=>x.toUpperCase())
 const widths=caps.map(x=>p.measureText(x).width)
 const gap=w*.025,sum=widths.reduce((n,x)=>n+x,0)+(part.length-1)*gap
 const k=Math.min(1,w*.83/Math.max(1,sum))
 p.translate(w*.48,h*.72);p.scale(k,k)
 p.fillStyle=key?'#ceff79':'#080914e8';p.beginPath();p.roundRect(-sum/2-gap,-size*.86,sum+2*gap,size*1.72,size*.25);p.fill()
 if(key){
  const x=-sum/2+widths.slice(0,index%3).reduce((n,v)=>n+v+gap,0)
  p.fillStyle='#171423';p.beginPath();p.roundRect(x-gap*.38,-size*.72,widths[index%3]+gap*.76,size*1.44,size*.19);p.fill()
 }
 let x=-sum/2
 caps.forEach((word,i)=>{
  p.fillStyle=key?(i===index%3?'#fff':'#10150e'):(i===index%3?accent:'#fff')
  p.fillText(word,x+widths[i]/2,0);x+=widths[i]+gap
 })
 p.restore()
}
function reelPlan(list,samples,options){
 const {style,seconds,hook,mix}=options,limit=Math.min(span(list),seconds)
 const unit=style==='pulse'?2:style==='story'?6:4
 const candidates=samples.slice().sort((a,b)=>b.score-a.score||a.at-b.at)
 const selected=[]
 let left=limit
 for(const s of candidates){
  if(left<.05)break
  if(selected.some(x=>Math.max(x.at,s.at)<Math.min(x.at+x.len,s.at+s.len)-.001))continue
  const len=Math.min(s.len,left)
  if(len<.05)continue
  selected.push({...s,len});left-=len
 }
 // Keep the strongest opener. Preserve chronology for the rest.
 const first=selected.shift()
 if(!first)throw Error('No usable shots. Import more footage.')
 const shots=[first,...selected.sort((a,b)=>a.at-b.at)]
 if(style==='story'&&options.chronological)shots.sort((a,b)=>a.at-b.at)
 const clips=[]
 for(const [i,shot] of shots.entries()){
  const chunk=range(list,shot.at,shot.at+shot.len)
  for(const c of chunk){
   const copy={...c,followUp:0,reelMix:mix,reelStyle:style}
   if(style!=='story')copy.fx={...c.fx,contrast:style==='pulse'?112:105,saturation:style==='pulse'?118:97,zoom:i%2?107:100,endZoom:i%2?100:108}
   clips.push(copy)
  }
 }
 if(!clips.length)throw Error('No usable shots.')
 let result=clips
 if(hook){
  const end=Math.min(span(clips),Math.min(unit,2.5))
  result=[...range(clips,0,end).map(c=>({...c,text:hook})),...range(clips,end,span(clips))]
 }
 return {clips:result,shots}
}
async function reelSamples(list,style,topic,ai,report,active){
 const unit=style==='moment'?1.5:style==='pulse'?(bed?.bpm?240/bed.bpm:2):style==='story'?6:4
 const d=span(list),step=Math.max(unit,Math.ceil(d/(ai?36:90)/unit)*unit)
 const samples=[],images=[],canvas=document.createElement('canvas')
 canvas.width=192;canvas.height=108
 const p=canvas.getContext('2d',{willReadFrequently:true}),cues=timelineCues()
 let previous=null
 for(let at=0;at<d-.049;at+=step){
  if(!active())throw Error('Cancelled')
  const len=Math.min(unit,d-at),mid=at+len/2
  const clip=range(list,mid,at+len)[0]
  if(!clip)continue
  const overlay=clip.overlay!=null&&pool[clip.overlay].duration>clip.offset
  const a=pool[overlay?clip.overlay:clip.id],t=overlay?clip.offset:clip.a
  report('Reading shots · '+(samples.length+1)+' / '+Math.ceil(d/step))
  if(a.art){p.save();scene(p,a,t,192,108);p.restore()}
  else{await stillAt(a.bv,t);p.drawImage(a.bv,0,0,192,108)}
  const pixels=p.getImageData(0,0,192,108).data
  let change=0,detail=0,light=0
  for(let k=4;k<pixels.length;k+=32){
   light+=pixels[k]*.299+pixels[k+1]*.587+pixels[k+2]*.114
   detail+=Math.abs(pixels[k]-pixels[k-4])
   if(previous)change+=Math.abs(pixels[k]-previous[k])
  }
  const features=style==='moment'?sceneFeatures(pixels,previous):{}
  previous=pixels
  const text=cues.filter(q=>q.a<at+len&&q.b>at).map(q=>q.text).join(' ').slice(0,360)
  const sound=pool[clip.id].analysis
  const quiet=sound?.quiet?.some(([start,end])=>clip.a>=start&&clip.a<end)
  const energy=sound?.peaks?.[Math.floor(clip.a*20)]||0
  const brightness=light/(pixels.length/32)
  const penalty=brightness<13||brightness>246?2:previous&&samples.length&&change<1500?.35:0
  const score=-penalty+energy*.45+detail/26000+change/360000+Math.min(.4,text.length/140)+(/[?!]|\b(how|why|secret|mistake)\b/i.test(text)?.45:0)+(topic?sampleScore(pixels,topic.toLowerCase(),text):0)-(quiet?1:0)-(len<unit*.7?.5:0)
  samples.push({at,len,score,text,...features})
  if(ai)images.push({jpeg:canvas.toDataURL('image/jpeg',.82).split(',')[1],text})
  if(samples.length%5===0)await new Promise(r=>setTimeout(r,0))
 }
 if(ai&&active()){
  const result=await inferBrowser('clip',topic||'a striking, visually interesting moment',images,$('reelStatus')||$('autoStatus'))
  result.scores.forEach((v,i)=>samples[i].score+=v*4)
 }
 return samples
}
function magicReels(raw=''){
 if(importing||recording)return
 const d=total()
 if(d<.1)return msg('Add more footage first.')
 popup(`<div id="reelRoom">
 <div id="reelPhone"><canvas id="reelView" width="360" height="640"></canvas><span>9:16　•　720p</span></div>
 <div id="reelDesk">
 <small>✦　SHORTS / REELS</small><h3>Magic Reels</h3>
 <div class="instantRow"><button class="accent" id="reelImport">Upload & auto-edit</button><button id="reelSong">♫ Choose song</button></div>
 <input type="file" id="reelUploadInput" accept="video/*,audio/*" multiple hidden><input type="file" id="reelMusic" accept="${songTypes}" hidden><div id="songIdentity" class="note"></div>
 <div id="reelStyles"><button data-style="pulse">Pulse<small>2s · beat cuts</small></button><button data-style="cinema">Cinema<small>4s · slow zoom</small></button><button data-style="story">Story<small>6s · dialogue</small></button></div>
 <label>Maximum length <select id="reelLen"><option>8</option><option>15</option><option>30</option><option>45</option><option>60</option></select> seconds</label>
 <label>Find moments about<input id="reelTopic" class="wide" maxlength="140" placeholder="Mountains, sunsets, architecture…"></label>
 <label>Opening text<input id="reelHook" class="wide" maxlength="72" placeholder="Keep the original captions"></label>
 <label><input type="checkbox" id="reelAI"> Match with CLIP · optional model download</label>
 <p class="note">Local ranking uses visual detail, changes and available captions. Add a transcript in Audio lab for speech. Word highlights use estimated timing.</p>
 <div id="songMix"><button id="songListen">▶ Lift</button><span id="songTempo">120 BPM</span><input type="range" min="0" max="100" aria-label="Song volume" id="songLevel"><output id="songValue"></output></div>
 <label><input type="checkbox" id="muteSource"> Mute camera audio</label>
 <button class="accent wide" id="makeReel">✦ Auto-edit & preview</button>
 <div role="status" id="reelStatus"></div><div id="reelStrip"></div>
 <div id="reelCommit" hidden><input type="range" id="reelSeek" min="0" step=".05" value="0" class="wide" aria-label="Preview position"><button class="accent" id="reelApply">Apply & play</button><button id="reelExport">Apply & export</button></div>
 </div></div>`)
 const root=$('reelRoom'),p=$('reelView').getContext('2d'),status=$('reelStatus')
 const active=()=>root.isConnected&&modal.open
 const level=$('songLevel'),listen=$('songListen'),hook=$('reelHook'),duration=$('reelLen'),topic=$('reelTopic')
 let style=/cinema/i.test(raw)?'cinema':/story|podcast|dialogue/i.test(raw)?'story':'pulse',plan=null,revision=0
 const song=new Audio();song.loop=true;song.preload='none'
 const stop=()=>{song.pause();listen.textContent='▶ Listen'}
 let applied=false
 modal.addEventListener('close',()=>{stop();song.removeAttribute('src');if(!applied&&!playing&&!recording)seek(pos)},{once:true})
 listen.onclick=async()=>{if(!song.paused)return stop();try{song.currentTime=bed?.offset||0;await song.play();listen.textContent='Ⅱ Pause'}catch{status.textContent='Unable to play song.'}}
 duration.value=raw.match(/\b(8|15|30|45|60)\s*[- ]?s/i)?.[1]||$('quickLength').value
 topic.value=raw.match(/(?:about|featuring|showing)\s+(.+)/i)?.[1]?.slice(0,140)||''
 hook.value=demo?'Beyond the ridge':''
 const updateMusic=()=>{
  stop();song.src=bed?.track.src||'lift.mp3'
  $('songIdentity').textContent=bed?.name||'Lift · built-in song'
  $('songTempo').textContent=bed?(bed.bpm?'≈ '+bed.bpm+' BPM':'Custom'):'120 BPM'
  level.value=/no music|without music|silent/i.test(raw)?0:Math.round(100*(bed?mixLevel:cuts[0].reelMix??(demo?.65:.22)))
  volume()
 }
 $('reelSong').onclick=()=>$('reelMusic').click()
 $('reelMusic').onchange=async e=>{
  const input=e.target,file=input.files[0];input.value='';if(!file)return
  stop();status.textContent='Reading your song…'
  try{await setSoundtrack(file,active);if(active()){updateMusic();choose()}}catch(e){status.textContent=e.message}
 }
 $('reelImport').onclick=()=>{
  $('quickLength').value=duration.value;$('songOnly').checked=$('muteSource').checked
  if(bed)bed.gain.gain.value=mixLevel=+level.value/100
  const config={kind:'one',style,topic:topic.value.trim(),hook:hook.value.trim()==='Beyond the ridge'&&demo?'':hook.value.trim(),mix:+level.value/100,ai:$('reelAI').checked}
  const input=$('reelUploadInput')
  input.onchange=()=>{const list=Array.from(input.files);if(!list.length)return;applied=true;stop();modal.close();importMedia(list,true,config)}
  input.click()
 }
 function volume(){song.volume=level.value/100;$('songValue').textContent=level.value==='0'?'Off':level.value+'%'}
 level.oninput=volume;updateMusic()
 async function preview(time=0){
  const tick=++revision
  const list=plan?.clips||cuts
  let i=0,t=time
  while(i<list.length-1&&t>=lengthOf(list[i]))t-=lengthOf(list[i++])
  const c=list[i],a=pool[c.id],over=pool[c.overlay],s=c.a+t*c.rate
  try{
   await Promise.all([stillAt(a.v,s),stillAt(over?.bv,c.offset+t)])
   if(!active()||revision!==tick)return
   paintFrame(c,t,360,640,p)
   const cue=c.text?null:a.cues.find(q=>q.a<=s&&q.b>s)
   const title=!plan&&hook.value.trim()
   reelText(p,{...c,reelStyle:style},t,360,640,title||c.text||cue?.text,title?null:cue)
  }catch(e){if(active()&&revision===tick)status.textContent=e.message}
 }
 const choose=()=>{
  for(const b of root.querySelectorAll('[data-style]'))b.setAttribute('aria-pressed',String(b.dataset.style===style))
  plan=null;$('reelCommit').hidden=true;$('reelStrip').replaceChildren()
  status.textContent='Source '+d.toFixed(1)+' s · browser export keeps music and animated captions.'
  preview()
 }
 root.querySelectorAll('[data-style]').forEach(b=>b.onclick=()=>{style=b.dataset.style;choose()})
 for(const field of [duration,topic,hook,$('reelAI')])field.oninput=choose
 choose()
 const scrubber=$('reelSeek')
 scrubber.oninput=()=>preview(+scrubber.value)
 $('makeReel').onclick=async()=>{
  stop();const controls=root.querySelectorAll('input,select,button')
  const blocked=Array.from(controls).filter(c=>!c.disabled)
  blocked.forEach(c=>c.disabled=true)
  try{
   await analyzeSources(cuts,active,t=>status.textContent=t)
   if(!active())return
   const samples=await reelSamples(cuts,style,topic.value.trim(),$('reelAI').checked,t=>status.textContent=t,active)
   if(!active())return
   plan=reelPlan(cuts,samples,{style,hook:hook.value.trim(),seconds:+duration.value,mix:+level.value/100})
   const seconds=span(plan.clips)
   status.textContent=seconds.toFixed(1)+' s · '+plan.shots.length+' shots · '+($('reelAI').checked?'CLIP':'Local')+' · tap a source time to preview'
   scrubber.max=Math.max(0,seconds-.05);scrubber.value=0
   const strip=$('reelStrip');strip.replaceChildren()
   let at=0
   for(const shot of plan.shots){
    const b=document.createElement('button'),start=at
    b.textContent=stamp(shot.at);b.title=shot.text||'Source '+stamp(shot.at)
    b.onclick=()=>{scrubber.value=start;preview(start)}
    strip.append(b);at+=shot.len
   }
   $('reelCommit').hidden=false;await preview()
  }catch(e){status.textContent=e.message}
  finally{blocked.forEach(c=>c.disabled=false)}
 }
 function apply(playNow){
  if(!plan||!active())return
  if(bed)bed.gain.gain.value=mixLevel=+level.value/100
  const clips=plan.clips.map(c=>({...c,reelMix:bed?0:+level.value/100,vol:$('muteSource').checked?0:c.vol}))
  applied=true;stop();modal.close();if(original)compareGrade()
  edit(()=>{cuts=clips;ratio.selectedIndex=1},0);aspect()
  msg('Magic Reel · '+total().toFixed(1)+' s · '+style+' · '+(bed?.name||(hasLift()?'Lift':'music off'))+'. Undo restores your edit.')
  if(playNow)toggle();else exportsMenu()
 }
 $('reelApply').onclick=()=>apply(true);$('reelExport').onclick=()=>apply(false)
}
