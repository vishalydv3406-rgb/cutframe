const $=s=>document.getElementById(s),g=view.getContext('2d'),clone=structuredClone.bind(window)
let pool=[],cuts=[],past=[],future=[],idx=0,pos=0,playing=false,run=0,mag=1,demo=true,ctx,bus,recording=false,drag,importing=false
const lengthOf=c=>(c.b-c.a)/c.rate,start=i=>cuts.slice(0,i).reduce((t,c)=>t+lengthOf(c),0),total=()=>start(cuts.length)
const stamp=t=>[Math.floor(t/60),Math.floor(t%60)].map(n=>String(n).padStart(2,'0')).join(':')
const msg=s=>$('log').textContent=s,clip=id=>({id,a:0,b:pool[id].duration,rate:1,vol:1,text:'',overlay:null,offset:0})
function thumb(a){
 let c=document.createElement('canvas');c.width=240;c.height=135
 c.getContext('2d').drawImage(a.art||a.v,0,0,240,135);a.pic=c.toDataURL('image/jpeg')
}
pool=['First light','Ridgeline','Dusk','Sun valley','Pine forest','Afterglow'].map((name,id)=>{
 let a={name,id,duration:[7,5,8,6,7,5][id],art:landscape(id),cues:[]};thumb(a);return a
})
cuts=pool.map(a=>clip(a.id));cuts[1].overlay=4;cuts[3].overlay=5
;['','Beyond the ridge','The light shifts','One last climb','Among the pines','Until tomorrow'].forEach((s,i)=>cuts[i].text=s)
function binView(){
 bin.replaceChildren();$('count').textContent=pool.length
 for(let a of pool){
 let box=document.createElement('div');box.className='asset'
 box.innerHTML='<img alt=""><span></span><button style="left:3px" title="Append">+</button><button style="right:3px" title="Overlay selected clip">B-roll</button>'
 box.querySelector('img').src=a.pic;box.querySelector('span').textContent=stamp(a.duration)
 box.append(a.name);box.title=a.name
 box.querySelector('button').onclick=()=>edit(()=>cuts.push(clip(a.id)),cuts.length)
 box.lastElementChild.onclick=()=>edit(()=>{cuts[idx].overlay=a.id;cuts[idx].offset=0})
 bin.append(box)
 }
}
function draw(){
 let c=cuts[idx],t=Math.max(0,pos-start(idx)),a=pool[c.id],over=pool[c.overlay],w=view.width,h=view.height
 paintFrame(c,t,w,h);paintLogo(w,h)
 if(playing&&ctx&&(bed||liftGain)){
  const amp=reelEnvelope(c,t,pos,total())
  const gain=bed?.gain||liftGain
  if(gain)gain.gain.setTargetAtTime(amp*(bed?mixLevel:reelLevel(c)),ctx.currentTime,.055)
 }
 const cue=c.text||c.hideCaptions?null:a.cues.find(q=>q.a<=c.a+t*c.rate&&q.b>c.a+t*c.rate)
 let line=c.text||cue?.text
 if(line&&c.reelStyle&&(!original||recording))reelText(g,c,t,w,h,line,cue)
 else if(line){g.font='bold '+Math.round(Math.min(w,h)*.047)+'px Arial';g.textAlign='center';let lines=[''],lh=Math.min(w,h)*.066
 for(let word of line.split(/\s+/)){let i=lines.length-1;if(lines[i]&&g.measureText(lines[i]+' '+word).width>w*.82)lines.push(word);else lines[i]=(lines[i]+' '+word).trim()}
 lines.forEach((line,i)=>{let width=Math.min(w*.9,g.measureText(line).width+38),y=h*.87-(lines.length-i-1)*lh;g.fillStyle='#000b';g.fillRect((w-width)/2,y-lh*.8,width,lh);g.fillStyle='white';g.fillText(line,w/2,y,width-20)})}
 $('scrub').value=pos/total()*10000
 if(recording)$('stop').textContent='Cancel export · '+Math.floor(pos/total()*100)+'%'
 $('time').textContent=stamp(pos)+' / '+stamp(total());$('needle').style.left=pos/total()*100+'%'
}
function halt(){
 stopLift();bed?.track.pause();playing=false;run++;play.textContent='▶︎'
 for(let a of pool){a.v?.pause();a.bv?.pause()}
}
function seek(t,light=false){
 let last=idx;halt();pos=Math.min(total(),Math.max(0,t));idx=0
 let boundary=0;while(idx<cuts.length-1&&boundary+lengthOf(cuts[idx])<=pos+.00001){boundary+=lengthOf(cuts[idx]);idx++}
 let c=cuts[idx],a=pool[c.id],o=pool[c.overlay],dt=pos-start(idx)
 if(a.v){a.v.currentTime=Math.min(c.b,c.a+dt*c.rate);if(o)o.bv.currentTime=Math.min(o.duration,dt+c.offset)}
 if(!light||last!==idx)render();draw()
}
async function wakeAudio(){
 if(ctx.state==='running')return
 let timer
 try{await Promise.race([ctx.resume(),new Promise((_,fail)=>{timer=setTimeout(()=>fail(Error('Click Play to enable browser audio, then retry.')),4000)})])}
 finally{clearTimeout(timer)}
}
async function toggle(rec=null){
 if(playing)return halt()
 if(pos>=total()-.02)seek(0)
 let activeMs=0,token=++run;playing=true;play.textContent='Ⅱ'
 try{
 if(hasLift())await prepareLift();else if(ctx)await wakeAudio()
 while(token===run){
 let c=cuts[idx],v=pool[c.id].v,b=pool[c.overlay]?.bv,base=start(idx),offset=pos-base
 if(v){
 v.playbackRate=c.rate;pool[c.id].gain.gain.value=c.vol
 if(Math.abs(v.currentTime-c.a-offset*c.rate)>.002)v.currentTime=c.a+offset*c.rate
 if(b&&offset+c.offset<b.duration){b.currentTime=offset+c.offset;await b.play()}
 if(token!==run)break
 await v.play()
 }
 if(token!==run)break
 if(bed)await syncBed(pos)
 if(token!==run)break
 syncLift(c,pos)
 let begin=performance.now()
 if(rec?.state==='inactive'){rec.start(1000);rec.didStart=true}
 else if(rec?.state==='paused')rec.resume()
 // Compare the running recorder clock with cumulative cut boundaries.
 // Exclude time spent paused while the next source seeks and decodes.
 const deadline=begin+1000*start(idx+1)-activeMs
 while(token===run){
 if(rec&&performance.now()>=deadline)break
 let elapsed=v?(v.currentTime-c.a)/c.rate:offset+(performance.now()-begin)/1000
 pos=base+Math.max(0,Math.min(lengthOf(c),elapsed));draw()
 if(elapsed>=lengthOf(c)-.006||v?.ended||rec&&performance.now()>=deadline)break
 await new Promise(requestAnimationFrame)
 }
 if(token!==run)break
 if(rec?.state==="recording"){
  activeMs+=performance.now()-begin
  if(idx<cuts.length-1)rec.pause()
  else rec.stop()
 }
 v?.pause();b?.pause();pos=start(idx+1)
 if(idx===cuts.length-1){halt();if(!rec)draw();break}
 idx++;if(!recording){
 let blocks=tracks.querySelectorAll('.lane:nth-child(2) .block')
 blocks[idx-1]?.classList.remove('selected');blocks[idx]?.classList.add('selected')
 info.textContent=pool[cuts[idx].id].name
 }
 }
 }catch(e){if(token===run){halt();msg(e.message)}}
}
function render(){
 if($('autoResult'))$('autoResult').hidden=true
 undo.disabled=!past.length;redo.disabled=!future.length
 $('status').textContent=cuts.length+(cuts.length===1?' clip　·　':' clips　·　')+total().toFixed(2)+' s　·　'+view.width+' × '+view.height
 let a=pool[cuts[idx].id];info.textContent=a.name+' · '+a.cues.length+' cues'
 tracks.style.width=mag*100+'%';tracks.innerHTML='<div id="scale"></div><div id="needle"></div>'
 for(let i=0;i<=8;i++){let l=document.createElement('span');l.textContent=stamp(total()*i/8);$('scale').append(l)}
 $('scale').onclick=e=>seek((e.clientX-tracks.getBoundingClientRect().left)/tracks.clientWidth*total())
 if(typeof pins==="function")pins()
 const fullDuration=total()
 if(cuts[0]?.autoSummary){renderAutoTabs();$('autoResult').hidden=false;$('autoSummary').textContent=total().toFixed(1)+' s · '+cuts.length+' clips · '+(bed?.name||(hasLift()?'Lift':'original audio'))}
 if(delivery(cuts))$('status').textContent+=' · Master + 3 Shorts'
 for(let j=0;j<4;j++){
 let lane=document.createElement('div');lane.className='lane';tracks.insertBefore(lane,$('needle'))
 cuts.forEach((c,i)=>{
 let d=document.createElement('div'),a=pool[c.id],o=pool[c.overlay]
 d.className='block '+['',o?'':'empty',c.vol?'sound':'empty',c.text||a.cues.length?'sub':'empty'][j]+(i===idx&&!j?' selected':'')
 d.style.width=100*lengthOf(c)/fullDuration+'%'
 if(!j)d.style.backgroundImage='linear-gradient(#0009,transparent),url('+a.pic+')'
 d.textContent=[a.name+(c.rate!==1?' ×'+c.rate:''),o?.name||'＋',(bed?'♫ '+bed.name+' · ':reelLevel(c)?'♫ Lift · ':'')+(c.vol?(demo?'Demo':'Audio ×'+c.vol):'Camera muted'),c.text||(a.cues.length?'SRT':'＋')][j]
 if(j===2&&!recording)waveform(d,c)
 d.title=d.textContent;d.onclick=e=>{
 let t=(e.clientX-tracks.getBoundingClientRect().left)/tracks.clientWidth*total()
 seek(Math.max(start(i),Math.min(t,start(i+1)-.001)))
 if(j===1)inspect();if(j===2)edit(()=>c.vol=c.vol?0:1);if(j===3)caption()
 }
 d.draggable=true;d.ondragstart=e=>{drag=i;e.dataTransfer.setData('text/plain',i)};d.ondragover=e=>e.preventDefault()
 d.ondrop=e=>{e.preventDefault();if(Number.isInteger(drag))edit(()=>cuts.splice(i,0,...cuts.splice(drag,1)),i);drag=null}
 d.ondragend=()=>drag=null;lane.append(d)
 })
 }
}
function edit(fn,i=idx){
 halt();past.push({clips:clone(cuts),format:ratio.selectedIndex});if(past.length>60)past.shift();future=[];fn();seek(start(Math.max(0,Math.min(i,cuts.length-1))));autosave()
}
function historyStep(from,to){if(from.length){to.push({clips:clone(cuts),format:ratio.selectedIndex});const prev=from.pop();cuts=prev.clips;ratio.selectedIndex=prev.format;seek(0);aspect();autosave();msg('Timeline restored · '+total().toFixed(2)+' seconds')}}
function slice(c,t,d){return {...c,a:c.a+t*c.rate,b:Math.min(c.b,c.a+(t+d)*c.rate),offset:c.offset+t}}
function split(){
 let c=cuts[idx],t=pos-start(idx),d=lengthOf(c)
 if(Math.min(t,d-t)<.05)return msg('Move the playhead inside a clip to split it.')
 edit(()=>cuts.splice(idx,1,slice(c,0,t),slice(c,t,d-t)),idx+1)
}
function move(n){if(cuts[idx+n])edit(()=>cuts.splice(idx+n,0,...cuts.splice(idx,1)),idx+n)}
function removeClip(){if(cuts.length>1)edit(()=>cuts.splice(idx,1));else msg('Keep at least one clip on the timeline.')}
function zoom(n){mag=Math.min(15,Math.max(1,mag+n));level.textContent=mag*100+'%';render();draw()}
function aspect(){let i=ratio.selectedIndex;view.width=[1280,720,720][i];view.height=[720,1280,720][i];view.style.aspectRatio=view.width+'/'+view.height;render();draw()}
function screenView(){view.requestFullscreen()}
function popup(html){halt();modal.innerHTML='<button style="float:right" onclick="modal.close()">✕</button>'+html;modal.showModal()}
function caption(){let s=prompt('Caption for this clip. Clear to use SRT.',cuts[idx].text);if(s!==null)edit(()=>cuts[idx].text=s)}
function inspect(){
 let c=cuts[idx];popup('<h3>Clip settings</h3><div id="fields"></div>B-roll <select id="overlay"><option value="">None</option></select><p><button class="accent" id="apply">Apply</button></p>')
 for(let [k,l] of Object.entries({a:'Source in (seconds)',b:'Source out (seconds)',rate:'Speed (0.25–4)',vol:'Volume (0–2)',offset:'B-roll start (seconds)'}))fields.insertAdjacentHTML('beforeend','<label>'+l+'<input class="wide" type="number" step="any" id="f'+k+'" value="'+c[k]+'"></label><br>')
 pool.forEach(a=>overlay.add(new Option(a.name,a.id,false,c.overlay===a.id)))
 $('apply').onclick=()=>{
 let n={...c,overlay:overlay.value===''?null:+overlay.value}
 for(let k of ['a','b','rate','vol','offset'])n[k]=$('f'+k).valueAsNumber
 if(!(n.a>=0&&n.b<=pool[n.id].duration+.0001&&n.b>n.a&&n.rate>=.25&&n.rate<=4&&n.vol>=0&&n.vol<=2&&n.offset>=0))return alert('Check clip limits. Source duration is '+pool[n.id].duration+' seconds.')
 modal.close();edit(()=>cuts[idx]=n)
 }
}
async function ingest(list,replace=false,expected=null){
 if(importing||recording)return
 importing=true;halt();let added=[];$('app').inert=true
 try{
 ctx??=new AudioContext();bus??=ctx.createMediaStreamDestination()
 for(let file of list){
 let v=document.createElement('video');v.src=URL.createObjectURL(file);v.playsInline=true
 msg('Opening '+file.name)
 try{await readVideo(v)
 if(!Number.isFinite(v.duration)||!v.videoWidth)throw Error()
 let bv=v.cloneNode();bv.muted=true;let gain=ctx.createGain();ctx.createMediaElementSource(v).connect(gain);gain.connect(ctx.destination);gain.connect(bus)
 let a={file,silent:await videoOnly(file),name:file.name,duration:v.duration,v,bv,gain,cues:[],id:(demo||replace?0:pool.length)+added.length}
 v.onseeked=bv.onseeked=()=>{if(!playing&&pool.includes(a))draw()};thumb(a);added.push(a)
 }catch{URL.revokeObjectURL(v.src);alert('Cannot read '+file.name+'. Try H.264 MP4.')}
 }
 if(!added.length||replace&&added.length!==list.length){added.forEach(release);return false}
 if(expected){
  try{validateProject(expected,added,false)}
  catch{added.forEach(release);throw Error('Video metadata does not match this archive.')}
 }
 if(demo||replace){resetAutoVersions();if(replace)clearLayers();pool.forEach(release);remember=false;versions=[];lastSaved="";projectId=projectName="";$("session").textContent="Local session";cuts=[];pool=[];past=[];future=[];demo=false;mode.textContent='Local footage';$('title').textContent='My edit';hint.textContent='Hover to append or overlay footage. Save your timeline from Project before closing.'}
 pool.push(...added);binView()
 let append=()=>added.forEach(a=>cuts.push(clip(a.id)))
 if(cuts.length)edit(append,cuts.length);else{append();seek(0)}
 msg('Imported '+added.length+(added.length===1?' video':' videos')+'. Load an SRT to edit by spoken phrases or remove pauses.')
 if(!replace)await keepFiles();return true
 }finally{importing=false;files.value='';$('app').inert=false}
}
files.onchange=()=>importMedia([...files.files])
$('autoFiles').onchange=e=>{const list=[...e.target.files];e.target.value='';importMedia(list,true)}
library.ondragover=e=>e.preventDefault()
library.ondrop=e=>{e.preventDefault();importMedia([...e.dataTransfer.files],true)}
srt.onchange=async()=>{
 let a=pool[cuts[idx].id],raw=await srt.files[0].text(),sec=s=>s.replace(',','.').split(':').reduce((n,x)=>n*60+Number(x),0)
 let cues=raw.trim().split(/\r?\n\s*\r?\n/).flatMap(p=>{
 let m=p.match(/([\d:,.]+) --> ([\d:,.]+).*\n([\s\S]+)/)
 return m&&sec(m[2])>sec(m[1])?[{a:sec(m[1]),b:sec(m[2]),text:m[3].replace(/\s+/g,' ').trim()}]:[]
 })
 if(cues.length){a.cues=cues;autosave()}
 srt.value='';render();draw();msg(cues.length+' timed captions read. Try “remove pauses” or “remove repeated takes”.')
}
function range(list,begin,end){
 let t=0,out=[]
 for(let c of list){let d=lengthOf(c),a=Math.max(t,begin),b=Math.min(end,t+d);if(b-a>.001)out.push(slice(c,a-t,b-a));t+=d}
 return out
}
function spoken(list,dedupe){
 let seen=new Set(),out=[]
 for(let c of list){
 let cues=pool[c.id].cues;if(!cues.length){out.push(c);continue}
 let last=c.a
 for(let q of cues){
 let a=Math.max(last,q.a-.07),b=Math.min(c.b,q.b+.1),key=q.text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()
 if(b-a<.06||dedupe&&seen.has(key))continue
 last=b;seen.add(key);out.push(slice(c,(a-c.a)/c.rate,(b-a)/c.rate))
 }
 }
 return out
}
async function highlights(list,target,windowSize=4){
 let samples=[],step=Math.max(windowSize,total()/180),base=0
 let tiny=document.createElement('canvas');tiny.width=24;tiny.height=14;let p=tiny.getContext('2d',{willReadFrequently:true})
 for(let c of list){
 let a=pool[c.id],v=a.bv,prev
 for(let t=0;t<lengthOf(c);t+=step){
 const evidence=a.indexed?.scenes
 let score=0
 if(evidence?.length){
  const time=c.a+t*c.rate
  const hit=evidence.filter(x=>x.t>=time&&x.t<time+step*c.rate)
  score=hit.reduce((n,x)=>Math.max(n,x.change*.35+x.contrast*.45),0)
 }else{
 if(v){msg('Sampling scenes · '+Math.round(100*(base+t)/total())+'%')
 if(v.readyState<2||Math.abs(v.currentTime-c.a-t*c.rate)>.001)await new Promise(ok=>{let timer=setTimeout(ok,1500);v.onseeked=()=>{clearTimeout(timer);ok()};v.currentTime=c.a+t*c.rate})
 p.drawImage(v,0,0,24,14)
 }else p.drawImage(a.art,0,0,24,14)
 let d=p.getImageData(0,0,24,14).data,sum=0
 for(let i=4;i<d.length;i+=4)sum+=Math.abs(d[i]-d[i-4])+(prev?Math.abs(d[i]-prev[i])*.45:0)
 prev=d;score=sum/336
 }
 let sub=a.cues.filter(q=>q.a<Math.min(c.b,c.a+(t+step)*c.rate)&&q.b>c.a+t*c.rate).map(q=>q.text).join(' ')
 samples.push({t:base+t,d:Math.min(step,lengthOf(c)-t),score:score+Math.min(45,sub.length*.5),sub})
 }
 if(v)v.onseeked=()=>{if(!playing&&pool.includes(a))draw()}
 base+=lengthOf(c)
 }
 let chosen=await new Promise((ok,no)=>{
 let worker=new Worker('rank.js');worker.onmessage=e=>{ok(e.data);worker.terminate()};worker.onerror=()=>no(Error('Scene worker unavailable'));worker.postMessage({samples,target})
 })
 return chosen.flatMap(s=>range(list,s.t,s.t+s.d))
}
ask.onsubmit=e=>{e.preventDefault();plan(promptBox.value)}
for(let label of ['Faster hook','15-second cut','Add B-roll','Remove pauses','Normalize audio','Remove repeats']){
 let b=document.createElement('button');b.className='chip';b.textContent=label;b.onclick=()=>{promptBox.value=label;plan(label)};chips.append(b)
}
function save(blob,name){
 let a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
function validateProject(p,pool,demo){
 if(p.demo!==demo||p.media.length!==pool.length||p.media.some((a,i)=>!Number.isFinite(a.duration)||a.name!==pool[i].name||Math.abs(a.duration-pool[i].duration)>.1||!Array.isArray(a.cues)||a.cues.some(q=>typeof q.text!=='string'||!Number.isFinite(q.a)||!Number.isFinite(q.b)||q.b<=q.a||q.a<0))||!Array.isArray(p.cuts)||!p.cuts.length||![0,1,2].includes(p.ratio)||p.cuts.some(c=>!Number.isInteger(c.id)||!pool[c.id]||![c.a,c.b,c.rate,c.vol,c.offset].every(Number.isFinite)||c.a<0||c.b<=c.a||c.b>pool[c.id].duration+.001||c.rate<.25||c.rate>4||c.vol<0||c.vol>2||c.offset<0||typeof c.text!=='string'||c.overlay!==null&&(!Number.isInteger(c.overlay)||!pool[c.overlay])))throw Error()
}
function restore(p,key=''){
 validateProject(p,pool,demo)
 modal.close();halt();resetAutoVersions();clearLayers();versions=[];lastSaved="";remember=false;projectId=key;projectName=typeof p.name==='string'&&p.name?p.name:'My edit'
 $('title').textContent=projectName;$('session').textContent=key?'✓ Saved locally':'Local session'
 p.media.forEach((a,i)=>pool[i].cues=a.cues);ratio.selectedIndex=p.ratio
 past=[];future=[];cuts=p.cuts;seek(0);aspect();msg('Restored '+projectName)
}
function project(){
 popup('<h3>Project</h3>Save edit decisions and captions locally. Original video files stay separate. To restore, import the same sources in the same order first.<p><button id="saveJson">Save timeline</button><button onclick="loadJson.click()">Restore timeline</button><input id="loadJson" type="file" accept=".json" hidden></p><a href="https://github.com/vishalydv3406-rgb/cutframe" target="_blank" rel="noopener">FFmpeg + Whisper guide ↗</a>')
 saveJson.onclick=()=>save(new Blob([JSON.stringify(snapshot())]),'project.cut.json')
 loadJson.onchange=async()=>{try{
 let p=JSON.parse(await loadJson.files[0].text())
 restore(p)
 }catch{alert('Invalid project or missing sources. Import the same videos in order.')}}
}
function exportsMenu(){
 const mp4=window.MediaRecorder?.isTypeSupported('video/mp4')
 const webm=window.MediaRecorder?.isTypeSupported('video/webm')
 if(!mp4&&!webm)return popup('<h3>Video export</h3>This browser cannot record in MP4 or WebM. Try desktop Chrome or use the offline renderer. <button onclick="cloudPanel()">Cloud MP4</button> <button onclick="captionsFile()">Export SRT</button><button onclick="queuePanel()">Local queue</button>')
 popup('<h3>Export video</h3><p><button class="accent" onclick="preciseRender()">Frame-by-frame WebM</button><button onclick="cloudPanel()">Cloud MP4</button></p><p class="note">Browser exports include your song and animated captions. Use browser export for music. Cloud and local FFmpeg use standard captions. Frame export uses the current canvas size and explicit timestamps. Up to 120 s, master only. Speed changes shift pitch. Cloud rendering is optional.</p>Record in real time. Keep this tab visible. For long projects, use Projects → Import / export JSON and render offline with FFmpeg.<p><select aria-label="Resolution" id="resolution"><option value="1">720p</option><option value="1.5">1080p</option></select><select aria-label="File format" id="format">'+(webm?'<option>WebM</option>':'')+''+(mp4?'<option>MP4</option>':'')+'</select></p><p><button onclick="captionsFile()">Export SRT</button><button onclick="queuePanel()">Local queue</button><button class="accent" onclick="record()">'+(delivery(cuts)?'Render master + 3 Shorts':'Render video')+'</button><button onclick="recoveryPanel()">Split between devices</button><button onclick="record(true)">3 vertical Shorts</button></p><small>Shorts rank candidate starts within each third using captions, indexed scenes and cuts. Up to 30 seconds per excerpt.</small>')
}
async function record(shorts=false,quickFormat=null,preferredMime=null){
 let scale=quickFormat?1:+$('resolution').value,ext=quickFormat||$('format').value.toLowerCase(),previous=pos
 modal.close();let tokenBefore=run,old=cuts,r=ratio.selectedIndex,t=total(),results=[],expected=[]
 recording=true;$('app').inert=true;$('stop').hidden=false
 try{
 if(hasLift())await prepareLift();else if(ctx)await wakeAudio()
 if(run!==tokenBefore)return
 const bundle=!shorts&&delivery(old),excerpts=discoverShorts(old)
 if(shorts||bundle){if(excerpts.length!==3)throw Error('Footage too short for three Shorts.')}
 if(shorts)ratio.selectedIndex=1
 aspect();view.width*=scale;view.height*=scale
 for(let i=0;i<(bundle?4:shorts?3:1);i++){
 const part=bundle?i-1:shorts?i:-1
 if(part>=0){
  if(bundle&&part===0){ratio.selectedIndex=1;view.width=720*scale;view.height=1280*scale;view.style.aspectRatio='9/16'}
  cuts=range(old,excerpts[part].start,excerpts[part].end)
 }
 if(!cuts.length)break
 seek(0)
 let stream=view.captureStream(30);if(bus&&(bed||hasLift()||cuts.some(c=>!pool[c.id].silent&&!pool[c.id].art&&c.vol)))stream.addTrack(bus.stream.getAudioTracks()[0])
 let rec=new MediaRecorder(stream,{mimeType:preferredMime||'video/'+ext,videoBitsPerSecond:4500000*scale*scale}),parts=[]
 rec.ondataavailable=e=>parts.push(e.data)
 let done=new Promise(ok=>rec.onstop=ok)
 try{
  await toggle(rec)
  if(rec.state!=='inactive'){rec.stop();await done}
  else if(rec.didStart)await done
 }finally{stream.getVideoTracks()[0].stop()}
 if(pos<total()-.03)break
 let file=new Blob(parts,{type:rec.mimeType});if(!file.size)throw Error('No frames received. Keep the tab active.');results.push(file);expected.push(total())
 }
 }catch(e){msg('Export failed · '+e.message)}
 finally{halt();recording=false;$('app').inert=false;$('stop').hidden=true;ratio.selectedIndex=r;cuts=old;seek(previous);aspect();render();draw()}
 if(quickFormat)return results[0]
 if(results.length){popup('<h3>Browser recording</h3><small>Review playback before publishing. Use the local FFmpeg queue for tighter timing.</small><button id="safeRecording">Encrypt videos</button>');$('safeRecording').onclick=()=>mediaSafe(results.map((v,i)=>[shorts?'Short '+(i+1):i?'Short '+i:'Master',ext,()=>v]));results.forEach((b,i)=>{let el=document.createElement('button');el.textContent='Save '+(shorts?'Short '+(i+1):i?'Short '+i:'master')+' · '+(b.size<1e6?Math.ceil(b.size/1000)+' KB':(b.size/1e6).toFixed(1)+' MB');el.onclick=()=>save(b,'cutframe-'+(i+1)+'.'+ext);modal.append(el);checkRecording(b,expected[i],el)})}
 return results[0]
}
document.onkeydown=e=>{
 if($('instant')&&!$('instant').hidden||modal.open||$('app').hidden||$('app').inert||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return
 if(e.code==='Space'){e.preventDefault();toggle()}
 if(e.ctrlKey||e.metaKey){
  if(e.key.toLowerCase()==='z'){e.preventDefault();(e.shiftKey?redo:undo).click()}
  if(e.key.toLowerCase()==='s'){e.preventDefault();projects()}
  return
 }
 if(e.key==='s')split()
 if(e.key==='i')trim('in')
 if(e.key==='o')trim('out')
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();seek(pos+(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?1:1/30))}
 
 
}

async function checkRecording(file,expected,button){
 const result=document.createElement('p'),probe=document.createElement('video')
 result.className='note';result.textContent='Checking recorded duration…';modal.append(result)
 probe.muted=true;probe.src=URL.createObjectURL(file)
 try{
  await readVideo(probe)
  let drift=Math.abs(probe.duration-expected)
  result.textContent='Timeline '+expected.toFixed(2)+' s · recorded '+probe.duration.toFixed(2)+' s'
  if(probe.duration<expected*.9||drift>Math.max(.15,expected*.005)){
   button.textContent=button.textContent.replace('Save ','Save timing mismatch · ')
   if(probe.duration<expected*.5){
    button.disabled=true;button.textContent='Incomplete recording · retry'
    result.style.color='#ffaf9e';result.textContent+=' · Less than half the timeline was captured. Retry with this tab in front or use local FFmpeg.'
    return
   }
   result.style.color='#fbbf24';result.textContent+=' · Timing differs by '+drift.toFixed(2)+' s. Try 720p, close other tabs or render locally.'
  }
 }catch{result.textContent='Could not verify recording. Check playback or use FFmpeg.'}
 finally{URL.revokeObjectURL(probe.src);probe.removeAttribute('src');probe.load()}
}
