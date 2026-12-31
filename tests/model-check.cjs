const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict')
const log={isConnected:true},modal={open:true},ctx=vm.createContext({
 modal,document:{createElement:()=>({style:{},getContext:()=>({fillRect(){},drawImage(){}}),toDataURL:()=>',jpg'})},
 $:()=>({replaceChildren(){}}),createImageBitmap:async()=>({width:640,height:360,close(){}})
})
vm.runInContext(fs.readFileSync('intelligence.js','utf8'),ctx)
;(async()=>{
 ctx.workstation=async(path,data)=>{if(path==='vision'){assert.equal(data.shots.length,2);return {order:[1]}}return {}}
 await ctx.checkLocalAI(log)
 assert.match(log.textContent,/blue frame.*640 × 360/)
 ctx.workstation=async()=>{throw Error('unavailable')}
 await ctx.checkLocalAI(log)
 assert.match(log.textContent,/Ollama · unavailable.*Diffusion · unavailable/)
 console.log('PASS workstation check UI with mocked model responses')
})()
