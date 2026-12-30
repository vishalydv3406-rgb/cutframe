"""Integration benchmark. Pass --long for three hours of synthetic low-rate footage."""
import os,sys,subprocess,tempfile,time
from pathlib import Path
from fastapi.testclient import TestClient
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
with tempfile.TemporaryDirectory() as folder:
    root=Path(folder)
    os.environ['CUTFRAME_HOME']=str(root/'store')
    os.environ['CUTFRAME_WORKERS']='2'
    import server
    seconds=10800 if '--long' in sys.argv else 30
    src=root/'fixture.mp4'
    subprocess.run(['ffmpeg','-loglevel','error','-f','lavfi','-i',f"color=navy:s=160x90:r=2:d={seconds},drawbox=color=orange:w=160:h=90:t=fill:enable='lt(mod(t,30),15)'",'-f','lavfi','-i','anullsrc=r=8000:cl=mono','-t',str(seconds),'-c:a','aac','-c:v','libx264','-preset','ultrafast','-threads','2',str(src)],check=True)
    def wait(j):
        for _ in range(1800):
            row=client.get(j).json()
            if row['state']=='complete':return
            assert row['state']!='failed',row
            time.sleep(.1)
        raise TimeoutError
    with TestClient(server.app,base_url='http://127.0.0.1:8765',headers={'X-Cutframe':'1'}) as client:
        def enqueue(content,duration,index):
            data=dict(media=[dict(name='test.mp4',duration=duration,size=len(content),cues=[dict(a=0,b=.4,text='A: Hello'),dict(a=.5,b=.9,text='B: Welcome')])],ratio=0,cuts=[dict(id=0,a=0,b=1,rate=1,vol=1,offset=0,text='')])
            path='/api/jobs'
            j=path+'/'+client.post(path+'?index='+str(index),json=data).json()['id']
            for n in range(0,len(content),65536):
                assert client.put(j+'/0?offset='+str(n),content=content[n:n+65536]).is_success
            assert client.post(j+'/submit').is_success
            return j
        j=enqueue(src.read_bytes(),seconds,True)
        wait(j)
        index=client.get(j+'/index').json()[0]
        print('Indexed',index['frames'],'frames;',len(index['scenes']),'scenes;',index['speakers'],flush=True)
        assert index['frames']==seconds*2 and len(index['scenes'])==seconds//15 and len(index['speakers'])==2
        assert client.get(j+'/video').status_code==409
        small=subprocess.check_output(['ffmpeg','-loglevel','error','-f','lavfi','-i','color=red:s=160x90:r=30:d=1','-c:v','libx264','-movflags','frag_keyframe+empty_moov','-f','mp4','pipe:1'])
        runs=[enqueue(small,1,False) for _ in range(20)]
        for job in runs:wait(job)
        assert len(client.get('/api/jobs').json())==21
        print(client.get('/api/metrics').json())
