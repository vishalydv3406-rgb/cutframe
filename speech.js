// The automatic editor allows skipping transcription. The worker receives mono PCM, never the video file.
self.onmessage=async({data:{audio,language,model}})=>{
 try{
  const {pipeline,env}=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2/dist/transformers.min.js')
  env.allowLocalModels=false
  env.backends.onnx.wasm.numThreads=1
  const asr=await pipeline('automatic-speech-recognition','onnx-community/whisper-'+model,{
   device:'wasm',dtype:'q8',progress_callback:e=>{
    if(e.status==='progress')postMessage({status:'Downloading '+e.file+' · '+Math.floor(e.progress)+'%'})
   }
  })
  let cues=[]
  for(let i=0;i<audio.length;i+=16000*120){
   postMessage({status:'Transcribing · '+Math.floor(i*100/audio.length)+'%'})
   const result=await asr(audio.subarray(i,i+16000*120),{
    chunk_length_s:30,stride_length_s:5,return_timestamps:true,task:'transcribe',...(language?{language}:{})
   })
   for(let q of result.chunks||[]){
    const a=i/16000+(q.timestamp[0]??0),b=Math.min(audio.length/16000,i/16000+(q.timestamp[1]??120))
    if(b>a&&q.text.trim())cues.push({a,b,text:q.text.trim()})
   }
  }
  postMessage({cues})
 }catch(e){postMessage({error:String(e.message||e)})}
}
