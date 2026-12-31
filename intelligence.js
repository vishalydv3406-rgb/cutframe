async function workstation(path,data){
 const r=await fetch('/api/'+path,{method:'POST',headers:{'X-Cutframe':'1','Content-Type':'application/json'},body:JSON.stringify(data)})
 if(!r.ok){let m=(await r.json()).detail;throw Error(typeof m==='string'?m:'Check model input and try again.')}
 return path==='art'?r.blob():r.json()
}
function modelPanel(){
 popup('<h3>Vision & motion</h3><p class="note">Motion cards render on this device from text and shapes. Local vision sends up to 12 stills and caption excerpts to your configured Ollama service. Local image generation uses Stable Diffusion WebUI.</p><textarea class="wide" id="brief" aria-label="Creative direction" maxlength="900"></textarea><div class="matchPanel"><label>Target length in seconds <input type="number" step=".1" min=".1" id="matchLength"></label><button class="accent" id="colorMatch">Match offline</button><p class="note">Describe a visual subject, such as “blue mountains”. Offline matching uses colour, detail and captions. Optional AI downloads model files from Hugging Face and code from jsDelivr. Media is processed in your browser. Allow a few hundred MB and keep this panel open.</p><button id="clipMatch">Download & match with CLIP</button><button id="localTitle">Download & write a title</button><button id="browserPlan">Download & plan with CLIP + headline AI</button><p>Target length sets the initial selection. Instructions such as “speed up the hook” can shorten it further. Review before applying.</p></div><p><button id="visionPlan">Use Ollama</button><button id="generateImage">Use Stable Diffusion</button><button id="modelTest">Test workstation models</button></p><label>Motion card style <select id="motionStyle"><option>Orbit</option><option>Sunrise</option><option>Blueprint</option></select></label><button class="accent" id="motionClip">Create 4 s clip</button><button id="illustrate">Draw scene from brief</button><p class="note">Try neon city, orange mountain sunset or blue night forest. Procedural artwork runs offline.</p><details><summary>Stable Diffusion without Docker</summary><p>Open the optional <a target="_blank" rel="noopener noreferrer" href="https://colab.research.google.com/github/vishalydv3406-rgb/cutframe/blob/main/CutFrame-Broll.ipynb">CutFrame notebook ↗</a> in a free Colab session if available. Google processes the prompt you enter there. No footage is needed. Download the PNG, then select it below.</p></details><input hidden type="file" accept="image/png,image/jpeg" id="stillInput"><button id="stillClip">Animate a PNG or JPEG</button><div id="drawing"></div><p id="modelLog" role="status"></p><a href="https://github.com/vishalydv3406-rgb/cutframe/blob/main/docs/ADVANCED.md" target="_blank" rel="noopener">Setup and limitations ↗</a>')
 const log=$('modelLog'),buttons=['visionPlan','generateImage','motionClip','colorMatch','clipMatch','localTitle','browserPlan','illustrate','modelTest','stillClip'].map($)
 $('brief').value=demo?'blue mountains':promptBox.value
 $('matchLength').value=Math.max(.1,Math.min(480,Math.floor(total()*4)/10))
 const idle=busy=>buttons.forEach((b,i)=>b.disabled=busy||(i<2||i===8)&&!onWorkstation)
 idle(false)
 buttons[9].onclick=()=>$('stillInput').click()
 $('stillInput').onchange=async e=>{
  const file=e.target.files[0];e.target.value=''
  if(!file)return
  if(!['image/png','image/jpeg'].includes(file.type)||file.size>20*1024*1024){log.textContent='Select a PNG or JPEG up to 20 MiB.';return}
  idle(true)
  let image
  try{
   image=await createImageBitmap(file,{resizeWidth:1280})
   const frame=document.createElement('canvas');frame.width=1280;frame.height=720
   const scale=Math.max(1280/image.width,720/image.height),w=image.width*scale,h=image.height*scale
   frame.getContext('2d').drawImage(image,(1280-w)/2,(720-h)/2,w,h)
   await motionCard('',log,frame)
  }catch(err){log.textContent=err.message}
  finally{image?.close();idle(false)}
 }
 buttons[8].hidden=!onWorkstation
 buttons[8].onclick=async()=>{idle(true);try{await checkLocalAI(log)}finally{idle(false)}}
 if(!onWorkstation)log.textContent='The direct model buttons need the workstation. Use browser AI here or open the optional image notebook.'
 async function launch(fn){
  const text=$('brief').value.trim()
  if(!text)return
  idle(true);log.textContent='Preparing…'
  try{await fn(text,log)}catch(e){log.textContent=e.message}finally{idle(false)}
 }
 buttons[0].onclick=()=>launch(visionEdit)
 buttons[1].onclick=()=>launch(async(text,log)=>{
  log.textContent='Waiting for local diffusion model…'
  const bitmap=await createImageBitmap(await workstation('art',{prompt:text}))
  try{if(log.isConnected&&modal.open)await motionCard(text,log,bitmap)}finally{bitmap.close()}
 })
 buttons[7].onclick=()=>launch(drawBrief)
 buttons[2].onclick=()=>launch(motionCard)
 for(const [i,m] of ['offline','clip','llm','director'].entries())buttons[i+3].onclick=()=>launch((t,l)=>browserMatch(t,l,m))
}
async function visionEdit(prompt,log){
 const shots=[],windows=[],n=Math.min(12,Math.max(1,Math.floor(total()/3)))
 let canvas=document.createElement('canvas');canvas.width=320;canvas.height=180
 const p=canvas.getContext('2d')
 for(let i=0;i<n;i++){
  if(!modal.open||!log.isConnected)return
  log.textContent='Sampling window '+(i+1)+' of '+n
  let a=i*total()/n,b=(i+1)*total()/n
  const c=range(cuts,(a+b)/2,b)[0],asset=pool[c.id]
  if(asset.art)scene(p,asset,c.a,320,180)
  else{await stillAt(asset.bv,c.a);p.drawImage(asset.bv,0,0,320,180)}
  shots.push({jpeg:canvas.toDataURL('image/jpeg',.7).split(',')[1],text:(c.text||asset.cues.filter(q=>q.a<c.b&&q.b>c.a).map(q=>q.text).join(' ')).slice(0,500)})
  windows.push([a,b])
 }
 log.textContent='Waiting for local model…'
 const result=await workstation('vision',{prompt,shots})
 if(!modal.open||!log.isConnected)return
 const ops=[{op:'story',ranges:result.order.map(i=>windows[i]),reason:result.reason}]
 if(result.hook)ops.push({op:'hook',seconds:15,rate:1.5})
 const target=parseEdit(prompt).find(s=>s.op==='select')
 if(target)ops.push(target)
 if(result.normalize)ops.push({op:'normalize'})
 if(result.shorts)ops.push({op:'shorts',count:3})
 modal.close();await direct(prompt,ops)
}
async function motionCard(text,log,image=null){
 const style=$('motionStyle').selectedIndex,canvas=document.createElement('canvas')
 canvas.width=1280;canvas.height=720
 const p=canvas.getContext('2d')
 const blob=await exactEncode(canvas,4,async t=>{
  if(!modal.open||!log.isConnected)throw Error('Cancelled')
  log.textContent='Rendering · '+Math.round(t*25)+'%'
  if(image){let k=1+t*.025;p.drawImage(image,640*(1-k),360*(1-k),1280*k,720*k);return}
  const base=['#18162f','#702747','#09255a'][style],accent=['#bb9bff','#ffcb76','#64e6ff'][style]
  p.fillStyle=base;p.fillRect(0,0,1280,720)
  p.save();p.strokeStyle=accent;p.lineWidth=2;p.globalAlpha=.5
  for(let i=0;i<22;i++){
   p.beginPath()
   if(!style)p.ellipse(960,345,130+13*i,125+i*6,t*.35+i*.08,0,Math.PI*2)
   if(style===1)p.arc(940,630-65*t,110+i*10,0,Math.PI*2)
   if(style===2){p.strokeRect(610+i*28,360-Math.sin(i*.6+t)*120,100,340);p.moveTo(i*62,0);p.lineTo(i*62,720)}
   p.stroke()
  }
  p.restore();p.fillStyle=accent;p.fillRect(84,205,Math.min(t*300,130),7)
  p.globalAlpha=Math.min(1,t*3,(4-t)*3);p.fillStyle='white';p.font='bold 78px sans-serif'
  const lines=['']
  for(let word of text.slice(0,112).split(/\s+/)){if(lines.at(-1).length+word.length>23&&lines.at(-1))lines.push('');lines[lines.length-1]+=word+' '}
  lines.slice(0,4).forEach((line,i)=>p.fillText(line,80,310+88*i+30*(1-p.globalAlpha),1100));p.globalAlpha=1
 })
 if(!modal.open||!log.isConnected)return
 const file=new File([blob],(image?'generated':'motion')+'-'+Date.now()+'.webm',{type:'video/webm'})
 log.textContent='Ready. Import replaces the illustrated demo or appends to your footage.'
 for(const [label,fn] of [['Save clip',()=>save(file,file.name)],['Import clip',()=>{modal.close();ingest([file])}]]){
  let b=document.createElement('button');b.textContent=label;b.onclick=fn;log.append(b)
 }
}

