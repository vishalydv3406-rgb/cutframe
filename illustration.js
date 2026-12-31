// Seeded vector scene generator. All shapes are drawn at export resolution.
function sketch(text){
 const canvas=document.createElement('canvas')
 canvas.width=1280;canvas.height=720
 const p=canvas.getContext('2d'),city=/city|skyline|neon|tower|architecture/i.test(text)
 const night=/moon|night|neon|star/i.test(text),forest=/forest|pine|tree/i.test(text)
 let seed=42
 for(const ch of text)seed=Math.imul(seed^ch.codePointAt(0),16777619)
 const r=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
 const [top,glow,ink,light]=/orange|gold|sunset|red/i.test(text)?['#512459','#ff9045','#281436','#ffed97']:night?['#090d38','#a24dd6','#090927','#76ffff']:['#153e87','#8feada','#092345','#fffbd1']
 const sky=p.createLinearGradient(0,0,0,510)
 sky.addColorStop(0,top);sky.addColorStop(1,glow)
 p.fillStyle=sky;p.fillRect(0,0,1280,720)
 if(night)for(let i=0;i<360;i++){p.fillStyle=light;p.globalAlpha=r();p.fillRect(r()*1280,r()*370,2,2)}
 p.globalAlpha=1
 const sun=260+r()*760
 p.shadowBlur=65;p.shadowColor=light;p.fillStyle=light;p.beginPath();p.arc(sun,202,75,0,7);p.fill();p.shadowBlur=0
 for(let j=0;j<4;j++){
  p.globalAlpha=.28+j*.235
  const phase=r()*6
  for(let x=0;x<1280;){
   const y=320+54*j+52*Math.sin(x*.009+phase)+19*Math.sin(x*.028)+r()*7
   p.fillStyle=ink
   if(city){
    const w=25+r()*75,h=35+r()*215,roof=y-h+80
    p.fillRect(x,roof,w,530-roof)
    p.fillRect(x+w*.4,roof-12,w*.35,13)
    if(r()>.6)p.fillRect(x+w*.51,roof-52,2,48)
    p.fillStyle=r()>.5?glow:light
    for(let dx=5;dx<w-6;dx+=10)for(let u=roof+10;u<510;u+=12)if(r()>.7)p.fillRect(x+dx,u,4,5)
    x+=w+3
   }else{
    p.fillRect(x,y,3,540-y)
    if(forest&&j>=2&&r()>.78){
     const h=20+r()*85
     p.beginPath();p.moveTo(x,y-h);p.lineTo(x-12,y+12);p.lineTo(x+12,y+12);p.fill()
    }
    x+=2
   }
  }
 }
 p.globalAlpha=1;p.fillStyle=ink;p.fillRect(0,510,1280,210)
 p.save();p.translate(0,800);p.scale(1,-.57);p.globalAlpha=.56
 p.drawImage(canvas,0,0,1280,510,0,0,1280,510);p.restore()
 for(let i=0;i<2100;i++){
  const x=r()*1280
  p.fillStyle=Math.abs(x-sun)<80*r()?light:glow
  p.globalAlpha=r()*.44;p.fillRect(x,510+r()*210,r()*58,1+r()*2)
 }
 p.globalAlpha=1;return canvas
}
function drawBrief(text,log){
 const canvas=sketch(text),box=$('drawing')
 canvas.style.cssText='width:100%;border-radius:12px'
 box.replaceChildren(canvas);log.textContent='Original illustration · 1280 × 720'
 const png=document.createElement('button'),clip=document.createElement('button')
 png.textContent='Save PNG';clip.textContent='Animate 4 s'
 png.onclick=()=>canvas.toBlob(blob=>save(blob,'scene.png'))
 clip.onclick=async()=>{
  if(clip.disabled)return
  clip.disabled=true
  try{await motionCard(text,log,canvas)}catch(e){log.textContent=e.message}finally{clip.disabled=false}
 }
 box.append(png,clip)
}
