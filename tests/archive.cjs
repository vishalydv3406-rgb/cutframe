const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const c=vm.createContext({Blob,File,TextEncoder})
vm.runInContext(fs.readFileSync('archive.js','utf8'),c)
;(async()=>{
 const files=[new File(['foo'],'a.mp4'),new File(['bar'],'b.webm')],project={media:files.map(f=>({name:f.name})),cuts:[{id:1,text:'नमस्ते'}]}
 const blob=c.packProject(project,files)
 const restored=await c.unpackProject(blob)
 assert.equal(await restored.files[1].text(),'bar')
 assert.equal(restored.project.cuts[0].text,project.cuts[0].text)
 await assert.rejects(c.unpackProject(blob.slice(0,-1)))
 await assert.rejects(c.unpackProject(new Blob(['invalid'])))
 console.log('PASS portable media, Unicode timeline and truncation guard')
})()
