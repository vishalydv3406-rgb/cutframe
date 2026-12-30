"""Streaming shot and audio index. No upload to a third-party service."""
import json,subprocess,sys,re,statistics,os
from pathlib import Path
from cutframe import media_args

def inspect_video(path,item):
    duration=item['duration']
    args=media_args(path)
    frames=['ffmpeg','-v','error','-threads','2',*args,'-i',str(path),'-an','-vf','fps=2,scale=24:14','-pix_fmt','rgb24','-f','rawvideo','pipe:1']
    prev=None
    scenes=[]
    count=0
    with subprocess.Popen(frames,stdout=subprocess.PIPE) as pipe:
        while True:
            frame=pipe.stdout.read(1008)
            if not frame:break
            t=count/2
            count+=1
            diff=sum(abs(a-b) for a,b in zip(frame,prev))/1008 if prev else 255
            if t<duration and (prev is None or diff>38 and t-scenes[-1]['t']>=1):
                scenes.append(dict(t=t,change=round(diff,1),contrast=round(statistics.pstdev(frame[1::3]),1)))
            prev=frame
        if pipe.wait() or not count:raise ValueError('No video frames')
    audio=subprocess.check_output(['ffprobe','-v','error','-select_streams','a:0','-show_entries','stream=index','-of','csv=p=0',*args,str(path)])
    gaps=[];peak=0
    if audio.strip():
        proc=subprocess.run(['ffmpeg','-nostdin','-nostats','-threads','2',*args,'-i',str(path),'-vn','-af','silencedetect=n=-38dB:d=0.6,volumedetect','-f','null','-'],stderr=subprocess.PIPE,text=True,check=True)
        start=None
        for line in proc.stderr.splitlines():
            m=re.search(r'(silence_start|silence_end|max_volume): ([-.0-9]+)',line)
            if not m:continue
            key,val=m[1],float(m[2])
            if key=='silence_start':start=val+.1
            elif key=='silence_end' and start is not None:
                gaps.append([round(start,3),round(val-.1,3)]);start=None
            elif key=='max_volume':peak=round(10**(val/20),6)
    cues=item.get('cues',[])
    if audio.strip() and not cues and os.getenv('CUTFRAME_ASR')=='1':
        from faster_whisper import WhisperModel
        model=WhisperModel(os.getenv('CUTFRAME_WHISPER','small'),device='cpu',compute_type='int8')
        segments,_=model.transcribe(str(path),vad_filter=True)
        cues=[dict(a=q.start,b=q.end,text=q.text.strip()) for q in segments if q.text.strip()]
    if audio.strip() and os.getenv('CUTFRAME_VOICES','1')=='1' and cues:
        from voices import label
        cues=label(path,cues)
    speakers={}
    for q in cues:
        m=re.match(r'^([^:：\n]{1,32})[:：]\s+',q['text'])
        if m:speakers.setdefault(m[1],[]).append(q['a'])
    return dict(duration=duration,frames=count,scenes=scenes,quiet=gaps,max=peak,cues=cues,speakers=speakers)

def build(project):
    p=json.loads(project.read_text())
    results=[]
    for n,item in enumerate(p['media']):
        path=(project.parent/item['name']).resolve()
        if path.parent!=project.parent.resolve():raise ValueError('Invalid media path')
        print('Encoding clip',n+1,flush=True)
        results.append(inspect_video(path,item))
    project.with_name('index.json').write_text(json.dumps(results,ensure_ascii=False),encoding='utf8')

if __name__=='__main__':build(Path(sys.argv[1]))
