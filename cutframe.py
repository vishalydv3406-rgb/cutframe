"""Offline companion. Run with Python 3.10+ and FFmpeg on PATH."""
import os, argparse, json, subprocess, tempfile
from pathlib import Path

def run(*args):
    subprocess.run(['ffmpeg','-nostdin','-v','error','-y',*map(str,args)],check=True)

def transcribe(source, model):
    from faster_whisper import WhisperModel
    def stamp(t):
        s,ms=divmod(round(t*1000),1000)
        m,s=divmod(s,60)
        return f'{m//60:02}:{m%60:02}:{s:02},{ms:03}'
    segments,_=WhisperModel(model,device='cpu',compute_type='int8').transcribe(str(source),vad_filter=True)
    with source.with_suffix('.srt').open('x',encoding='utf8') as f:
        for i,q in enumerate(segments,1):
            print(f'{i}\n{stamp(q.start)} --> {stamp(q.end)}\n{q.text.strip()}\n',file=f,flush=True)

def media_args(path):
    # Force a local container demuxer for server-managed slots.
    if path.suffix!='.media':return []
    with path.open('rb') as f:header=f.read(16)
    return ['-protocol_whitelist','file','-f','mov' if header[4:8]==b'ftyp' else 'matroska']

def render(project, output, normalize):
    data=json.loads(project.read_text(encoding='utf8'))
    if data['demo']: raise ValueError('Export the illustrated demo in the browser.')
    if output.exists(): raise FileExistsError(output)
    w,h=[(1280,720),(720,1280),(720,720)][data['ratio']]
    fit=(f'scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h}' if w<h else
         f'scale={w}:{h}:force_original_aspect_ratio=decrease,pad={w}:{h}:(ow-iw)/2:(oh-ih)/2')
    hosted=os.getenv('CUTFRAME_CLOUD')=='1'
    encode=['-preset','ultrafast','-crf','24','-maxrate','2400k','-bufsize','4800k'] if hosted else ['-preset','veryfast']
    sources=[]
    for item in data['media']:
        path=(project.parent/item['name']).resolve()
        if path.parent!=project.parent.resolve() or not path.is_file(): raise ValueError(item['name'])
        if hosted:
            size=subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=width,height','-of','csv=p=0',*media_args(path),str(path)],timeout=15)
            width,height=map(int,size.strip().split(b',')[:2])
            if width*height>3840*2160:raise ValueError('Source exceeds 4K')
        audio=subprocess.check_output(['ffprobe','-v','error','-select_streams','a:0','-show_entries','stream=index','-of','csv=p=0',*media_args(path),str(path)])
        sources.append((path,bool(audio.strip())))
    with tempfile.TemporaryDirectory() as tmp:
        root=Path(tmp)
        parts=[]
        for i,c in enumerate(data['cuts']):
            path,audio=sources[c['id']]
            speed=float(c['rate'])
            a,b=float(c['a']),float(c['b'])
            duration=(b-a)/speed
            inputs=['-threads',2,'-ss',a,'-t',b-a,*media_args(path),'-i',path]
            filters=[f'[0:v]setpts=(PTS-STARTPTS)/{speed},{fit},setsar=1,fps=30[base]']
            vid='[base]'
            if c['overlay'] is not None:
                overlay=sources[c['overlay']][0]
                inputs+=['-threads',2,'-ss',float(c['offset']),'-t',duration,*media_args(overlay),'-i',overlay]
                pip=min(80,max(0,float(c.get('fx',{}).get('pip',0))))
                size=max(2,round(w*pip/200)*2)
                height=max(2,round(size*9/32)*2)
                overlay_fit=f'scale={size}:{height}:force_original_aspect_ratio=increase,crop={size}:{height}' if pip else fit
                position='x=W*0.96-w:y=H*0.055:' if pip else ''
                filters+=[f'[1:v]{overlay_fit},setsar=1,setpts=PTS-STARTPTS[over]',f'[base][over]overlay={position}eof_action=pass:repeatlast=0[mix]']
                vid='[mix]'
            fx=c.get('fx',{})
            if any(fx.get(k,v)!=v for k,v in [('turn',0),('x',0),('y',0),('zoom',100),('endZoom',100),('sepia',0),('opacity',100)]):
                raise ValueError('Use browser rendering for transforms, opacity and sepia.')
            def amount(k,default,cap):return max(0,min(cap,float(fx.get(k,default))))
            effects=[]
            if fx:
                brightness=amount('brightness',100,200)/100-1
                contrast=amount('contrast',100,200)/100
                saturation=amount('saturation',100,220)/100
                effects.append(f'eq=brightness={brightness}:contrast={contrast}:saturation={saturation}')
                blur=amount('blur',0,15)
                if blur:effects.append(f'gblur=sigma={blur}')
                fade=min(duration/2,amount('fade',0,3))
                if fade:effects.extend([f'fade=t=in:d={fade:.5f}',f'fade=t=out:st={duration-fade:.5f}:d={fade:.5f}'])
            if effects:
                filters.append(vid+','.join(effects)+'[graded]')
                vid='[graded]'
            cues=[dict(a=a,b=b,text=c['text'])] if c['text'] else data['media'][c['id']]['cues']
            for j,q in enumerate(cues):
                left,right=(float(q['a'])-a)/speed,(float(q['b'])-a)/speed
                if left>=duration or right<=0: continue
                file=root/f't{j}.txt'
                file.write_text(q['text'],encoding='utf8')
                filearg=file.as_posix().replace(':',r'\:')
                size=max(6,min(34,int(w*1.65/max(len(q['text']),1))))
                filters.append(f"{vid}drawtext=textfile='{filearg}':expansion=none:fontsize={size}:fontcolor=white:box=1:boxcolor=black@0.68:boxborderw=9:x=(w-tw)/2:y=h*0.85-th:enable='between(t,{left},{right})'[c{j}]")
                vid=f'[c{j}]'
            if audio:
                tempo=','.join([f'atempo={speed**.5}']*2)
                filters.append(f"[0:a]asetpts=PTS-STARTPTS,{tempo},volume={float(c['vol'])},aresample=48000,apad[a]")
            else: filters.append('anullsrc=r=48000:cl=stereo[a]')
            part=root/f'{i}.mkv'
            print('Encoding clip',i+1,'of',len(data['cuts']),flush=True)
            graph=root/'filter.txt'
            graph.write_text(';'.join(filters))
            run(*inputs,'-filter_complex_threads',2,'-filter_complex_script',graph,'-map',vid,'-map','[a]','-t',duration,'-pix_fmt','yuv420p','-c:v','libx264','-threads',2,*encode,'-c:a','pcm_s16le','-ac',2,part)
            parts.append(f"file '{part.name}'")
        listing=root/'list.txt'
        listing.write_text('\n'.join(parts))
        run('-f','concat','-safe',1,'-i',listing,'-c:v','copy','-c:a','aac',*(['-af','loudnorm=I=-16:TP=-1.5:LRA=11'] if normalize else []),'-ar',48000,'-movflags','+faststart',output.resolve())

    for i,segment in enumerate(data.get('shorts',[]),1):
        begin=float(segment['start'])
        length=float(segment['end'])-begin
        if not 0<length<=60.001 or not 0<=begin<=86400:raise ValueError('Invalid short range')
        dest=output.parent/f'short-{i}.mp4' if project.name=='project.json' and project.parent==output.parent and output.name=='final.mp4' else output.with_name(output.stem+f'-short-{i}.mp4')
        if dest.exists():raise FileExistsError(dest)
        run('-ss',begin,'-i',output,'-t',length,'-vf','scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,setsar=1','-c:v','libx264','-threads',2,*encode,'-c:a','aac','-movflags','+faststart',dest)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('action',choices=['transcribe','render'])
    p.add_argument('source',type=Path)
    p.add_argument('--model',default='small')
    p.add_argument('--output',type=Path,default=Path('final.mp4'))
    p.add_argument('--normalize',action='store_true')
    args=p.parse_args()
    if args.action=='transcribe': transcribe(args.source,args.model)
    else: render(args.source,args.output,args.normalize)
