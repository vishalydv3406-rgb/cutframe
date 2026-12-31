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
