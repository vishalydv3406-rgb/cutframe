// Score complete intervals. Never combine distant parts, shorten pauses or change playback speed.
function momentChoices(list,seconds,count,samples=[],topic=''){
 const words=s=>s.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu)||[]
 sceneGroups(samples)
 const sources=new Map(),terms=new Set(words(topic)),all=[]
 const capacities=list.flatMap(c=>Array.from({length:count},(_,i)=>(c.b-c.a)/(i+1))).sort((a,b)=>b-a)
 const limit=Math.min(seconds,capacities[count-1])
 let base=0
 for(const c of list){
  const asset=pool[c.id],cues=asset.cues||[],quiet=asset.analysis?.quiet||[],d=c.b-c.a
  const len=Math.min(limit,d),last=c.b-len
  const candidates=new Set([c.a,last]),edges=[]
  function add(t){if(t>=c.a&&t<=last)candidates.add(t)}
  for(let t=c.a;t<=last;t+=Math.max(.5,d/1200))add(t)
  for(const [a,b] of quiet){edges.push([a-.1,b+.1]);add(b);add(a-len)}
  for(const q of cues){add(q.a);add(q.b-len)}
  for(let i=1;i<count;i++){add(c.a+i*len);add(last-i*len)}
  const local=samples.filter(s=>s.at>=base&&s.at<base+d).map(s=>({...s,x:s.at-base+c.a}))
  sources.set(c,local)
  const pause=x=>edges.some(([a,b])=>x>=a&&x<=b)
  const near=(a,b)=>Math.abs(a-b)<.18
  for(const a of candidates){
   const b=Math.min(c.b,a+len)
   if(b-a<.1)continue
   const lines=cues.filter(q=>q.b>a&&q.a<b)
   const first=lines[0],end=lines.at(-1)
   const frames=local.filter(s=>s.x>=a&&s.x<b)
   const dark=frames.filter(s=>s.score<-.8).length
   const energy=frames.reduce((sum,s)=>sum+Math.min(1,Math.max(0,s.score)),0)/Math.max(1,frames.length)
   const quietTime=quiet.reduce((sum,[x,y])=>sum+Math.max(0,Math.min(y,b)-Math.max(x,a)),0)
   const startOK=near(c.a,a)||pause(a)||first&&near(first.a,a)
   const endOK=near(c.b,b)||pause(b)||end&&near(end.b,b)
   let score=sceneQuality(frames)+speechQuality(lines,a,b)+energy-dark/Math.max(1,frames.length)*2-quietTime/len*5+(startOK?.65:0)+(endOK?.65:0)
   const text=lines.map(q=>q.text).join(' ')
   const vocab=new Set(words(text))
   let matches=0
   for(const term of terms)if(vocab.has(term))matches++
   if(first){
    score+=Math.min(1,vocab.size/Math.max(5,len))+(matches?5*matches/terms.size:0)
    if(first.a<a-.18)score-=1.6
    if(end.b>b+.18)score-=lines.some(q=>q.b<=b&&q.b>=b-Math.min(6,len*.1)&&/[.!?।]$/.test(q.text.trim()))?.15:1.4
    if(/[.!?।]$/.test(end.text.trim())&&end.b<=b+.18)score+=.7
    if(/\?|\b(why|how|mistake|kya|kaise|kyun)\b|क्यों|कैसे/i.test(text.slice(0,150)))score+=.5
   }
   score-=Math.max(0,limit-len)/limit*10
   all.push({c,a,b,score,matches,label:first?.text?.slice(0,85)||''})
  }
  base+=d
 }
 // Pick separated windows, keeping the requested count possible even on short recordings.
 const best=[]
 for(const x of all.sort((x,y)=>y.score-x.score||x.a-y.a)){
  if(best.some(y=>x.c.id===y.c.id&&x.a<y.b-.001&&y.a<x.b-.001))continue
  const taken=[...best,x]
  const room=list.reduce((n,c)=>{
   let at=c.a
   for(const q of taken.filter(t=>t.c===c).sort((a,b)=>a.a-b.a)){
    n+=Math.floor((q.a-at+.001)/limit);at=q.b
   }
   return n+Math.floor((c.b-at+.001)/limit)
  },0)
  if(room+taken.length<count)continue
  best.push(finishMoment(x,sources.get(x.c)))
  if(best.length===count)break
 }
 return best
}
function momentClip(x,mix,muted){
 const peak=pool[x.c.id].analysis?.max
 return {...x.c,a:x.a,b:x.b,rate:1,vol:muted?0:peak?Math.min(1.4,.82/peak):1,reelMix:mix,reelStyle:'story',autoSummary:true,continuous:true,reason:x.label,matched:x.matches,focusPath:x.path,fx:{brightness:x.brightness,contrast:106,saturation:106,zoom:100,endZoom:104}}
}
async function readMomentSpeech(input,report,active,options={}){
 const {language='',model='tiny',retry=false,topic=''}=options
 for(const id of new Set(input.map(c=>c.id))){
  if(!active())return
  const a=pool[id]
  if(a.cues.length&&!retry&&(!a.aiSpeech||a.speechKey===language+model)){rankSpoken(a,topic);continue}
  if(a.silent){a.speechIssue='No audio track found. Import subtitles to add lines.';continue}
  if(a.duration>1200||a.file.size>200*1024**2){a.speechIssue='Source exceeds 20 min or 200 MiB. Import timed subtitles for this source.';continue}
  let timer,worker
  try{
   report('Reading audio…')
   const data=await new OfflineAudioContext(1,1,16000).decodeAudioData(await a.file.arrayBuffer())
   const [origin,stop]=speechBounds(a,0,a.duration)
   const samples=data.getChannelData(0).slice(Math.floor(origin*16000),Math.ceil(stop*16000))
   let max=0
   for(let i=0;i<samples.length;i++)max=Math.max(max,Math.abs(samples[i]))
   if(max<.0001)throw Error('Audio is silent.')
   if(max<.35){const scale=Math.min(20,.8/max);for(let i=0;i<samples.length;i++)samples[i]*=scale}
   if(!active())return
   worker=new Worker('speech.js?v=48',{type:'module'})
   const result=await new Promise((ok,fail)=>{
    let updated=Date.now(),last='Loading speech engine'
    timer=setInterval(()=>{
     if(!active())ok(null)
     else if(Date.now()-updated>150000)fail(Error('Speech timed out. Retry with Fast mode.'))
     else report(last+' · '+Math.floor((Date.now()-updated)/1000)+'s')
    },1000)
    worker.onmessage=({data})=>{
     updated=Date.now()
     if(data.error)fail(Error('Speech model failed. '+data.error.slice(0,130)))
     else if(data.cues)ok(data)
     else if(data.status){last=data.status;report(last)}
    }
    worker.onerror=()=>fail(Error('Speech worker could not load. Check network access and retry.'))
    worker.postMessage({audio:samples,model,language},[samples.buffer])
   })
   if(!result||!active())return
   const lines=spokenPhrases(result.cues,origin,stop)
   if(!lines.length)throw Error('No words detected. Choose Hindi / Hinglish or English and retry.')
   a.cues=lines;a.aiSpeech=true;a.speechKey=language+model;a.speechIssue=result.incomplete?'Partial transcript. Retry for remaining lines.':''
   rankSpoken(a,topic)
  }catch(e){
   a.speechIssue=(e.name==='EncodingError'?'Browser could not decode audio. Try MP4 with AAC or import subtitles.':e.message)+(a.cues.length?' Previous lines kept.':'')
  }finally{clearInterval(timer);worker?.terminate()}
 }
}
// Learn recurring visual settings from this video, without sending frames anywhere.
function sceneFeatures(pixels,previous){
 const color=Array(36).fill(0),attention=Array(12).fill(0)
 let light=0
 for(let y=4;y<104;y+=2)for(let x=4;x<188;x+=2){
  const j=(y*192+x)*4,k=(Math.floor(y/36)*4+Math.floor(x/48))*3
  for(let n=0;n<3;n++)color[k+n]+=pixels[j+n]/(255*432)
  const l=.299*pixels[j]+.587*pixels[j+1]+.114*pixels[j+2]
  light+=l
  const motion=previous?Math.abs(pixels[j]-previous[j]):0
  attention[Math.floor(x/16)]+=Math.min(65,motion)+.4*Math.min(60,Math.abs(pixels[j]-pixels[j-8]))
 }
 let best=0,center=.5
 for(let i=1;i<11;i++){
  const score=(attention[i-1]+attention[i]+attention[i+1])*(1-.045*Math.abs(i-5.5))
  if(score>best){best=score;center=(i+.5)/12}
 }
 return {color,center:best>900?center:.5,light:light/4600}
}
function sceneGroups(samples){
 if(!samples.length||!samples[0].color)return
 const dist=(a,b)=>a.reduce((sum,v,j)=>sum+(v-b[j])**2,0)
 const centers=[samples[0].color]
 while(centers.length<Math.min(6,Math.ceil(Math.sqrt(samples.length)))){
  let max=.35,seed
  for(const s of samples){
   const d=Math.min(...centers.map(x=>dist(x,s.color)))
   if(d>max){seed=s.color;max=d}
  }
  if(!seed)break
  centers.push(seed)
 }
 for(let round=0;round<6;round++){
  const groups=centers.map(()=>[])
  for(const s of samples){
   const d=centers.map(x=>dist(x,s.color))
   s.scene=d.indexOf(Math.min(...d));groups[s.scene].push(s)
  }
  groups.forEach((g,i)=>{if(g.length)centers[i]=centers[i].map((_,j)=>g.reduce((n,s)=>n+s.color[j],0)/g.length)})
 }
}
function sceneQuality(frames){
 if(frames.length<2||frames[0].scene==null)return 0
 const groups=new Map()
 let jumps=0
 frames.forEach((f,i)=>{
  groups.set(f.scene,(groups.get(f.scene)||0)+1)
  if(i&&f.scene!==frames[i-1].scene)jumps++
 })
 return Math.max(...groups.values())/frames.length*.75-jumps/frames.length*.8
}
function speechQuality(lines,a,b){
 if(!lines.length)return 0
 const first=lines[0],last=lines.at(-1)
 const opening=first.text.trim(),closing=last.text.trim()
 let s=0
 if(/^(?:and|but|so then|also|aur|lekin)\b|^(?:और|लेकिन)\s/i.test(opening))s-=.65
 if(/[?？]|\b(why|how|secret|mistake|kaise|kyun|kya)\b|कैसे|क्यों/i.test(opening)&&first.a>=a-.18)s+=.85
 if(/[?？]$/.test(closing))s-=.9
 if(/(?:thank you for watching|like and subscribe|subscribe to|welcome back)/i.test(opening))s-=1
 if(last.b<b-3)s-=.5
 const complete=lines.filter(q=>q.a>=a-.18&&q.b<=b+.18)
 const question=complete.findIndex(q=>/[?？]/.test(q.text))
 if(question>=0&&question<complete.length-1&&complete.slice(question+1).some(q=>/[.!।]$/.test(q.text.trim())))s+=.85
 const spoken=complete.reduce((sum,q)=>sum+q.b-q.a,0)
 s+=Math.min(1,spoken/(b-a))
 const unique=new Set(lines.map(q=>q.text.trim().toLowerCase()))
 s-=2*(1-unique.size/lines.length)
 return s
}
// Cut only low-energy runs touching the outside of this excerpt.
// Retain a short safety margin for soft word onsets and natural decay.
function speechBounds(asset,a,b){
 let left=a,right=b
 for(const [from,to] of asset.analysis?.quiet||[]){
  if(from<=a+.16&&to-a>.85)left=Math.max(left,to-.1)
  if(to>=b-.16&&b-from>.85)right=Math.min(right,from+.18)
 }
 return right-left>=Math.min(2,b-a)?[left,right]:[a,b]
}
function finishMoment(x,frames){
 const asset=pool[x.c.id],cues=asset.cues||[]
 const lines=cues.filter(q=>q.b>x.a&&q.a<x.b)
 let a=x.a,b=x.b
 // Trim only inside the chosen range. Leave breathing room on either side.
 const gap=Math.min(6,(b-a)*.10)
 const start=lines.find(q=>q.a>=a-.12&&q.a<=a+gap)
 const end=lines.filter(q=>q.b<=b&&q.b>=b-gap&&/[.!?।？！]["'”]?$/u.test(q.text.trim())).at(-1)
 if(start&&lines[0].a<a-.18)a=Math.max(a,start.a-.06)
 if(end)b=Math.min(b,end.b+.12)
 if(asset.aiSpeech&&lines.length)[a,b]=speechBounds(asset,a,b)
 const used=frames.filter(f=>f.x>=a&&f.x<=b)
 let center=.5
 const path=used.map(f=>{
  center=.55*center+.45*(f.center??.5)
  return [f.x,center]
 })
 const light=used.reduce((s,f)=>s+(f.light??125),0)/(used.length||1)
 const cue=lines.find(q=>q.a>=a-.18&&q.a<b)
 return {...x,a,b,label:cue?.text.slice(0,100)||x.label,path,brightness:used.length?Math.round(Math.max(96,Math.min(113,100+(115-light)*.14))):100}
}
function focusAt(c,t){
 const path=c.focusPath
 if(c.manual||!Array.isArray(path)||!path.length)return .5
 const i=path.findIndex(p=>p[0]>=t)
 if(i<0)return path.at(-1)[1]
 if(!i)return path[0][1]
 const [a,x]=path[i-1],[b,y]=path[i],u=(t-a)/Math.max(.001,b-a)
 return x+(y-x)*u*u*(3-2*u)
}
// Share one music envelope between playback, MediaRecorder and offline WebM.
function reelEnvelope(c,offset,t,duration){
 if(!c?.continuous)return 1
 const at=c.a+offset*c.rate,source=pool[c.id]
 const talking=c.vol&&source.cues.some(q=>q.a-.15<=at&&q.b+.22>=at)
 const loud=c.vol&&source.analysis?.peaks?.[Math.floor(at*20)]>.07
 const level=talking?.36:loud?.6:1
 return level*Math.max(0,Math.min(1,t/.28,(duration-t)/.85))
}
