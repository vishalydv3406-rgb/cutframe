// Mono 16 kHz PCM. Group timbre across timed lines, without inferring identity.
const hann=Float64Array.from({length:400},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/399))
const edges=Array.from({length:25},(_,i)=>Math.floor(3*80**(i/24)+1e-8))
const cos=Float64Array.from({length:256},(_,i)=>Math.cos(-Math.PI*i/256))
const sin=Float64Array.from({length:256},(_,i)=>Math.sin(-Math.PI*i/256))
function spectrum(x,mean){
 const re=new Float64Array(512),im=new Float64Array(512)
 for(let i=0,j=0;i<400;i++){
  re[j]=(x[i]-mean)*hann[i]
  let bit=256
  while(j&bit){j^=bit;bit>>=1}
  j^=bit
 }
 for(let h=1;h<512;h*=2){
  for(let start=0;start<512;start+=2*h)for(let i=0;i<h;i++){
   const k=i*256/h,a=start+i,b=a+h
   const r=re[b]*cos[k]-im[b]*sin[k],s=re[b]*sin[k]+im[b]*cos[k]
   re[b]=re[a]-r;im[b]=im[a]-s;re[a]+=r;im[a]+=s
  }
 }
 const bins=[]
 for(let i=1;i<edges.length;i++){
  const l=edges[i-1],r=edges[i];if(r===l)continue
  let sum=0
  for(let j=l;j<r;j++)sum+=re[j]*re[j]+im[j]*im[j]
  bins.push(Math.log(1e-8+sum/(r-l)))
 }
 return bins
}
function features(audio){
 if(audio.length<2400)return null
 let frames=[],peak=0
 for(let i=0;i+400<=audio.length;i+=160){
  const x=audio.subarray(i,i+400);let avg=0,power=0
  for(let v of x){avg+=v;power+=v*v}
  power/=400;peak=Math.max(peak,power);frames.push({x,mean:avg/400,power})
 }
 const output=new Float64Array(26)
 let n=0
 for(const f of frames){
  if(f.power<=Math.max(1e-6,peak*.015))continue
  const bank=spectrum(f.x,f.mean)
  for(let i=0;i<13;i++){
   let coeff=0
   for(let j=0;j<bank.length;j++)coeff+=Math.cos(Math.PI/bank.length*(i+1)*(j+.5))*bank[j]
   coeff/=bank.length;output[i]+=coeff;output[i+13]+=coeff*coeff
  }
  n++
 }
 if(n<8)return null
 for(let i=0;i<13;i++){output[i]/=n;output[i+13]=Math.sqrt(Math.max(0,output[i+13]/n-output[i]**2))}
 const length=Math.hypot(...output)||1
 return output.map(v=>v/length)
}
function cluster(audio,cues,report){
 const centers=[]
 return cues.map((q,i)=>{
  if(i%20===0)report(i)
  const start=Math.max(0,Math.round(q.a*16000))
  const v=features(audio.subarray(start,Math.min(start+64000,Math.round(q.b*16000))))
  if(!v)return null
  const distances=centers.map(c=>1-v.reduce((s,x,j)=>s+x*c[j],0)/Math.max(Math.hypot(...c),1e-9))
  const best=Math.min(...distances)
  if(best>.1){if(centers.length>=8)return null;centers.push(v);return centers.length}
  const id=distances.indexOf(best)
  v.forEach((x,j)=>centers[id][j]+=x)
  return id+1
 })
}
self.onmessage=({data:{audio,cues}})=>{
 try{postMessage({groups:cluster(audio,cues,i=>postMessage({status:'Analyzing turn '+(i+1)+' / '+cues.length}))})}
 catch(e){postMessage({error:e.message})}
}
