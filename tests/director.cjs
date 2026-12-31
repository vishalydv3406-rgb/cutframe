const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const read=f=>fs.readFileSync(f,'utf8')
class Worker{
 postMessage(data){const scope=vm.createContext({postMessage:data=>this.onmessage({data})});vm.runInContext(read('rank.js'),scope);scope.onmessage({data})}
 terminate(){}
}
const src=read('studio.js')
const context=vm.createContext({Worker,assert,console,window:{},view:{getContext(){}},document:{createElement(){return {getContext(){}}}},structuredClone,setTimeout,setInterval,clearInterval})
vm.runInContext([src.slice(0,src.indexOf('function thumb')),src.slice(src.indexOf('function slice('),src.indexOf('function split(')),src.slice(src.indexOf('function range('),src.indexOf('ask.onsubmit')),read('tools.js'),read('director.js'),read('archive.js'),"const cloudHost='test'",read('parallel.js')].join('\n'),context)
vm.runInContext(`(async()=>{
 pool=[{id:0,name:'Interview',duration:10800,cues:[{a:0,b:2,text:'How?'},{a:3,b:5,text:'How?'}],analysis:{quiet:[[9,10]],max:.5},indexed:{scenes:Array.from({length:720},(_,i)=>({t:i*15,contrast:i%25,change:50}))}},{id:1,name:'Beach',duration:7,cues:[]},{id:2,name:'Architecture.mp4',duration:6,cues:[]}]
 cuts=[clip(0)]
 const title=await buildEdit(cuts,[{op:'headline',title:'Hello'}])
 assert.equal(title.list[0].text,'Hello')
 assert.equal(title.list[0].b,3)
 assert.equal(title.list[1].text,'')
 assert.equal(span(title.list),10800)
 const batchProject={cuts:[{...clip(2),overlay:1,followUp:3}],media:pool}
 for(let i=0;i<3;i++){
  const task=splitTask(batchProject,i)
  assert.equal(task.ids.join(','),'2,1')
  assert.equal(task.project.cuts[0].overlay,1)
  assert.equal(task.project.cuts[0].id,0)
  assert.equal(task.project.ratio,1)
  assert.equal(delivery(task.project.cuts),false)
  assert.equal(span(task.project.cuts),1.5)
 }
 const [primary,secondary]=distribute({data:{...batchProject,ratio:0},files:['unused','overlay','video']},discoverShorts(batchProject.cuts))
 assert.equal(primary.data.shorts.length,0)
 assert.equal(secondary.data.shorts.length,3)
 assert.equal(secondary.data.cuts[0].overlay,1)
 assert.equal(secondary.files.join(','),'video,overlay')
 assert.equal(secondary.data.shorts[2].end,span(secondary.data.cuts))
 const result=await buildEdit(cuts,parseEdit('Make this into an 8-minute YouTube video'))
 assert.equal(span(result.list),480)
 const ops=parseEdit('Tighten the first 15 seconds, remove repeated takes, add architecture B-roll, normalize dialogue, tighten pauses and create 3 Shorts after final render')
 assert.equal(ops.length,6)
 const plan=await buildEdit(cuts,ops)
 assert.equal(plan.notes.filter(n=>n.skip).length,0)
 assert.equal(plan.list[0].overlay,2)
 assert.equal(plan.list[0].vol,1.78)
 assert.equal(span(plan.list),10792)
 assert.equal(span(cuts),10800)
 assert.equal(discoverShorts(plan.list).length,3)
 assert.ok(delivery(plan.list))
 assert.equal(parseEdit('remove pauses longer than 2 seconds').length,1)
 pool[0].analysis.quiet=[[0,10800]]
 assert.equal(span((await buildEdit(cuts,parseEdit('remove pauses'))).list),10800)
 const batch=Array.from({length:600},(_,i)=>({...clip(0),a:i,b:i+1}))
 let ticks=0,timer=setInterval(()=>ticks++,1)
 const next=await buildEdit(batch,parseEdit('Normalize dialogue'))
 clearInterval(timer);assert.ok(ticks>0)
 assert.ok(next.list.every(c=>c.vol===1.78));assert.ok(batch.every(c=>c.vol===1))
 console.log('PASS 10800 → 480 s, six operations, Shorts, all-silent guard, 600 gain edits with',ticks,'timer ticks')
})()`,context).catch(e=>{console.error(e);process.exitCode=1})
