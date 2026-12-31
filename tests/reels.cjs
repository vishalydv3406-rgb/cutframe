const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict')
const read=f=>fs.readFileSync(f,'utf8'),src=read('studio.js')
const ctx=vm.createContext({assert,console,structuredClone,window:{},view:{getContext(){}}})
vm.runInContext([src.slice(0,src.indexOf('function thumb')),src.slice(src.indexOf('function edit('),src.indexOf('function zoom(')),src.slice(src.indexOf('function range('),src.indexOf('function spoken(')),read('director.js'),read('reels.js'),`
const ratio={selectedIndex:0},bed=null
function seek(t){pos=t}
function halt(){}
function aspect(){}
function autosave(){}
function documentDummy(){}
pool=[{duration:90,cues:[]},{duration:40,cues:[]}]
cuts=[{...clip(0),overlay:1,followUp:3}]
const raw=clone(cuts)
for(const [style,len] of [['pulse',2],['cinema',4],['story',6]]){
 const samples=Array.from({length:Math.floor(90/len)},(_,i)=>({at:i*len,len,score:i===2?10:1}))
 const plan=reelPlan(cuts,samples,{style,seconds:15,hook:'Best moment',mix:.3})
 assert.equal(plan.shots[0].at,2*len)
 assert.equal(plan.clips[0].text,'Best moment')
 assert.equal(plan.clips[0].offset,2*len)
 assert.equal(span(plan.clips),15)
 assert.ok(!delivery(plan.clips))
 assert.equal(JSON.stringify(cuts),JSON.stringify(raw))
 edit(()=>{cuts=plan.clips;ratio.selectedIndex=1},0)
 assert.ok(hasLift())
 historyStep(past,future)
 assert.equal(ratio.selectedIndex,0);assert.equal(JSON.stringify(cuts),JSON.stringify(raw));assert.ok(!hasLift())
 historyStep(future,past)
 assert.equal(ratio.selectedIndex,1);assert.equal(span(cuts),15);assert.ok(hasLift())
 historyStep(past,future)
}
const short=reelPlan([clip(0)],[{at:1,len:1.4,score:1}],{style:'pulse',seconds:15,hook:'',mix:0})
assert.equal(short.clips.length,1)
assert.equal(short.clips[0].reelMix,0)
console.log('PASS vertical edit, beat cuts, hook ordering, duration, overlay offsets, mix and undo/redo')
`].join('\n').replace("const msg=s=>$('log').textContent=s","const msg=()=>{}"),ctx)
