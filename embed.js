self.onmessage=async({data:{query,texts}})=>{
 try{
  const {pipeline,env}=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2/dist/transformers.min.js')
  env.allowLocalModels=false;env.backends.onnx.wasm.numThreads=1
  const encode=await pipeline('feature-extraction','Xenova/all-MiniLM-L6-v2',{dtype:'q8',device:'wasm'})
  const options={pooling:'mean',normalize:true}
  const q=(await encode([query],options)).data,scores=[]
  for(let i=0;i<texts.length;i+=12){
   postMessage({message:'Indexing '+i+' / '+texts.length})
   let rows=(await encode(texts.slice(i,i+12),options)).tolist()
   for(let row of rows)scores.push(row.reduce((s,v,k)=>s+v*q[k],0))
  }
  postMessage({scores})
 }catch{postMessage({message:'Model unavailable · keyword results only'})}
}
