"""Group timestamped single-speaker turns by acoustic similarity, without identifying people."""
import subprocess,re
from cutframe import media_args

def vector(samples):
    import numpy as np
    if len(samples)<2400:return None
    frames=np.lib.stride_tricks.sliding_window_view(samples,400)[::160]
    power=np.mean(frames**2,axis=1)
    frames=frames[power>max(1e-6,float(power.max())*.015)]
    if len(frames)<8:return None
    frames=frames-frames.mean(axis=1,keepdims=True)
    spec=np.abs(np.fft.rfft(frames*np.hanning(400),512))**2
    edges=np.geomspace(3,240,25)
    bank=np.array([np.log(1e-8+spec[:,int(l):int(r)].mean(axis=1)) for l,r in zip(edges,edges[1:]) if int(r)>int(l)])
    bank-=bank.mean(axis=0)
    cepstra=np.cos(np.pi/len(bank)*np.arange(1,14)[:,None]*(np.arange(len(bank))+.5))@bank/len(bank)
    vec=np.r_[cepstra.mean(axis=1),cepstra.std(axis=1)]
    return vec/max(np.linalg.norm(vec),1e-9)

def group(rows,threshold=.10):
    import numpy as np
    centers=[];labels=[]
    for v in rows:
        if v is None:labels.append(None);continue
        distances=[1-float(v@c)/max(np.linalg.norm(c),1e-9) for c in centers]
        if not distances or min(distances)>threshold:
            if len(centers)>=8:labels.append(None);continue
            centers.append(v.copy());labels.append(len(centers))
        else:
            i=int(np.argmin(distances));centers[i]+=v;labels.append(i+1)
    return labels

def label(path,cues):
    import numpy as np
    if not cues or any(re.match(r'^([^:：\n]{1,32})[:：]\s+',q['text']) for q in cues):return cues
    ordered=sorted(cues,key=lambda q:q['a'])
    features=[];offset=0
    with subprocess.Popen(['ffmpeg','-nostdin','-v','error',*media_args(path),'-i',str(path),'-vn','-ac','1','-ar','16000','-f','s16le','pipe:1'],stdout=subprocess.PIPE) as proc:
        try:
            for q in ordered:
                start=max(offset,int(q['a']*16000))
                while start>offset:
                    buf=proc.stdout.read(min(start-offset,65536)*2)
                    if not buf:break
                    offset+=len(buf)//2
                size=max(0,min(64000,int(q['b']*16000)-offset))
                buf=proc.stdout.read(size*2);offset+=len(buf)//2
                features.append(vector(np.frombuffer(buf,dtype='<i2').astype(float)/32768))
        finally:
            proc.terminate();proc.stdout.close()
    return [dict(q,text=(f'Voice {n}: '+q['text'])[:1000]) if n else q for q,n in zip(ordered,group(features))]
