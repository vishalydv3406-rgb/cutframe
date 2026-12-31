const defaults={brightness:100,contrast:100,saturation:100,sepia:0,blur:0,zoom:100,endZoom:100,turn:0,opacity:100,fade:0,pip:0,x:0,y:0}
const ranges={brightness:[10,200],contrast:[0,200],saturation:[0,220],sepia:[0,100],blur:[0,15],zoom:[50,250],endZoom:[50,250],turn:[-180,180],opacity:[0,100],fade:[0,3,.1],pip:[0,80],x:[-50,50],y:[-50,50]}
const looks={Cinema:{contrast:124,saturation:81,brightness:94},Mono:{saturation:0,contrast:130},Warm:{saturation:125,sepia:23,brightness:107},Push:{endZoom:119},Reset:{}}
let original=false,safe=false,fxDraft=null,heroFrame,clipboardClip
function settings(c){
 let f={...defaults}
 for(let k in defaults){
  const n=c.fx?.[k],[min,max]=ranges[k]
  if(Number.isFinite(n))f[k]=Math.min(max,Math.max(min,n))
 }
 return f
}
function paintFrame(c,t,w,h,g=view.getContext("2d")){
 const a=pool[c.id],o=pool[c.overlay],overlay=o&&t+c.offset<o.duration
 const f=original&&!recording?defaults:fxDraft||settings(c)
 const duration=lengthOf(c),u=Math.min(1,t/duration)
 const scale=(f.zoom+(f.endZoom-f.zoom)*u)/100
 function source(asset,broll,x,y,width,height){
  g.save();g.beginPath();g.rect(x,y,width,height);g.clip();g.translate(x,y)
  if(asset.art)scene(g,asset,broll?c.offset+t:c.a+t*c.rate,width,height)
  else{
   let v=broll?asset.bv:asset.v
   if(v.readyState>=2){
    let z=(width<height||broll&&f.pip?Math.max:Math.min)(width/v.videoWidth,height/v.videoHeight)
    let dx=v.videoWidth*z,dy=v.videoHeight*z
    if(c.fitFrame&&!broll&&width<height&&dx>width&&(!original||recording)){
     g.save();g.globalAlpha*=.35;g.filter='blur(16px)';g.drawImage(v,(width-dx)/2,-25,dx,height+50);g.restore()
     dy=width*v.videoHeight/v.videoWidth;dx=width
    }
    let left=(width-dx)/2
    if(c.continuous&&!broll&&!c.fitFrame&&dx>width&&(!original||recording)){
     const focus=focusAt(c,c.a+t*c.rate)
     if(Number.isFinite(focus))left=Math.min(0,Math.max(width-dx,width/2-focus*dx))
    }
    g.drawImage(v,left,(height-dy)/2,dx,dy)
   }
  }
  g.restore()
 }
 g.save();g.fillStyle='#080808';g.fillRect(0,0,w,h)
 g.globalAlpha=f.opacity/100*(f.fade?Math.max(0,Math.min(1,t/f.fade,(duration-t)/f.fade)):1)
 g.translate(w*(.5+f.x/100),h*(.5+f.y/100));g.rotate(f.turn*Math.PI/180);g.scale(scale,scale);g.translate(-w/2,-h/2)
 if(f.brightness!==100||f.contrast!==100||f.saturation!==100||f.sepia||f.blur)g.filter='brightness('+f.brightness+'%) contrast('+f.contrast+'%) saturate('+f.saturation+'%) sepia('+f.sepia+'%) blur('+f.blur*w/1280+'px)'
 if(!overlay||f.pip)source(a,false,0,0,w,h)
 if(overlay){
  let size=f.pip?w*f.pip/100:w
  source(o,true,f.pip?w*.96-size:0,f.pip?h*.055:0,size,f.pip?size*9/16:h)
 }
 g.restore()
 if(safe&&!recording){g.save();g.strokeStyle='#ffffff99';g.setLineDash([9,8]);g.lineWidth=2;g.strokeRect(w*.1,h*.1,w*.8,h*.8);g.restore()}
}
function compareGrade(){original=!original;$('compare').textContent=original?'Show edit':'Original';draw()}
function guides(){safe=!safe;draw()}
function applyLook(key){
 original=false;$('compare').textContent='Original'
 edit(()=>cuts[idx].fx={...looks[key]});msg(key+' applied to selected clip.')
}
function grade(){
 if(original)compareGrade()
 popup('<h3>Colour & motion</h3><div class="row" id="looks"></div><div id="controls"></div><small>Zoom interpolates from start to end. Fade uses seconds. PiP size applies to a B-roll overlay.</small><p><button id="cancelFX">Cancel</button><button class="accent" id="commitFX">Apply to clip</button></p>')
 fxDraft=settings(cuts[idx])
 function bind(){
  $('controls').replaceChildren()
  for(let [key,[min,max,step=1]] of Object.entries(ranges)){
   let l=document.createElement('label'),i=document.createElement('input'),out=document.createElement('output')
   l.append(({pip:'PiP size',endZoom:'End zoom',turn:'Rotation',zoom:'Start zoom'})[key]||key[0].toUpperCase()+key.slice(1),i,out)
   Object.assign(i,{type:'range',min,max,step,value:fxDraft[key]});out.value=i.value
   i.oninput=()=>{out.value=i.value;fxDraft[key]=+i.value;draw()};$('controls').append(l)
  }
  draw()
 }
 for(let name in looks){let b=document.createElement('button');b.textContent=name;b.onclick=()=>{fxDraft={...defaults,...looks[name]};bind()};$('looks').append(b)}
 bind();modal.addEventListener('close',()=>{fxDraft=null;draw()},{once:true})
 $('cancelFX').onclick=()=>modal.close()
 $('commitFX').onclick=()=>{let f=fxDraft;modal.close();edit(()=>cuts[idx].fx=f)}
}
function layout(name){
 document.body.dataset.layout=name;$('work').value=name
 try{localStorage.setItem('cf-layout',name)}catch{}
}
function welcome(){
 halt();$('app').hidden=true;$('hero').hidden=false;window.scrollTo(0,0)
 const a={art:landscape(0),id:0},c=$('film'),ctx=c.getContext('2d')
 function tick(now){
  if($('hero').hidden)return
  ctx.save();scene(ctx,a,now/1000,800,450);ctx.restore()
  ctx.save();ctx.beginPath();ctx.rect(0,0,8*$('wipe').value,450);ctx.clip();ctx.filter='grayscale(1)';scene(ctx,a,now/1000,800,450);ctx.restore()
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)heroFrame=requestAnimationFrame(tick)
 }
 $('wipe').oninput=()=>{cancelAnimationFrame(heroFrame);tick(performance.now())};tick(performance.now())
}
function enter(){cancelAnimationFrame(heroFrame);$('hero').hidden=true;$('app').hidden=false;window.scrollTo(0,0)}
$('trial').onsubmit=e=>{e.preventDefault();enter();promptBox.value=$('trial').querySelector('input').value;plan(promptBox.value)}
$('hero').ondragover=e=>e.preventDefault()
$('hero').ondrop=e=>{e.preventDefault();enter();importMedia([...e.dataTransfer.files],true)}
function addMarker(){
 let label=prompt('Marker name');if(!label?.trim())return
 let at=pos-start(idx)
 edit(()=>{let c=cuts[idx];c.marks=[...(c.marks||[]),{label:label.slice(0,100),source:c.a+at*c.rate}]})
 seek(start(idx)+at)
}
function points(){
 let out=[],at=0
 cuts.forEach((c,i)=>{
  for(let m of Array.isArray(c.marks)?c.marks:[]){
   if(m&&typeof m.label==='string'&&Number.isFinite(m.source)&&m.source>=c.a&&m.source<c.b)out.push({i,m,t:at+(m.source-c.a)/c.rate})
  }
  at+=lengthOf(c)
 })
 return out.sort((a,b)=>a.t-b.t)
}
function pins(){
 const scale=$('scale')
 for(let {m,t} of points()){
  let b=document.createElement('button');b.className='pin';b.title=m.label;b.style.left=100*t/total()+'%';b.onclick=e=>{e.stopPropagation();seek(t)};scale.append(b)
 }
}
function markers(){
 popup('<h3>Timeline markers</h3><button onclick="modal.close();addMarker()">＋ Mark playhead</button><p></p>')
 for(let {i,m,t} of points()){
  let r=document.createElement('div'),b=document.createElement('button'),x=document.createElement('button')
  b.textContent=stamp(t)+' · '+m.label;b.onclick=()=>{modal.close();seek(t)}
  x.textContent='Remove';x.onclick=()=>{modal.close();edit(()=>cuts[i].marks=cuts[i].marks.filter(q=>q!==m),i)}
  r.append(b,x);modal.append(r)
 }
}
function finalCheck(){
 popup('<h3>Final Check</h3><p class="note">Checks clip length, duplicate ranges, measured peaks, overlay coverage, resolution and caption length. Select a finding to inspect it.</p>')
 let n=0,seen=new Set(),at=0
 for(let c of cuts){
  let a=pool[c.id],key=[c.id,c.a,c.b].join('/'),t=at
  function flag(note){
   let b=document.createElement('button');b.textContent=stamp(t)+' · '+note;b.onclick=()=>{modal.close();seek(t)};modal.append(b);n++
  }
  if(seen.has(key))flag('Repeated source range · review duplicate')
  seen.add(key)
  if(lengthOf(c)<.2)flag('Very short cut · check flash frame')
  if(a.analysis?.max*c.vol>1)flag('Potential clipping · lower gain')
  if(a.v&&a.v.videoHeight<view.height)flag('Source below canvas height · check sharpness')
  if(c.overlay!==null&&pool[c.overlay].duration-c.offset<lengthOf(c))flag('B-roll ends early · check return to source')
  if(c.text.length>85||!c.text&&a.cues.some(q=>q.a<c.b&&q.b>c.a&&q.text.length>85))flag('Long caption · check wrapping')
  at+=lengthOf(c)
 }
 if(!n)modal.append('No flags from available checks. Review playback and audio before publishing.')
}
function magic(){
 popup('<h3>Magic Edit</h3><button class="accent" onclick="magicReels()">✦ Make a Short or Reel with music</button><p class="note">Create a rough cut using frame contrast, visual change and available captions. Review before applying.</p><label>Target seconds <input type="number" id="targetSec" min="0.1" step="0.1"></label><p><select id="pace" aria-label="Pacing"><option>Balanced</option><option>Fast</option><option>Cinematic</option></select></p><button class="accent" id="makeCut">Review rough cut</button>')
 $('targetSec').value=Math.min(480,Math.max(.1,Math.floor(total()/2)))
 $('makeCut').onclick=()=>{let s=+$('targetSec').value;if(!(s>=.1&&s<total()))return alert('Enter a positive duration shorter than the edit.');let pace=$('pace').value;modal.close();plan((pace==='Fast'?'Faster hook and ':'')+s+' seconds '+pace)}
}
function chapters(){
 let lines=timelineCues(),last=-60,chap=[]
 for(let q of lines)if(q.a-last>=45){last=q.a;chap.push(stamp(q.a)+' '+q.text.slice(0,70))}
 if(!chap.length)return alert('Add a transcript first.')
 save(new Blob([chap.join('\n')]),'chapters.txt')
}
function palette(){
 popup('<h3>Commands</h3><input id="query" class="wide" placeholder="Filter tools…" aria-label="Command search"><div id="commands"></div>')
 const commands={'Welcome & demo':welcome,'Import footage':()=>files.click(),'Colour & motion':grade,'Clip settings':inspect,'View markers':markers,'Final Check':finalCheck,'Magic Edit':magic,'Magic Reels':magicReels,'Audio lab':audioLab,'Transcript':transcript,'Export chapter suggestions':chapters,'Version history':showVersions,'Projects':projects,'Export':exportsMenu,'Toggle media panel (desktop)':()=>document.body.dataset.fold=document.body.dataset.fold==='true'?'false':'true','Switch theme':()=>{let t=document.body.dataset.theme;document.body.dataset.theme=t==='light'?'oled':t==='oled'?'dark':'light'},'Save current frame as PNG':()=>view.toBlob(blob=>save(blob,'frame.png'))}
 function show(){
  $('commands').replaceChildren()
  for(let [s,fn] of Object.entries(commands)){
   if(!s.toLowerCase().includes($('query').value.toLowerCase()))continue
   let b=document.createElement('button');b.textContent=s;b.onclick=()=>{modal.close();fn()};$('commands').append(b)
  }
 }
 $('query').oninput=show;$('query').onkeydown=e=>{if(e.key==='Enter')$('commands').firstChild?.click()};show();$('query').focus()
}
document.addEventListener('keydown',e=>{
 if($('instant')&&!$('instant').hidden||modal.open||$('app').inert||$('app').hidden||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return
 const map=e.ctrlKey||e.metaKey?{k:palette,e:exportsMenu,d:()=>edit(()=>cuts.splice(idx+1,0,clone(cuts[idx])),idx+1),c:()=>clipboardClip=clone(cuts[idx]),v:()=>clipboardClip&&edit(()=>cuts.splice(idx+1,0,clone(clipboardClip)),idx+1)}:{m:addMarker,k:halt,l:()=>!playing&&toggle(),j:()=>seek(pos-1),Delete:removeClip,'+':()=>zoom(.5),'-':()=>zoom(-.5)}
 if(Object.hasOwn(map,e.key)){e.preventDefault();map[e.key]()}
})
try{layout(localStorage.getItem('cf-layout')||'ai')}catch{layout('ai')}
binView();seek(0)
if(location.hash==='#welcome')welcome()
function textFile(ext){
 let rows=timelineCues()
 if(!rows.length)return alert('No captions on this timeline.')
 let t=ext==='json'?JSON.stringify(rows,null,2):ext==='txt'?rows.map(q=>q.text).join('\n'):'WEBVTT\n\n'+rows.map(q=>srtTime(q.a).replace(',','.')+' --> '+srtTime(q.b).replace(',','.')+'\n'+q.text).join('\n\n')
 save(new Blob([t]),'captions.'+ext)
}
if(location.hash==='#agent')demoPlan()

if(location.hash==='#reels'){enter();magicReels()}
