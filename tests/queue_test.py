"""Offline integration checks using generated colour bars, tone and silent video."""
import os,sys,time,json,tempfile,subprocess
from pathlib import Path
from fastapi.testclient import TestClient
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))

with tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp)
    os.environ['CUTFRAME_HOME']=str(root/'store')
    import server
    def ff(*args):
        return subprocess.check_output(['ffmpeg','-loglevel','error',*map(str,args)])
    a=root/'a.mp4';b=root/'b.mp4'
    ff('-f','lavfi','-i','color=c=red:s=320x180:d=3:r=30','-f','lavfi','-i','sine=d=3','-c:v','libx264','-c:a','aac',a)
    ff('-f','lavfi','-i','color=c=blue:s=320x180:d=2:r=30','-c:v','libx264',b)
    data=dict(shorts=[dict(start=i,end=i+1) for i in range(3)],media=[dict(name=x.name,size=x.stat().st_size,duration=d,cues=[]) for x,d in [(a,3),(b,2)]],
              ratio=0,cuts=[dict(id=0,a=0,b=3,rate=1.5,vol=.7,overlay=1,offset=0,text='CutFrame',fx=dict(pip=30,fade=.2)),
                            dict(id=1,a=0,b=1,rate=1,vol=1,overlay=None,offset=0,text='',fx=dict(saturation=0))])
    with TestClient(server.app,base_url='http://127.0.0.1:8765',headers={'X-Cutframe':'1'}) as client:
        path='/api/jobs'
        assert client.get('/').status_code==200
        assert client.get('/server.py').status_code==404
        assert client.get(path,headers={'Origin':'https://example.org'}).status_code==403
        assert client.post(path,json={**data,'cuts':[dict(data['cuts'][0],id=9)]}).status_code==422
        def send(sources):
            job=path+'/'+client.post(path+'?farm=true' if os.getenv('CUTFRAME_SSH_WORKERS')=='loopback' else path,json=data).json()['id']
            assert client.post(job+'/submit').status_code==409
            for i,content in enumerate(sources):
                route=job+'/'+str(i)
                assert client.put(route+'?offset=1',content=b'x').status_code==409
                assert client.put(route+'?offset=0',content=content[:64]).status_code==200
                n=client.get(job).json()['offsets'][i]
                assert n==64
                assert client.put(route+'?offset=64',content=content[n:]).status_code==200
            return job
        bad=send([b'x'*a.stat().st_size,b.read_bytes()])
        assert client.post(bad+'/submit').status_code==422
        assert client.delete(bad).status_code==200
        job=send([a.read_bytes(),b.read_bytes()])
        assert client.post(job+'/submit').status_code==200
        assert client.post(job+'/cancel').status_code==200
        time.sleep(.4)
        start=time.perf_counter()
        assert client.post(job+'/submit').status_code==200
        for i in range(400):
            state=client.get(job).json()
            if state['state'] in ('complete','failed'):break
            time.sleep(.1)
        print(state,'elapsed',round(time.perf_counter()-start,3))
        assert state['state']=='complete'
        output=root/'out.mp4';output.write_bytes(client.get(job+'/video').content)
        info=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_name,duration,width,height','-of','json',str(output)]))
        print(info)
        assert [v['codec_name'] for v in info['streams']]==['h264','aac']
        assert all(abs(float(v['duration'])-3)<.1 for v in info['streams'])
        def rgb(t,x,y):
            return list(ff('-ss',t,'-i',output,'-frames:v','1','-vf',f'crop=8:8:{x}:{y},scale=1:1','-pix_fmt','rgb24','-f','rawvideo','pipe:1'))
        red,blue,gray=rgb(1,360,220),rgb(1,900,100),rgb(2.5,300,300)
        print('Decoded base, overlay and monochrome samples',red,blue,gray)
        assert red[0]>210 and blue[2]>210 and max(gray)-min(gray)<8
        for i in (1,2,3):
            part=root/f'part{i}.mp4';part.write_bytes(client.get(job+'/video?short='+str(i)).content)
            meta=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=width,height,duration','-of','json',str(part)]))['streams']
            assert len(meta)==2 and meta[0]['width']==720 and meta[0]['height']==1280 and abs(float(meta[0]['duration'])-1)<.1
        print('All three portrait exports passed.')
        assert client.delete(job).status_code==200
        assert client.get(job).status_code==404
