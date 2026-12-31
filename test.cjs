// Run with node test.cjs. Exercise the production timeline functions without browser dependencies.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const code=fs.readFileSync('studio.js','utf8')
const context=vm.createContext({assert,structuredClone,window:{},view:{getContext(){}},document:{getElementById(){return {}}},console})
const functions=code.slice(0,code.indexOf('function thumb'))+
 code.slice(code.indexOf('function edit('),code.indexOf('function zoom('))+
 code.slice(code.indexOf('function range('),code.indexOf('async function highlights('))
vm.runInContext(functions+'\n'+fs.readFileSync('tools.js','utf8')+'\n'+` 
const ratio={selectedIndex:0};function aspect(){}
function halt(){}
function seek(t){pos=t}
pool=[{duration:10,cues:[{a:2,b:4,text:'First line'},{a:5,b:7,text:'First line'}]}]
cuts=[clip(0)]
assert.equal(total(),10)
assert.equal(spoken(cuts,true).length,1)
assert.equal(spoken(cuts,false).length,2)
assert.equal(range(cuts,3,6)[0].b,6)
pos=3;split()
assert.equal(cuts.length,2)
assert.equal(total(),10)
assert.equal(cuts[1].offset,3)
historyStep(past,future);assert.equal(cuts.length,1)
historyStep(future,past);assert.equal(cuts.length,2)
cuts=[{...clip(0),a:3,b:8,rate:2}]
assert.deepEqual(timelineCues().map(q=>[q.a,q.b]),[[0,.5],[1,2]])
assert.equal(srtTime(3601.237),'01:00:01,237')
let pcm=new Float32Array(16000*3).fill(.5);pcm.fill(0,16000,32000)
pool[0].analysis=analyze(pcm)
assert.deepEqual(pool[0].analysis.quiet,[[1.1,1.9]])
assert.equal(pool[0].analysis.peaks.length,60)
cuts=[{...clip(0),b:3}]
assert.equal(cutSilence(cuts).length,2)
assert.equal(cutSilence(cuts).reduce((n,c)=>n+lengthOf(c),0),2.2)
cuts=[{...clip(0),b:3,rate:2}];pos=.5;idx=0;trim('in')
assert.equal(cuts[0].a,1);assert.equal(total(),1)
`,context)
const worker=vm.createContext({postMessage:out=>{
 assert.equal(out.reduce((n,s)=>n+s.d,0),480)
 assert(out.every((s,i)=>i===0||out[i-1].t<s.t))
}})
vm.runInContext(fs.readFileSync('rank.js','utf8'),worker)
worker.onmessage({data:{samples:Array.from({length:180},(_,i)=>({t:i*60,d:60,sub:'topic '+i,score:i%10})),target:480}})
console.log('Timeline, audio, captions and ranking tests passed.')
vm.runInContext(fs.readFileSync('retrieval.js','utf8')+`
 const hits=lexRank([{name:'Lesson',text:'Binary search trees'},{name:'Lesson',text:'Travel planning'}],'binary search')
 assert(hits[0].score>.5&&hits[1].score===0)
 assert.equal(lexRank([{name:'Demo',text:'नमस्ते दुनिया'}],'दुनिया')[0].score>0,true)
`,context)
console.log('Keyword ranking and multilingual phrase checks passed.')
