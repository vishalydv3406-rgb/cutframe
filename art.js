// Paint each original landscape once, then move the camera at preview time.
function landscape(seed){
 const c=document.createElement('canvas');c.width=1500;c.height=900
 let g=c.getContext('2d'),s=seed+13,rand=()=> (s=s*16807%2147483647)/2147483647
 const [sky,haze,sun,rock]=[
 ['#70446c','#ffad6b','#fff1ae','#271735'],['#22526b','#f7b887','#fff7d8','#092337'],
 ['#293463','#d98e96','#ffe3b2','#141433'],['#ad483e','#ffbc5c','#fff7ae','#311522'],
 ['#105969','#bad4b4','#fffad5','#071f24'],['#281d55','#df7484','#ffe4ca','#100e25']][seed]
 let a=g.createLinearGradient(0,0,0,540);a.addColorStop(0,sky);a.addColorStop(.92,haze)
 g.fillStyle=a;g.fillRect(0,0,1500,900)
 let x0=[990,500,760,390,1100,770][seed]
 g.fillStyle=sun;g.shadowBlur=90;g.shadowColor=haze;g.beginPath();g.arc(x0,337,seed%2?87:125,0,7);g.fill();g.shadowBlur=0
 for(let i=0;i<80;i++){g.fillStyle=haze+'30';g.fillRect(rand()*1500,100+rand()*370,rand()*320,rand()*5)}
 for(let j=0;j<7;j++){
  g.fillStyle=haze;let points=[]
  for(let x=0;x<=1500;x+=2){
   let y=365+j*69+100*Math.sin(x*.004+j*4+seed)+50*Math.sin(x*.013+j)+13*Math.cos(x*.044)+rand()*9
   points.push([x,y])
  }
  g.beginPath();g.moveTo(0,900);points.forEach(p=>g.lineTo(...p));g.lineTo(1500,900);g.closePath();g.fill()
  g.fillStyle=rock;g.globalAlpha=(j+1)/7;g.fill();g.globalAlpha=1
  if(j>=5)for(let [x,y] of points){
   let h=(j==5?35:85)*rand()+10+Math.pow(Math.abs(x-750)/750,8)*j*39
   g.fillStyle=rock;for(let k=0;k<7;k++){let v=y-h+k*h*.12,w=h*(.035+.014*k);g.beginPath();g.moveTo(x,v);g.lineTo(x-w,v+h*.32);g.lineTo(x+w,v+h*.32);g.fill()}
  }
 }
 let pixels=g.getImageData(0,0,1500,900),d=pixels.data
 for(let i=0;i<d.length;i+=4){let v=rand()*13-6;d[i]+=v;d[i+1]+=v;d[i+2]+=v}
 g.putImageData(pixels,0,0);return c
}
function scene(g,a,t,w,h){
 let z=Math.max(w/1500,h/900)*(1.07+.08*Math.sin(t*.14)),x=(w-1500*z)/2
 g.drawImage(a.art,x,(h-900*z)/2,1500*z,900*z)
 g.strokeStyle='#211729';g.lineWidth=2
 for(let i=0;i<9;i++){
 let u=w*(.49+.022*i+t*.013)%w,v=h*(.22+Math.sin(i*33)*.042),f=6*Math.sin(t*4+i)
 g.beginPath();g.moveTo(u-10,v-f);g.quadraticCurveTo(u-3,v-3,u,v+3);g.quadraticCurveTo(u+4,v-4,u+10,v-f);g.stroke()
 }
 if(a.id===0){
 g.textAlign='center';g.fillStyle='#fff8ec';g.shadowColor='#24193580';g.shadowBlur=12
 g.font='bold '+w*.015+'px Arial';g.fillText('A   F I E L D   J O U R N A L     /     0 1',w/2,h*.418)
 g.font='italic '+w*.108+'px Georgia,serif';g.fillText('Into the Wild',w/2,h*.595);g.shadowBlur=0
 }
}
