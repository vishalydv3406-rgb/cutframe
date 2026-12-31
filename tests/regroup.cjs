const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const ctx=vm.createContext({self:{}})
vm.runInContext(fs.readFileSync('speaker.js','utf8'),ctx)
const rows=[[1,0],[0,1],null,[1,0],[0,1]].map(v=>v&&new Float32Array(v))
for(const n of [0,1,2,3,4,5,6]){
 const groups=ctx.regroup(rows,n)
 assert.equal(groups[2],null)
 assert.equal(groups[0],groups[3])
 assert.equal(groups[1],groups[4])
 assert.equal(new Set(groups.filter(Boolean)).size,n===1?1:2)
}
console.log('PASS cached grouping variants, duplicate voices and skipped turns')
