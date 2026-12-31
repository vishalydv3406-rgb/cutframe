// Pure timeline decisions. User text is parsed into known operations only.
function parseEdit(text){
 const q=text.toLowerCase().replace(/\beight\b/g,'8').replace(/\btwo\b/g,'2').replace(/\bthree\b/g,'3')
 const steps=[]
 const threshold=q.match(/(?:longer than|over|above)\s+(\d+(?:\.\d+)?)\s*(?:seconds?|s\b)/)
 const first=q.match(/(?:first|opening)\s+(?:(\d+):(\d{2})|(\d+(?:\.\d+)?)\s*[- ]?(?:seconds?|secs?|s\b))/)
 const match=q.replace(first?.[0]||'','').replace(threshold?.[0]||'','').match(/(\d+(?:\.\d+)?)\s*-?\s*(min|sec|s\b|m\b)/)
 if(/repeated|repeat|duplicate/.test(q))steps.push({op:'dedupe'})
 if(/pause|silence|silent/.test(q))steps.push({op:'tighten',minimum:Number(threshold?.[1]||0)})
 if(/hook|intro|opening|tighten the first|speed up the first|faster first/.test(q)||first&&/tighten|speed|faster/.test(q)){
  const seconds=first?(first[3]?+first[3]:60*Number(first[1])+Number(first[2])):15
  if(!(seconds>0&&seconds<=3600))throw Error('Choose an opening between 0 and 3600 seconds.')
  steps.push({op:'hook',seconds,rate:1.5})
 }
 if(match){
  let seconds=Number(match[1])*(match[2][0]==='m'?60:1)
  if(!Number.isFinite(seconds)||seconds<.1||seconds>86400)throw Error('Invalid target duration.')
  steps.push({op:'select',seconds,pace:q.includes('cinematic')?9:q.includes('fast')?2:4})
 }
 if(/b[ -]?roll/.test(q))steps.push({op:'overlay',query:q})
 if(/normali[sz]|balance dialogue/.test(q))steps.push({op:'normalize'})
 if(/mute/.test(q))steps.push({op:'volume',level:q.includes('unmute')?1:0})
 if(/cinematic/.test(q))steps.push({op:'cinema'})
 if(/shorts|reels/.test(q)){
  let n=+(q.match(/(\d+)\s*(?:vertical )?(?:shorts|reels)/)?.[1]||3)
  if(n!==3)throw Error('Batch output currently supports three Shorts.')
  steps.push({op:'shorts',count:n})
 }
 return steps
}
const span=list=>list.reduce((n,c)=>n+lengthOf(c),0)
function removeTakes(list){
 const seen=new Set(),result=[]
 let removed=0
 for(const c of list){
  let at=c.a
  for(const q of pool[c.id].cues){
   if(q.a<c.a||q.b>c.b||q.a<at)continue
   const key=q.text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()
   if(!key||!seen.has(key)){if(key)seen.add(key);continue}
   if(q.a-at>.05)result.push(slice(c,(at-c.a)/c.rate,(q.a-at)/c.rate))
   at=q.b;removed++
  }
  if(c.b-at>.05)result.push(slice(c,(at-c.a)/c.rate,(c.b-at)/c.rate))
 }
 return {result,removed}
}
function candidateBroll(list,query){
 const eligible=pool.filter(a=>a.id!==list[0].id)
 const words=(query.match(/[\p{L}\p{N}]{3,}/gu)||[]).filter(w=>!['the','and','after','before','add','roll','insert','with','for','from','create','final','render','shorts'].includes(w))
 const ranked=eligible.map(a=>{
  const name=a.name.toLowerCase().replace(/\.[^.]+$/,'')
  const score=words.reduce((s,w)=>s+(name.split(/[^\p{L}\p{N}]+/u).includes(w)?3:0),0)
  return {id:a.id,score}
 }).sort((a,b)=>b.score-a.score)
 return ranked[0]?.id
}
function discoverShorts(list){
 const duration=span(list),size=Math.min(30,duration/4)
 if(size<.1)return []
 let candidates=[],base=0
 for(let c of list){
  const a=pool[c.id]
  candidates.push({t:base,score:1+(c.text?1:0)})
  for(let q of a.cues)if(q.a>=c.a&&q.a<c.b){
   const score=2+Math.min(4,q.text.length/30)+(/[?!]|\b(why|how|secret|mistake|lesson|imagine)\b/i.test(q.text)?6:0)
   candidates.push({t:base+(q.a-c.a)/c.rate,score})
  }
  for(let s of a.indexed?.scenes||[])if(s.t>=c.a&&s.t<c.b)candidates.push({t:base+(s.t-c.a)/c.rate,score:(s.contrast+s.change*.1)/32})
  base+=lengthOf(c)
 }
 // Pick a strong start from each third and reserve enough time for the end.
 return [0,1,2].map(i=>{
  const a=i*duration/3,b=(i+1)*duration/3
  const best=candidates.filter(x=>x.t>=a&&x.t<b).sort((x,y)=>y.score-x.score)[0]
  const start=Math.min(best?.t??a,b-size)
  return {start,end:start+size}
 })
}
function delivery(list){return list.some(c=>c.followUp===3)}
async function changeClips(list,apply){
 for(let i=0;i<list.length;i++){
  if(i&&i%32===0){
   if(i%128===0&&typeof requestAnimationFrame==='function'&&!document.hidden){
    if($('app').inert)msg('Preparing clip '+(i+1)+' of '+list.length+'…')
    await new Promise(done=>{
     const frame=requestAnimationFrame(()=>{clearTimeout(timeout);done()})
     const timeout=setTimeout(()=>{cancelAnimationFrame(frame);done()},150)
    })
   }else await new Promise(done=>setTimeout(done,0))
  }
  apply(list[i],i)
 }
}
async function buildEdit(input,ops){
 let list=clone(input),notes=[],changed=false
 for(const s of ops){
  if(!list.length)throw Error('No usable footage remains. The original timeline is untouched.')
  let before=span(list),note='',skip=''
  switch(s.op){
   case 'headline':{
    if(!s.title){skip='Title unavailable. Check captions or model access.';break}
    const end=Math.min(3,before)
    list=[...range(list,0,end).map(c=>({...c,text:s.title.slice(0,110)})),...(before>end?range(list,end,before):[])]
    note='Replace opening clip text for '+end.toFixed(1)+' s with “'+s.title+'”.'
    break
   }
   case 'story':{
    if(!s.ranges.length||s.ranges.some(([a,b])=>!(Number.isFinite(a)&&Number.isFinite(b)&&a>=0&&b>a&&b<=before+.001)))throw Error('Invalid model ranges')
    list=s.ranges.flatMap(([a,b])=>range(input,a,b))
    note='Vision selection · '+s.ranges.map(([a,b])=>stamp(a)+'–'+stamp(b)).join(', ')+' · '+s.reason
    break
   }
   case 'dedupe':{
    let {result,removed}=removeTakes(list)
    if(!list.some(c=>pool[c.id].cues.length))skip='Repeated takes need timed captions.'
    else if(!removed)skip='No identical repeated lines found.'
    else{list=result;note='Removed '+removed+' repeated transcript intervals.'}
    break
   }
   case 'tighten':{
    let analyzed=list.some(c=>pool[c.id].analysis?.quiet?.length)
    const previous=list
    if(analyzed)list=cutSilence(list,s.minimum)
    else if(!s.minimum&&list.some(c=>pool[c.id].cues.length))list=spoken(list,false)
    else skip='No matching gaps. Analyze audio or load captions.'
    if(!list.length){list=previous;skip='No speech remains after trimming.'}
    if(!skip&&before-span(list)<.001)skip='No qualifying pauses.'
    note='Trimmed '+(before-span(list)).toFixed(2)+' s of gaps.'
    break
   }
   case 'hook':{
    if(!(s.rate===1.5&&s.seconds>0&&s.seconds<=3600))throw Error('Invalid hook operation')
    list=[...range(list,0,s.seconds).map(c=>({...c,rate:Math.min(4,c.rate*s.rate)})),...range(list,s.seconds,Infinity)]
    note='Accelerate the first '+Math.min(before,s.seconds).toFixed(1)+' s by up to 1.5×.'
    break
   }
   case 'select':{
    if(s.exclude!==undefined){list=list.filter(c=>c.id!==s.exclude&&c.overlay!==s.exclude);before=span(list)}
    if(s.seconds>=before){skip='Target '+s.seconds+' s exceeds or equals the available '+before.toFixed(2)+' s.';break}
    if(!(s.seconds>=.1&&s.seconds<86401))throw Error('Invalid selection')
    let head=ops.find(o=>o.op==='hook')
    let keep=head?Math.min(head.seconds/1.5,s.seconds*.5):0
    let rest=range(list,keep,Infinity)
    list=[...range(list,0,keep),...await highlights(rest,s.seconds-keep,s.pace)]
    note=(s.exclude===undefined?'':'Exclude reference and use '+s.pace.toFixed(1)+' s sampling windows where possible. ')+'Select '+s.seconds+' s by visual change, contrast and available transcript diversity.'
    break
   }
   case 'overlay':{
    let id=candidateBroll(list,s.query)
    if(id===undefined){skip='B-roll requires another imported source.';break}
    const time=Math.min(4,pool[id].duration,lengthOf(list[0]))
    list=[{...slice(list[0],0,time),overlay:id,offset:0},...range(list,time,Infinity)]
    note='Overlay '+pool[id].name+' for '+time.toFixed(2)+' s at the opening. Match uses filenames and source order.'
    break
   }
   case 'normalize':{
    let n=0
    await changeClips(list,c=>{let peak=pool[c.id].analysis?.max;if(peak>.001&&c.vol){c.vol=Math.min(2,.89/peak);n++}})
    if(!n)skip='Analyze audible sources for peak normalization.'
    note='Normalize '+n+' unmuted clips to 89% peak with a 2× gain ceiling.'
    break
   }
   case 'volume':if(![0,1].includes(s.level))throw Error('Invalid gain');await changeClips(list,c=>c.vol=s.level);note=s.level?'Unmute dialogue.':'Mute dialogue.';break
   case 'cinema':await changeClips(list,c=>c.fx={...looks.Cinema,fade:.3});note='Cinema grade and short fades.';break
   case 'shorts':{
    const shorts=discoverShorts(list)
    if(shorts.length!==3){skip='Add longer footage to create Shorts.';break}
    await changeClips(list,c=>c.followUp=3)
    note='After the master, render three vertical excerpts. Starts at '+shorts.map(p=>stamp(p.start)).join(', ')+'.'
    break
   }
   default:throw Error('Unsupported operation')
  }
  if(!skip)changed=true
  notes.push({op:s.op,text:skip||note,skip:!!skip,before,after:span(list)})
 }
 if(!list.length)throw Error('No usable footage remains.')
 return {list,notes,changed}
}
async function direct(raw,selected=null){
 if(importing||recording)return
 halt()
 if(/^(find|search)\s/i.test(raw.trim()))return findMoments(raw.trim().replace(/^(find|search)\s+/i,''))
 try{
  const ops=selected||parseEdit(raw)
  if(!ops.length)throw Error('Try “Make the hook faster”, “8-minute video” or “Remove pauses”.')
  $('app').inert=true
  const {list,notes,changed}=await buildEdit(cuts,ops)
  popup('<h3>Review edit plan</h3><p id="change" class="green"></p><div id="operations"></div><p class="note">Uncheck a step and recalculate to review the new result. Skipped steps leave footage unchanged.</p><button onclick="modal.close()">Cancel</button><button id="replan">Recalculate</button><button class="accent" id="commitEdit">Apply changes</button>')
  $('change').textContent=total().toFixed(2)+' s → '+span(list).toFixed(2)+' s · '+list.length+' clips'
  const boxes=notes.map(n=>{
   let l=document.createElement('label'),b=document.createElement('input');b.type='checkbox';b.checked=!n.skip;b.disabled=n.skip
   l.className='planLine';l.append(b,(n.skip?'Skipped · ':'')+n.text);$('operations').append(l)
   b.onchange=()=>{$('commitEdit').disabled=true};return b
  })
  $('replan').onclick=()=>{let keep=ops.filter((o,i)=>boxes[i].checked);modal.close();if(keep.length)direct(raw,keep)}
  $('commitEdit').disabled=!changed
  $('commitEdit').onclick=()=>{modal.close();edit(()=>cuts=list,0);msg(notes.map(n=>(n.skip?'Skipped · ':'✓ ')+n.text).join('\n'))}
 }catch(e){msg(e.message)}finally{$('app').inert=false}
}
function demoPlan(){
 layout('ai')
 promptBox.value='Tighten the first 15 seconds, remove repeated takes, add architecture B-roll, normalize dialogue, tighten pauses and create 3 Shorts after the final render.'
 plan(promptBox.value)
}
async function loadIndex(id){
 const signature=JSON.stringify(pool.map(a=>[a.file?.size,a.file?.name,a.file?.lastModified]))
 if(demo||signature!==localStorage.getItem('queue:'+id))throw Error('Load the indexed source files in the same order first.')
 const data=await api('/'+id+'/index')
 if(data.length!==pool.length||data.some((a,i)=>Math.abs(a.duration-pool[i].duration)>.2))throw Error('Source mismatch')
 data.forEach((a,i)=>{
  const source=pool[i];source.indexed=a
  if(!source.cues.length||source.cues.length===a.cues.length&&source.cues.every((q,j)=>q.a===a.cues[j].a&&q.b===a.cues[j].b&&q.text===a.cues[j].text.replace(/^Voice \d+: /,'')))source.cues=a.cues
  source.analysis={...source.analysis,quiet:a.quiet,max:a.max}
 })
 modal.close();render();draw();autosave();indexPanel()
}
function indexPanel(){
 popup('<h3>Footage index</h3><p class="note">Local queue → Index sources runs FFmpeg analysis in the background. Use index to attach results to this session. Voice numbers are approximate acoustic groups from timed captions. Explicit speaker labels take priority.</p><button onclick="queuePanel()">Local queue</button><button onclick="chapterFile()">Save chapters</button><button onclick="findMoments()">Find moments</button>')
 for(let a of pool){
  let p=document.createElement('p'),names=new Set()
  for(let q of a.cues){let m=q.text.match(/^([^:：]{1,32})[:：]\s+/);if(m)names.add(m[1])}
  p.textContent=a.name+' · '+stamp(a.duration)+' · '+(a.indexed?a.indexed.scenes.length+' estimated scenes':'scenes unindexed')+' · '+a.cues.length+' transcript lines · '+names.size+' speaker labels '+[...names].join(', ')
  modal.append(p)
  for(const name of names){
   const button=document.createElement('button')
   button.textContent='Append '+name+' lines'
   button.onclick=()=>{
    const matches=a.cues.filter(q=>q.text.match(/^([^:：]{1,32})[:：]\s+/)?.[1]===name&&q.a>=0&&q.a<a.duration&&q.b>q.a)
    if(!matches.length)return
    modal.close();edit(()=>cuts.push(...matches.map(q=>({...clip(a.id),a:q.a,b:Math.min(q.b,a.duration)}))),cuts.length)
   }
   modal.append(button)
  }
  if(!a.indexed)continue
  let select=document.createElement('select');select.setAttribute('aria-label',a.name+' scenes')
  a.indexed.scenes.forEach((scene,i)=>select.add(new Option('Shot '+(i+1)+' · '+stamp(scene.t),i)))
  let b=document.createElement('button');b.textContent='Append shot'
  b.onclick=()=>{let i=+select.value,scenes=a.indexed.scenes;modal.close();edit(()=>cuts.push({...clip(a.id),a:scenes[i].t,b:scenes[i+1]?.t??a.duration}),cuts.length)}
  let pace=document.createElement('button');pace.textContent='Match pacing'
  pace.onclick=()=>{
   const times=a.indexed.scenes.map(s=>s.t).concat(a.duration)
   const gaps=times.slice(1).map((t,i)=>t-times[i]).sort((x,y)=>x-y)
   const seconds=Math.max(1,Math.min(30,gaps[Math.floor(gaps.length/2)]||4))
   const target=Number(prompt('Median shot '+seconds.toFixed(1)+' s. Target duration in seconds? The reference is excluded.',480))
   const other=cuts.filter(c=>c.id!==a.id&&c.overlay!==a.id)
   if(!target||target>=span(other))return alert('Choose a shorter target and include other sources.')
   modal.close();direct('',[{op:'select',seconds:target,pace:seconds,exclude:a.id}])
  }
  modal.append(select,b,pace)
 }
}
function chapterFile(){
 const seconds=span(cuts),interval=Math.max(10,seconds/10)
 let at=0,points=[]
 for(const c of cuts){
  const a=pool[c.id]
  points.push({t:at,title:c.text||a.name,score:1})
  for(const q of a.cues)if(q.a>=c.a&&q.a<c.b)points.push({t:at+(q.a-c.a)/c.rate,title:q.text,score:/\?|why|how|chapter|next/i.test(q.text)?5:3})
  for(const shot of a.indexed?.scenes||[])if(shot.t>=c.a&&shot.t<c.b)points.push({t:at+(shot.t-c.a)/c.rate,title:a.name,score:2})
  at+=lengthOf(c)
 }
 let rows=[{t:0,title:points[0].title}]
 for(let i=1;i*interval<seconds;i++){
  const best=points.filter(q=>q.t>=Math.max(i*interval,rows.at(-1).t+10)&&q.t<(i+1)*interval&&q.t<=seconds-10).sort((a,b)=>b.score-a.score)[0]
  if(best)rows.push(best)
 }
 if(rows.length<2)return alert('Add more shots or timed captions at least 10 seconds apart.')
 save(new Blob([rows.map(q=>stamp(q.t)+' '+q.title.replace(/\s+/g,' ').slice(0,80)).join('\n')]),'chapters.txt')
}
