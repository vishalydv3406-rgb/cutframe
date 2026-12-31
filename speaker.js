// Spherical k-means with farthest-point seeds. Labels are anonymous and per source.
function regroup(rows,k){
 const vectors=rows.filter(Boolean)
 if(!vectors.length)return rows.map(()=>null)
 const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0)
 const unit=v=>{const n=Math.hypot(...v)||1;return v.map(x=>x/n)}
 const centers=[vectors[Math.floor(vectors.length/2)]]
 while(centers.length<Math.min(k||8,vectors.length)){
  let best=1,next
  for(const v of vectors){
   const sim=Math.max(...centers.map(c=>dot(c,v)))
   if(sim<best){best=sim;next=v}
  }
  if(!next||best>.99999||!k&&best>.22)break
  centers.push(next)
 }
 const assign=v=>{
  const s=centers.map(c=>dot(c,v))
  return s.indexOf(Math.max(...s))
 }
 for(let round=0;round<10;round++){
  const sums=centers.map(c=>new Float32Array(c.length))
  for(const v of vectors){let sum=sums[assign(v)];for(let i=0;i<v.length;i++)sum[i]+=v[i]}
  sums.forEach((s,i)=>{if(Math.hypot(...s))centers[i]=unit(s)})
 }
 return rows.map(v=>v?assign(v)+1:null)
}
self.onmessage=async({data:{audio,cues,count,benchmark,preview}})=>{
 try{
  postMessage({status:'Loading ECAPA speaker model…'})
  const ort=await import('https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/ort.min.mjs')
  ort.env.wasm.wasmPaths='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/'
  ort.env.wasm.numThreads=1
  const url='https://huggingface.co/Pawls2theWall/equivl-ecapa-voxceleb-onnx/resolve/main/model_fp16.onnx'
  const r=await fetch(url,{credentials:'omit',cache:'force-cache'})
  if(!r.ok)throw Error('Model unavailable ('+r.status+')')
  const session=await ort.InferenceSession.create(await r.arrayBuffer(),{executionProviders:['wasm']})
  const vectors=[]
  for(const [i,c] of cues.entries()){
   postMessage({status:'Comparing speech '+(i+1)+' of '+cues.length})
   let start=Math.max(0,Math.round(c.a*16000)),end=Math.min(audio.length,Math.round(c.b*16000),start+64000)
   if(end-start<4000){vectors.push(null);continue}
   const a=audio.slice(start,end)
   if(a.reduce((s,v)=>s+v*v,0)/a.length<1e-6){vectors.push(null);continue}
   const x=await session.run({[session.inputNames[0]]:new ort.Tensor('float32',a,[1,a.length])})
   const v=x[session.outputNames[0]].data,n=Math.hypot(...v)
   vectors.push(n&&Number.isFinite(n)?v.map(z=>z/n):null)
  }
  const variants=preview?Array.from({length:7},(_,k)=>regroup(vectors,k)):null
  postMessage({groups:variants?variants[count]:regroup(vectors,count),auto:benchmark?regroup(vectors,0):undefined,variants})
  await session.release()
 }catch(e){postMessage({error:String(e.message||e).slice(0,220)})}
}
