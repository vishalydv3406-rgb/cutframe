// Score complete intervals. Never combine distant parts, shorten pauses or change playback speed.
function momentChoices(list,seconds,count,samples=[],topic=''){
 const words=s=>s.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu)||[]
 const terms=new Set(words(topic)),all=[]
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
   let score=energy-dark/Math.max(1,frames.length)*2-quietTime/len*5+(startOK?.65:0)+(endOK?.65:0)
   const text=lines.map(q=>q.text).join(' ')
   const vocab=new Set(words(text))
   let matches=0
   for(const term of terms)if(vocab.has(term))matches++
   if(first){
    score+=Math.min(1,vocab.size/Math.max(5,len))+(matches?5*matches/terms.size:0)
    if(first.a<a-.18)score-=1.6
    if(end.b>b+.18)score-=1.4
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
  best.push(x)
  if(best.length===count)break
 }
 return best
}
function momentClip(x,mix,muted){
 const peak=pool[x.c.id].analysis?.max
 return {...x.c,a:x.a,b:x.b,rate:1,vol:muted?0:peak?Math.min(1.4,.82/peak):1,reelMix:mix,reelStyle:'story',autoSummary:true,continuous:true,reason:x.label,matched:x.matches,fx:{contrast:105,saturation:104}}
}
async function readMomentSpeech(input,report,active){
 for(const c of input){
  const a=pool[c.id]
  if(a.silent||a.cues.length||a.duration>1200||a.file.size>200*1024**2)continue
  report('Preparing local transcript…')
  const data=await new OfflineAudioContext(1,1,16000).decodeAudioData(await a.file.arrayBuffer())
  const samples=data.getChannelData(0).slice()
  if(!active())return
  const worker=new Worker('speech.js',{type:'module'})
  let timer
  try{
   await new Promise((ok,fail)=>{
    timer=setInterval(()=>{if(!active())ok()},300)
    worker.onmessage=({data})=>{
     if(data.error)fail(Error('Speech model unavailable'))
     else if(data.cues){a.cues=data.cues;ok()}
     else report(data.status)
    }
    worker.onerror=()=>fail(Error('Speech analysis unavailable'))
    worker.postMessage({audio:samples,model:'tiny',language:''},[samples.buffer])
   })
  }finally{clearInterval(timer);worker.terminate()}
 }
}
