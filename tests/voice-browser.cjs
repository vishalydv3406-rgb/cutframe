const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),run=require('child_process').execFileSync
const ctx=vm.createContext({self:{}})
vm.runInContext(fs.readFileSync('voice-worker.js','utf8'),ctx)
const sentences=['Meet me by the river tonight','The building is almost ready','We can start the interview now','How did you get to this place','What comes after the first chapter','Please put the camera here','Watch how the light changes','With practice it becomes easier']
let cues=[],audio=[],at=0
for(let [i,t] of sentences.entries()){
 const b=run('ffmpeg',['-v','error','-f','lavfi','-i','flite=text='+t+':voice='+(i%2?'rms':'slt'),'-ar','16000','-f','s16le','pipe:1'])
 const samples=Array.from(new Int16Array(b.buffer,b.byteOffset,b.length/2),n=>n/32768)
 cues.push({a:at,b:at+samples.length/16000});at+=samples.length/16000;audio.push(samples)
}
const result=ctx.cluster(Float32Array.from(audio.flat()),cues,()=>{})
assert.deepEqual(Array.from(result),[1,2,1,2,1,2,1,2])
assert.equal(ctx.features(new Float32Array(32000)),null)
console.log('PASS two alternating synthetic voices, eight different sentences, silence')
