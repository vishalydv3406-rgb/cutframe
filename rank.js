// Penalize repeated vocabulary and reward coverage across the source.
onmessage=({data:{samples,target}})=>{
 const picked=[],seen=new Set(),zones=new Set()
 samples.forEach((s,i)=>{s.words=s.sub.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu)||[];s.zone=Math.floor(8*i/samples.length)})
 while(target>.001&&samples.length){
 let best=-Infinity,index=0
 samples.forEach((s,i)=>{
 const novelty=s.words.filter(w=>!seen.has(w)).length
 const score=s.score+Math.min(20,novelty*2)+(zones.has(s.zone)?0:16)
 if(score>best){best=score;index=i}
 })
 let [s]=samples.splice(index,1);zones.add(s.zone);s.words.forEach(w=>seen.add(w))
 s.d=Math.min(target,s.d);target-=s.d;picked.push(s)
 }
 postMessage(picked.sort((a,b)=>a.t-b.t))
}
