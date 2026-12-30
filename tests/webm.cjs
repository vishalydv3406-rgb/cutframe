const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),run=require('child_process').execFileSync
const ctx=vm.createContext({Blob});vm.runInContext(fs.readFileSync('precise.js','utf8'),ctx)
const ivf=run('ffmpeg',['-v','error','-f','lavfi','-i','testsrc2=size=160x90:rate=30:duration=2','-c:v','libvpx','-threads','2','-g','30','-f','ivf','pipe:1'])
let packets=[]
for(let i=32;i<ivf.length;){
 let len=ivf.readUInt32LE(i)
 packets.push({track:1,data:ivf.subarray(i+12,i+12+len),t:Math.round(packets.length/30*1000),key:!(ivf[i+12]&1)})
 i+=12+len
}
;(async()=>{
 const input=Buffer.from(await ctx.webmFile(160,90,2,packets,false).arrayBuffer())
 const p=JSON.parse(run('ffprobe',['-v','error','-count_frames','-show_entries','stream=nb_read_frames,codec_name:format=duration','-of','json','pipe:0'],{input}))
 assert.equal(+p.streams[0].nb_read_frames,60)
 assert.equal(+p.format.duration,2)
 console.log(p)
})()
