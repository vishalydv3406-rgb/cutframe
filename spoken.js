// Keep the original script. Distribute long recognition segments over phrase
// boundaries with estimated times, never invent a quote.
function spokenPhrases(cues,origin=0,stop=Infinity){
 const out=[]
 for(const cue of cues){
  let a=Math.max(origin+cue.a,out.at(-1)?.b||0),b=Math.min(stop,origin+cue.b)
  if(!Number.isFinite(a+b)||b-a<.04)continue
  const words=cue.text.trim().split(/\s+/).filter(Boolean)
  let first=0
  for(let i=0;i<words.length;i++){
   const n=i-first+1
   if(i+1<words.length&&!/[?!.।？！]["”']?$/.test(words[i])&&!(n>=5&&/[,،;:]$/.test(words[i]))&&!(n>=10&&words.length-i>2))continue
   const text=words.slice(first,i+1).join(' ')
   if(text)out.push({a:a+(b-a)*first/words.length,b:a+(b-a)*(i+1)/words.length,text})
   first=i+1
  }
 }
 return out
}
function rankSpoken(asset,topic=''){
 const terms=topic.toLowerCase().split(/\s+/).filter(Boolean)
 const ranked=asset.cues.map(q=>{
  const s=q.text.toLowerCase(),words=s.match(/[\p{L}\p{M}\d]+/gu)||[]
  const question=/[?？]|\b(why|how|kya|kaise|kyu[n]?)\b|क्यों|क्या|कैसे/.test(s)
  const insight=/\b(secret|mistake|problem|trick|never|because|solution|reason|galti|lekin|isliye|sabse|tips?)\b|गलती|सबसे|सीख|लेकिन|इसलिए|वजह|क्योंकि|याद रख|ज़रूरी/.test(s)
  const topicHit=terms.some(x=>s.includes(x))
  const energy=asset.analysis?.peaks?.slice(Math.floor(q.a*20),Math.ceil(q.b*20))||[]
  const score=(topicHit?5:0)+(question?2:0)+(insight?2:0)+(/\d/.test(s)?1:0)+Math.min(1,new Set(words).size/7)+(energy.length?energy.reduce((n,x)=>n+x,0)/energy.length:0)-(words.length<3?2:0)-(/subscribe|like and share|सब्सक्राइब/.test(s)?3:0)
  q.keyLine=false
  return {q,score}
 }).sort((a,b)=>b.score-a.score)
 const selected=[]
 for(const {q} of ranked){
  if(selected.length>=Math.min(12,Math.ceil(ranked.length/3)))break
  if(selected.some(t=>t.text===q.text||Math.abs(t.a-q.a)<3))continue
  q.keyLine=true;selected.push(q)
 }
}
function subtitleRows(text,duration){
 const seconds=x=>x.replace(',','.').split(':').reduce((sum,y)=>60*sum+Number(y),0)
 return text.replace(/\r/g,'').split(/\n\s*\n/).flatMap(block=>{
  const m=block.match(/([\d:,.]+)\s*-->\s*([\d:,.]+).*\n([\s\S]+)/)
  if(!m)return []
  const a=seconds(m[1]),b=Math.min(duration,seconds(m[2])),line=m[3].replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim()
  return a>=0&&b>a&&line?[{a,b,text:line}]:[]
 }).sort((a,b)=>a.a-b.a)
}
function spokenPanel(refresh,playNow,rerender){
 let all=false
 const el=$('spokenList')
 function update(){
  const asset=pool[cuts[idx].id]
  const rows=asset.cues
  $('spokenStatus').textContent=asset.speechIssue||(!rows.length?'No transcript yet. Select the spoken language, retry or import subtitles.':rows.length+' lines · '+rows.filter(q=>q.keyLine).length+' highlighted')
  $('spokenAll').hidden=!rows.length
  $('spokenAll').textContent=all?'Best lines':'All lines'
  el.replaceChildren()
  const from=cuts[0].a,to=cuts.at(-1).b
  const chosen=rows.filter(q=>all||q.keyLine)
  if(!all)chosen.sort((x,y)=>Number(y.a>=from&&y.a<to)-Number(x.a>=from&&x.a<to))
  for(const q of chosen){
   const row=document.createElement('div')
   const button=(name,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=name;b.onclick=fn;row.append(b);return b}
   const at=cuts.findIndex(c=>c.id===asset.id&&q.a<c.b&&q.b>c.a)
   const jump=()=>{
    if(at<0)return use()
    seek(start(at)+Math.max(0,q.a-cuts[at].a)/cuts[at].rate);playNow()
   }
   function use(){
    const len=+$('inLength').value,a=Math.max(0,q.a-.1),b=Math.min(asset.duration,a+len)
    const clip=momentClip({c:{id:asset.id,offset:0,overlay:null,text:''},a,b,label:q.text,brightness:100},+$('inGain').value/100,$('inMute').checked)
    clip.hideCaptions=!$('inCaptions').checked
    clip.fitFrame=$('inFit').checked
    if(clip.fitFrame)clip.fx.endZoom=100
    edit(()=>{cuts=[clip];ratio.selectedIndex=1},0);aspect();refresh();playNow()
   }
   const line=button((at<0?'↗ ':'▶ ')+stamp(q.a)+'  '+q.text,jump)
   line.title=at<0?'Build a Reel from this line':'Play from here'
   if(q.keyLine)line.className='spokenBest'
   button(q.keyLine?'★':'☆',()=>{q.keyLine=!q.keyLine;draw();update()}).title='Toggle highlight'
   button('Edit',()=>{
    halt()
    const text=prompt('Correct this spoken line',q.text)?.trim()
    if(text){q.text=text.slice(0,400);render();draw();update()}
   })
   button('Start here',use)
   el.append(row)
  }
 }
 $('spokenAll').onclick=()=>{all=!all;update()}
 $('spokenImport').onclick=()=>$('spokenFile').click()
 $('spokenFile').onchange=async e=>{
  const file=e.target.files[0];e.target.value=''
  if(!file)return
  halt()
  const a=pool[cuts[idx].id],rows=subtitleRows(await file.text(),a.duration)
  if(!rows.length){$('spokenStatus').textContent='No matching timestamps in this file.';return}
  a.cues=spokenPhrases(rows);a.aiSpeech=false;a.speechIssue=''
  rankSpoken(a,$('inTopic').value);$('inCaptions').checked=true
  cuts.forEach(c=>c.hideCaptions=false)
  render();draw();rerender()
 }
 return update
}
