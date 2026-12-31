// Public benchmark only. No project inputs, recordings or reference transcripts are posted.
async function conversationCheck(){
 const start=Number(document.getElementById('callOffset').value)
 if(!Number.isInteger(start)||start<0||start>999)return
 const report=document.getElementById('callReport')
 const buttons=[test,document.getElementById('calls')]
 buttons.forEach(b=>b.disabled=true)
 report.replaceChildren()
 const totals=[0,0,0],rows=[]
 let n=0
 try{
  for(let index=start;index<start+3;index++){
   progress.textContent='Requesting public conversation '+(index+1)+'…'
   const item=document.createElement('p')
   report.append(item)
   item.textContent='Conversation '+(index+1)+' · loading'
   try{
    const res=await fetch('https://datasets-server.huggingface.co/rows?dataset=apptek-com%2Fapptek_callcenter_dialogues&config=diarization&split=test&offset='+index+'&length=1',{credentials:'omit',signal:AbortSignal.timeout(45000)})
    if(!res.ok)throw Error('Dataset metadata unavailable ('+res.status+')')
    const row=(await res.json()).rows?.[0]?.row
    if(!row||!Array.isArray(row.segments))throw Error('No labelled call in this row.')
    const url=new URL(row.audio?.[0]?.src||row.audio?.src)
    if(url.protocol!=='https:'||!/(^|\.)huggingface\.co$/.test(url.hostname))throw Error('Unexpected audio host.')
    progress.textContent='Decoding conversation '+(index+1)+'…'
    const source=await fetch(url,{credentials:'omit',signal:AbortSignal.timeout(90000)})
    if(!source.ok)throw Error('Audio unavailable ('+source.status+')')
    const samples=(await new OfflineAudioContext(1,1,16000).decodeAudioData(await source.arrayBuffer())).getChannelData(0)
    const cues=row.segments.slice(0,24).map(s=>({name:s.speaker_id,a:s.start,b:s.end}))
    if(new Set(cues.map(c=>c.name)).size!==2||cues.some(c=>!c.name||!(c.a>=0&&c.b>c.a&&c.b<=samples.length/16000+.1)))throw Error('Expected two labelled speakers within the first 24 turns.')
    const audio=samples.slice(0,Math.ceil(16000*Math.max(...cues.map(c=>c.b))))
    const {groups:basic}=await run('voice-worker.js',audio,cues)
    const {groups:known,auto}=await run('speaker.js?v=24',audio,cues)
    const scores=[basic,known,auto].map(groups=>parseInt(compare(cues,groups),10))
    n+=cues.length;scores.forEach((v,i)=>totals[i]+=v)
    rows.push({index,turns:cues.length,basic:scores[0],known:scores[1],automatic:scores[2],groups:new Set(auto.filter(Boolean)).size})
    item.textContent='Call '+(index+1)+' · '+cues.length+' turns · Basic '+scores[0]+' · Known '+scores[1]+' · Auto '+scores[2]+' ('+rows.at(-1).groups+' groups)'
   }catch(e){item.textContent='Call '+(index+1)+' · '+progress.textContent+' '+e.message}
  }
  progress.textContent=rows.length+' of 3 calls scored'
  if(n){
   const summary=document.createElement('strong')
   summary.textContent='Across '+n+' turns · Basic '+totals[0]+' · Known '+totals[1]+' · Auto '+totals[2]
   const download=document.createElement('button')
   download.textContent='Save results'
   download.onclick=()=>{
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([JSON.stringify({dataset:'apptek-com/apptek_callcenter_dialogues',split:'diarization/test',rows},null,2)],{type:'application/json'}))
    a.download='speaker-scores.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
   }
   report.append(summary,document.createElement('br'),download)
  }
 }finally{buttons.forEach(b=>b.disabled=false)}
}