async function checkLocalAI(log){
 const report=[]
 const shots=['#d72432','#1654ff'].map(color=>{
  const c=document.createElement('canvas');c.width=320;c.height=180
  const g=c.getContext('2d');g.fillStyle=color;g.fillRect(0,0,320,180)
  return {text:'',jpeg:c.toDataURL('image/jpeg').split(',')[1]}
 })
 log.textContent='Ollama · checking two synthetic frames…'
 try{
  const plan=await workstation('vision',{shots,prompt:'Keep only the solid blue shot. Return its single zero-based shot ID. All other options false.'})
  report.push(plan.order.length===1&&plan.order[0]===1?'Ollama selected the blue frame.':'Ollama replied but missed the blue frame.')
 }catch(e){report.push('Ollama · '+e.message)}
 if(!modal.open||!log.isConnected)return
 log.textContent=report.join(' ')+' Testing image generation…'
 try{
  const image=await createImageBitmap(await workstation('art',{prompt:'A single blue mountain at sunrise, graphic landscape, no people, no text'}))
  report.push('Diffusion decoded a '+image.width+' × '+image.height+' image. Inspect the preview.')
  if(modal.open&&log.isConnected){
   const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height
   canvas.style.width='100%';canvas.getContext('2d').drawImage(image,0,0)
   $('drawing').replaceChildren(canvas)
  }
  image.close()
 }catch(e){report.push('Diffusion · '+e.message)}
 log.textContent=report.join(' ')
}
