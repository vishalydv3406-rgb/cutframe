function terms(text){return [...new Set(text.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[])]}
function lexRank(rows,query){
 const q=terms(query)
 let freq=new Map(),tokens=rows.map(r=>terms(r.text+' '+r.name))
 for(const words of tokens)for(const word of words)freq.set(word,(freq.get(word)||0)+1)
 const idf=w=>1+Math.log((rows.length+1)/(1+(freq.get(w)||0)))
 const norm=words=>Math.sqrt(words.reduce((s,w)=>s+idf(w)**2,0))||1
 const qn=norm(q)
 return rows.map((r,i)=>{
  let dot=q.filter(w=>tokens[i].includes(w)).reduce((s,w)=>s+idf(w)**2,0)
  let phrase=r.text.toLowerCase().includes(query.toLowerCase())?1:0
  return {...r,score:.75*dot/(qn*norm(tokens[i]))+.25*phrase}
 })
}
function indexTimeline(){
 const rows=timelineCues().map(q=>({...q,name:pool[cuts[q.index].id].name}))
 for(let {m,t,i} of points())rows.push({a:t,b:Math.min(t+5,start(i+1)),index:i,name:pool[cuts[i].id].name,text:m.label})
 let at=0
 for(let [i,c] of cuts.entries()){
  rows.push({index:i,a:at,b:at+lengthOf(c),text:'',name:pool[c.id].name});at+=lengthOf(c)
 }
 return rows
}
function findMoments(initial=''){
 popup('<h3>Find moments</h3><form id="lookup"><input id="question" class="wide" aria-label="Search terms" placeholder="Topic, file or marker"><label><input type="checkbox" id="vectors"> Semantic transcript search · downloads MiniLM</label><button class="accent">Find</button></form><p class="note" id="searchState">Search captions, markers and filenames. Results show source thumbnails and edited time.</p><div id="results"></div>')
 let worker,rows=indexTimeline(),state=$('searchState'),results=$('results')
 modal.addEventListener('close',()=>worker?.terminate(),{once:true})
 $('question').value=initial
 function show(matches,mode){
  results.replaceChildren()
  let best=matches.filter(m=>m.score>.00001).sort((a,b)=>b.score-a.score).slice(0,20)
  state.textContent=mode+' · '+(best.length?'top '+best.length+' matches · relevance, not confidence':'no matching evidence')
  for(let r of best){
   let box=document.createElement('div'),image=document.createElement('img'),text=document.createElement('div')
   box.className='metric';image.width=90;image.src=pool[cuts[r.index].id].pic
   text.textContent=r.name+' · '+srtTime(r.a)+' – '+srtTime(r.b)+' · '+r.score.toFixed(2)+'\n'+r.text
   text.style.whiteSpace='pre-wrap';text.style.overflowWrap='anywhere'
   let go=document.createElement('button'),add=document.createElement('button')
   go.textContent='Jump';add.textContent='Append range'
   go.onclick=()=>{modal.close();seek(r.a)}
   add.onclick=()=>{let pieces=range(cuts,r.a,r.b);modal.close();if(pieces.length)edit(()=>cuts.push(...pieces),cuts.length)}
   box.append(image,text,go,add);results.append(box)
  }
 }
 $('lookup').onsubmit=e=>{
  e.preventDefault();worker?.terminate()
  let q=$('question').value.trim();if(!q)return
  let found=lexRank(rows,q);show(found,'Keyword search')
  if(!$('vectors').checked)return
  let evidence=found.filter(r=>r.text).slice(0,1000)
  if(!evidence.length){state.textContent='Semantic search needs captions or markers. Showing keyword results.';return}
  worker=new Worker('embed.js',{type:'module'})
  state.textContent='Loading optional model · keyword results available below'
  worker.onerror=()=>{state.textContent='Semantic worker unavailable · keyword results only'}
  worker.onmessage=({data})=>{
   if(data.message){state.textContent=data.message;return}
   data.scores.forEach((score,i)=>evidence[i].score=.4*evidence[i].score+.6*Math.max(0,score-.2))
   show(found,'Hybrid · '+evidence.length+' embedded lines');worker.terminate()
  }
  worker.postMessage({query:q,texts:evidence.map(r=>r.text)})
 }
 if(initial)$('lookup').requestSubmit();else $('question').focus()
}
