// Optional browser-only master layers. Never serialize user audio or image data.
let bed=null,logoArt=null,logoSize=22,mixLevel=.18
function clearBed(){
 if(!bed)return
 bed.track.pause();bed.node.disconnect();bed.gain.disconnect()
 URL.revokeObjectURL(bed.track.src);bed=null
}
function clearLayers(){clearBed();logoArt=null}
async function syncBed(t){
 if(!bed)return
 const {track}=bed
 if(!Number.isFinite(track.duration)||!track.duration)throw Error('Audio is still loading.')
 if(track.paused||Math.abs(track.currentTime-t%track.duration)>.15)track.currentTime=t%track.duration
 await track.play()
}
function paintLogo(w,h){
 if(!logoArt||original&&!recording)return
 const k=Math.min(w*logoSize/100/logoArt.width,h*.45/logoArt.height)
 g.drawImage(logoArt,w*.96-logoArt.width*k,h*.04,logoArt.width*k,logoArt.height*k)
}
function layerPanel(){
 popup('<h3>Master layers</h3><p>Original song · Lift　120 BPM</p><label>Mix <input type="range" id="liftMix" min="0" max="100"></label><button id="applyLift">Apply song</button><button id="muteLift">Remove song</button><p class="note">An imported soundtrack takes priority over Lift. Use browser export for music.</p><hr><p>Use your own files. These layers play across the whole timeline and are included in browser recordings only. Reloading or opening another project clears them.</p><label>Looping soundtrack <input type="file" id="musicFile" accept="audio/*"></label><p id="musicName"></p><label>Mix level <input id="mixLevel" type="range" min="0" max="100"></label><button id="clearMusic">Remove audio</button><hr><label>Corner graphic <input type="file" id="logoFile" accept="image/png,image/jpeg,image/webp"></label><p><label>Width <input id="logoSize" type="range" min="5" max="55"></label><button id="clearLogo">Remove image</button></p><button class="accent" onclick="modal.close()">Done</button>')
 $('liftMix').value=Math.round(100*(cuts[0].reelMix??.3))
 const updateLift=n=>{modal.close();edit(()=>cuts=cuts.map(c=>({...c,reelMix:n})));msg(n?'Lift · '+Math.round(n*100)+'%':'Lift removed')}
 $('applyLift').onclick=()=>updateLift(+$('liftMix').value/100)
 $('muteLift').onclick=()=>updateLift(0)
 $('musicName').textContent=bed?.name||'No soundtrack'
 $('mixLevel').value=mixLevel*100;$('logoSize').value=logoSize
 $('mixLevel').oninput=e=>{mixLevel=e.target.value/100;if(bed)bed.gain.gain.value=mixLevel}
 $('logoSize').oninput=e=>{logoSize=+e.target.value;draw()}
 $('clearMusic').onclick=()=>{clearBed();$('musicFile').value='';$('musicName').textContent='No soundtrack'}
 $('clearLogo').onclick=()=>{logoArt=null;$('logoFile').value='';draw()}
 $('musicFile').onchange=e=>{
  let input=e.target,file=input.files[0];if(!file)return
  ctx??=new AudioContext();bus??=ctx.createMediaStreamDestination()
  let track=new Audio(URL.createObjectURL(file));track.loop=true
  track.onerror=()=>{URL.revokeObjectURL(track.src);if(input.isConnected)alert('Unsupported audio file.')}
  track.onloadedmetadata=()=>{
   if(!input.isConnected||file!==input.files[0]||!Number.isFinite(track.duration)){URL.revokeObjectURL(track.src);return}
   clearBed()
   let gain=ctx.createGain(),node=ctx.createMediaElementSource(track)
   node.connect(gain);gain.connect(bus);gain.connect(ctx.destination);gain.gain.value=mixLevel
   bed={track,node,gain,name:file.name};$('musicName').textContent=file.name
  }
 }
 $('logoFile').onchange=async e=>{
  let input=e.target,file=input.files[0];if(!file)return
  try{
   if(!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error()
   const image=await createImageBitmap(file,{resizeWidth:720})
   if(input.isConnected&&file===input.files[0]){logoArt=image;draw()}
  }catch{alert('Use a PNG, JPEG or WebP image.')}
 }
}
// Avoid an independent silent Web Audio clock for confirmed video-only MP4s.
// Keep audio whenever a box is unfamiliar, malformed, or too large to inspect.
async function videoOnly(file){
 if(file.type!=='video/mp4')return false
 try{
  for(let n=0,at=0;n<48&&at+8<=file.size;n++){
   const header=new DataView(await file.slice(at,at+8).arrayBuffer())
   const size=header.getUint32(0)
   if(size<8||at+size>file.size)return false
   if(header.getUint32(4)===0x6d6f6f76){
    if(size>4194304)return false
    const info=new TextDecoder('latin1').decode(await file.slice(at,at+size).arrayBuffer())
    return info.includes('vide')&&info.includes('hdlr')&&!info.includes('soun')
   }
   at+=size
  }
 }catch{}
 return false
}
