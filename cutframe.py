"""Offline companion. Run with Python 3.10+ and FFmpeg on PATH."""
import argparse, json, subprocess, tempfile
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

def render(project, output, normalize):
    data=json.loads(project.read_text(encoding='utf8'))
    if data['demo']: raise ValueError('Export the illustrated demo in the browser.')
    if output.exists(): raise FileExistsError(output)
    w,h=[(1280,720),(720,1280),(720,720)][data['ratio']]
    fit=(f'scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h}' if w<h else
         f'scale={w}:{h}:force_original_aspect_ratio=decrease,pad={w}:{h}:(ow-iw)/2:(oh-ih)/2')
    sources=[]
    for item in data['media']:
        path=(project.parent/item['name']).resolve()
        if path.parent!=project.parent.resolve() or not path.is_file(): raise ValueError(item['name'])
        audio=subprocess.check_output(['ffprobe','-v','error','-select_streams','a:0','-show_entries','stream=index','-of','csv=p=0',str(path)])
        sources.append((path,bool(audio.strip())))
    with tempfile.TemporaryDirectory() as tmp:
        root=Path(tmp)
        parts=[]
        for i,c in enumerate(data['cuts']):
            path,audio=sources[c['id']]
            speed=float(c['rate'])
            a,b=float(c['a']),float(c['b'])
            duration=(b-a)/speed
            inputs=['-ss',a,'-t',b-a,'-i',path]
            filters=[f'[0:v]setpts=(PTS-STARTPTS)/{speed},{fit},setsar=1,fps=30[base]']
            vid='[base]'
            if c['overlay'] is not None:
                inputs+=['-ss',float(c['offset']),'-t',duration,'-i',sources[c['overlay']][0]]
                filters+= [f'[1:v]{fit},setsar=1,setpts=PTS-STARTPTS[over]','[base][over]overlay=eof_action=pass:repeatlast=0[mix]']
                vid='[mix]'
            cues=[dict(a=a,b=b,text=c['text'])] if c['text'] else data['media'][c['id']]['cues']
            for j,q in enumerate(cues):
                left,right=(float(q['a'])-a)/speed,(float(q['b'])-a)/speed
                if left>=duration or right<=0: continue
                file=root/f't{j}.txt'
                file.write_text(q['text'],encoding='utf8')
                filearg=file.as_posix().replace(':',r'\:')
                size=min(34,int(w*1.65/max(len(q['text']),1)))
                filters.append(f"{vid}drawtext=textfile='{filearg}':expansion=none:fontsize={size}:fontcolor=white:box=1:boxcolor=black@0.68:boxborderw=9:x=(w-tw)/2:y=h*0.85-th:enable='between(t,{left},{right})'[c{j}]")
                vid=f'[c{j}]'
            if audio:
                tempo=','.join([f'atempo={speed**.5}']*2)
                filters.append(f"[0:a]asetpts=PTS-STARTPTS,{tempo},volume={float(c['vol'])},aresample=48000,apad[a]")
            else: filters.append('anullsrc=r=48000:cl=stereo[a]')
            part=root/f'{i}.mkv'
            print('Encoding clip',i+1,'of',len(data['cuts']),flush=True)
            run(*inputs,'-filter_complex_threads',2,'-filter_complex',';'.join(filters),'-map',vid,'-map','[a]','-t',duration,'-pix_fmt','yuv420p','-c:v','libx264','-preset','veryfast','-c:a','pcm_s16le','-ac',2,part)
            parts.append(f"file '{part.name}'")
        listing=root/'list.txt'
        listing.write_text('\n'.join(parts))
        run('-f','concat','-safe',1,'-i',listing,'-c:v','copy','-c:a','aac',*(['-af','loudnorm=I=-16:TP=-1.5:LRA=11'] if normalize else []),'-ar',48000,'-movflags','+faststart',output.resolve())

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
