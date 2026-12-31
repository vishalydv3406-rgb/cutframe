const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict')
const pool=[{cues:[{a:61,b:72,text:'How to make chai?'},{a:73,b:120,text:'Boil the milk.'}],analysis:{quiet:[[0,60],[121,130]]}},{cues:[]}]
const api=vm.createContext({pool})
vm.runInContext(fs.readFileSync('moments.js','utf8'),api)
const src=(d,id=0)=>({id,a:0,b:d})
const [best]=api.momentChoices([src(130)],60,1,[],'chai')
assert.equal(best.a,60)
assert.equal(best.b,120)
assert.equal(best.matches,1)
assert.equal(api.momentClip(best,.3,false).rate,1)
for(const list of [[src(180)],[src(97)],[src(180),src(5,1)],[src(62),src(63,1)]]){
 const picks=api.momentChoices(list,60,3)
 assert.equal(picks.length,3)
 for(const x of picks){
  assert.ok(x.a>=0&&x.b<=x.c.b&&x.b-x.a<=60.001)
  for(const y of picks)if(y!==x&&x.c===y.c)assert.ok(y.a>=x.b-.001||x.a>=y.b-.001)
 }
}
assert.equal(api.momentChoices([src(27)],60,1)[0].b,27)
console.log('PASS continuous window, transcript keyword, short sources and three disjoint ranges')
pool.push({cues:[{a:0,b:9,text:'How did we lose the match?'},{a:9,b:28,text:'We forgot to defend.'},{a:28,b:56,text:'That is what made the difference.'},{a:56.1,b:78,text:'Now for the next game.'}]})
const part={id:2,a:0,b:60}
const finished=api.finishMoment({a:0,b:60,c:part},[{x:1,center:.2,light:91},{x:55,center:.7,light:120}])
assert.ok(finished.b>=56&&finished.b<56.15)
const result=api.momentClip(finished,.2,false)
assert.ok(api.focusAt(result,1)<.5&&api.focusAt(result,55)>.5)
assert.ok(api.reelEnvelope(result,4,4,56)<.5)
assert.equal(api.reelEnvelope(result,55.99,56,56),0)
const frames=[0,0,1,1].map(n=>({color:[n,n,n]}))
api.sceneGroups(frames)
assert.equal(frames[0].scene,frames[1].scene)
assert.notEqual(frames[0].scene,frames[3].scene)
console.log('PASS sentence ending, focus shifts, music ducking, outro fade and scene clustering')
pool.push({aiSpeech:true,analysis:{quiet:[[.1,23.1],[33,35],[47.95,96]]},cues:[{a:23.2,b:28,text:'Why do people keep watching?'},{a:29,b:47.86,text:'Tell them one story.'}]})
const selected=api.momentChoices([src(96,3)],60,1)[0]
assert.equal(selected.a,23)
assert.ok(selected.b>=47.95&&selected.b<=48.2)
assert.deepEqual([...api.speechBounds({analysis:{quiet:[[.1,60]]}},0,60)],[0,60])
console.log('PASS silent intro and outro removed, interior pause intact, silent footage preserved')
