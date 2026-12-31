const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const read=f=>fs.readFileSync(f,'utf8'),src=read('studio.js')
const ctx=vm.createContext({assert,console,structuredClone,window:{},view:{getContext(){}}})
vm.runInContext([src.slice(0,src.indexOf('function thumb')),src.slice(src.indexOf('function slice('),src.indexOf('function split(')),src.slice(src.indexOf('function range('),src.indexOf('async function highlights(')),read('director.js'),read('tools.js'),read('reels.js'),read('auto.js'),`
const beat=new Float32Array(16000*10)
for(let i=0;i<beat.length;i+=8000)beat.fill(1,i,i+800)
assert.equal(bpmEstimate(beat,16000),120)
assert.equal(bpmEstimate(new Float32Array(16000*10),16000),0)
pool=[{duration:90,cues:[],analysis:{max:.65,quiet:[[3,5]]}}]
cuts=[clip(0)]
const samples=Array.from({length:45},(_,i)=>({at:i*2,len:2,score:i}))
const plans=splitAutoPlans(cuts,samples,15,'pulse',0,true)
assert.equal(plans.length,3)
for(const [i,p] of plans.entries()){
 assert.equal(span(p.clips),15)
 assert.ok(p.clips.every(c=>c.a>=30*i&&c.b<=30*(i+1)&&!c.vol))
}
const story=quickPlan(cuts,samples,15,'story',.2,false)
assert.ok(story.clips.every((c,i)=>!i||c.a>=story.clips[i-1].b))
const short=[{...clip(0),b:10}]
const thirds=splitAutoPlans(short,samples.slice(0,5),15,'pulse',0,true)
for(const p of thirds)assert.ok(Math.abs(span(p.clips)-10/3)<.001)
assert.equal(span(cuts),90)
assert.equal(span(cutSilence(cuts,.75)),88)
console.log('PASS music tempo, source mute, three independent time ranges and pause removal')
`].join('\n'),ctx)
