// Content retrieval is separate from the duration and timeline operations.
function sampleScore(pixels,query,caption){
 const tokens=s=>new Set(s.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu)||[])
 const terms=tokens(query),words=tokens(caption)
 let blue=0,red=0,green=0,light=0,detail=0
 const n=pixels.length/4
 for(let k=0;k<pixels.length;k+=4){
  const r=pixels[k],g=pixels[k+1],b=pixels[k+2]
  red+=Math.max(r-Math.max(b,g),0);blue+=Math.max(b-r,0);green+=Math.max(g-Math.max(b,r),0)
  light+=(r+g+b)/3
  if(k)detail+=Math.abs(g-pixels[k-3])
 }
 let score=0
 for(const t of terms)if(words.has(t))score+=1
 if(/warm|orange|sunset|red|gold/.test(query))score+=red/(n*70)
 if(/blue|cold|cool/.test(query))score+=blue/(n*70)
 if(/green|grass|forest/.test(query))score+=green/(n*70)
 if(/light|white|bright|sunny/.test(query))score+=light/(255*n)
 if(/night|dark|black/.test(query))score+=1-light/(255*n)
 if(/detail|texture|busy/.test(query))score+=detail/(30*n)
 return score
}
function rankedWindows(windows,scores,seconds){
 if(scores.length!==windows.length||scores.some(x=>!Number.isFinite(x)))throw Error('Invalid scores.')
 let rest=seconds
 const ranked=windows.map(([a,b],i)=>({a,b,score:scores[i]})).sort((a,b)=>b.score-a.score||a.a-b.a)
 const selected=[]
 for(let w of ranked){
  if(rest<.001)break
  const length=Math.min(w.b-w.a,rest)
  selected.push([w.a,w.a+length]);rest-=length
 }
 if(rest>.001||!selected.length)throw Error('Check target duration.')
 return selected.sort((a,b)=>a[0]-b[0])
}
async function inferBrowser(mode,query,shots,log){
 const worker=new Worker('visual-worker.js?v=17')
 let close,timer
 try{
  return await new Promise((resolve,reject)=>{
   close=()=>reject(Error('Cancelled'))
   modal.addEventListener('close',close,{once:true})
   timer=setTimeout(()=>reject(Error('Model timed out. Try offline matching.')),300000)
   worker.onmessage=({data})=>{
    if(data.message)log.textContent=data.message
    else if(data.error)reject(Error(data.error))
    else resolve(data)
   }
   worker.onerror=()=>reject(Error('Worker failed. Try offline matching.'))
   worker.postMessage({mode,query,shots})
  })
 }finally{
  clearTimeout(timer);modal.removeEventListener('close',close);worker.terminate()
 }
}
async function browserMatch(text,log,mode){
 const prompt=text.toLowerCase().trim()
 if(mode==='llm'){
  const cues=timelineCues().slice(0,40)
  if(!cues.length)throw Error('Add captions or a transcript first.')
  let title,source='Generated headline.'
  try{
   log.textContent='Starting headline model…'
   title=(await inferBrowser(mode,prompt,cues,log)).title
  }catch(e){
   if(!log.isConnected||!modal.open)return
   const words=prompt.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu)||[]
   const rank=t=>words.filter(w=>t.toLowerCase().includes(w)).length*10-Math.abs(t.length-44)/44
   title=cues.map(q=>q.text.trim()).filter(Boolean).sort((a,b)=>rank(b)-rank(a))[0]?.split(/\s+/).slice(0,10).join(' ')
   if(!title)throw e
   source='Model unavailable. This suggestion is an excerpt from your captions.'
  }
  if(!log.isConnected||!modal.open)return
  $('brief').value=title;log.textContent=source+' Review the text above before using it.'
  const button=document.createElement('button')
  button.textContent='Apply as opening caption'
  button.onclick=()=>{const value=$('brief').value.trim();if(value){modal.close();edit(()=>cuts[0].text=value,0)}}
  log.append(button);return
 }
 const seconds=+$('matchLength').value
 if(!(seconds>=.1&&seconds<total()))throw Error('Choose a duration shorter than your current timeline.')
 const visual=mode==='clip'||mode==='director'
 const n=Math.min(visual?12:96,Math.max(2,Math.ceil(total()/Math.min(5,seconds))))
 const canvas=document.createElement('canvas');canvas.width=256;canvas.height=144
 const p=canvas.getContext('2d',{willReadFrequently:true}),shots=[],windows=[],scores=[]
 const captions=timelineCues()
 for(let i=0;i<n;i++){
  if(!modal.open||!log.isConnected)return
  const a=i*total()/n,b=(i+1)*total()/n,t=(a+b)/2
  const c=range(cuts,t,b)[0]
  if(!c)throw Error('Clip too short for visual matching.')
  const useOverlay=c.overlay!=null&&pool[c.overlay].duration>c.offset
  const source=pool[useOverlay?c.overlay:c.id],time=useOverlay?c.offset:c.a
  log.textContent='Reading frame '+(i+1)+' / '+n
  if(source.art){p.save();scene(p,source,time,256,144);p.restore()}
  else{await stillAt(source.bv,time);p.drawImage(source.bv,0,0,256,144)}
  const words=captions.filter(q=>q.a<b&&q.b>a).map(q=>q.text).join(' ').slice(0,500)
  scores.push(sampleScore(p.getImageData(0,0,256,144).data,prompt,words))
  shots.push({text:words,jpeg:canvas.toDataURL('image/jpeg',.8).split(',')[1]})
  windows.push([a,b])
  if(i%4===3)await new Promise(r=>setTimeout(r,0))
 }
 if(visual){
  const result=await inferBrowser('clip',prompt,shots,log)
  result.scores.forEach((val,i)=>scores[i]=val+.08*Math.min(1,scores[i]))
 }
 if(!modal.open||!log.isConnected)return
 if(Math.max(...scores)-Math.min(...scores)<.000001)throw Error('No distinct matches. Try a colour, brightness or transcript phrase.')
 const ranges=rankedWindows(windows,scores,seconds)
 const ops=[{op:'story',ranges,reason:(visual?'CLIP plus caption and colour signals':'Offline colour, detail and caption match')+' · '+n+' windows for “'+text.slice(0,90)+'”.'}]
 if(mode==='director'){
  ops.push(...parseEdit(text).filter(x=>x.op!=='select'))
  const selected=captions.filter(q=>ranges.some(([a,b])=>q.a<b&&q.b>a)).slice(0,40)
  if(selected.length){
   try{ops.push({op:'headline',title:(await inferBrowser('llm',prompt,selected,log)).title})}
   catch{ops.push({op:'headline',title:''})}
  }else ops.push({op:'headline',title:''})
 }
 if(!modal.open||!log.isConnected)return
 modal.close()
 await direct(text,ops)
}
