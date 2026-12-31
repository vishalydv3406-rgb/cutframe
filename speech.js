// Recognition only. Audio remains in this worker. Process in bounded windows so
// slow devices can report progress and keep previously decoded lines on failure.
self.onmessage=async({data:{audio,language,model}})=>{
 let cues=[]
 try{
  const {pipeline,env}=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2/dist/transformers.min.js')
  env.allowLocalModels=false
  env.backends.onnx.wasm.numThreads=1
  const asr=await pipeline('automatic-speech-recognition','onnx-community/whisper-'+model,{
   device:'wasm',dtype:'q8',progress_callback:e=>{
    if(e.status==='progress')postMessage({status:'Loading '+model+' · '+e.file+' · '+(Number.isFinite(e.progress)?Math.floor(e.progress)+'%':Math.round(e.loaded/1048576)+' MB')})
   }
  })
  const hz=16000,windowSize=hz*26
  let i=0
  while(i<audio.length){
   let end=Math.min(audio.length,i+windowSize)
   if(end<audio.length){
    let min=Infinity,split=end
    for(let j=end-hz*4;j<end-hz*.1;j+=800){
     let energy=0
     for(let k=j;k<j+1600;k+=4)energy+=audio[k]*audio[k]
     if(energy<=min){min=energy;split=j+800}
    }
    end=split
   }
   const part=audio.subarray(i,end)
   postMessage({status:'Transcribing · '+Math.round(i/hz)+'–'+Math.ceil(end/hz)+' s of '+Math.ceil(audio.length/hz)+' s'})
   const result=await asr(part,{return_timestamps:true,task:'transcribe',...(language?{language}:{})})
   const chunks=result.chunks||[],before=cues.length
   for(const q of chunks){
    const a=i/hz+(q.timestamp?.[0]??0),b=Math.min(end/hz,i/hz+(q.timestamp?.[1]??part.length/hz))
    const text=q.text?.trim()
    if(b>a&&text)cues.push({a,b,text})
   }
   if(before===cues.length&&result.text?.trim())cues.push({a:i/hz,b:end/hz,text:result.text.trim()})
   if(cues.length)postMessage({partial:cues.length,status:cues.length+' passages recognized',latest:cues.at(-1)})
   i=end
  }
  postMessage({cues})
 }catch(e){postMessage(cues.length?{cues,incomplete:true}:{error:String(e.message||e)})}
}
