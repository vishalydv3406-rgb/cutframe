import os,sys,tempfile,subprocess,time
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from fastapi.testclient import TestClient
with tempfile.TemporaryDirectory() as folder:
    os.environ['CUTFRAME_HOME']=folder
    import cloud
    clip=subprocess.check_output(['ffmpeg','-loglevel','error','-f','lavfi','-i','color=blue:s=160x90:d=1','-movflags','frag_keyframe+empty_moov','-c:v','libx264','-f','mp4','pipe:1'])
    with TestClient(cloud.app) as c:
        assert c.get('/healthz').status_code==200
        assert c.post('/renders',json={}).status_code==403
        c.headers.update({'Origin':cloud.ORIGIN,'X-Cutframe':'1'})
        assert c.get('/api/jobs').status_code==404
        data={'media':[dict(name='private',duration=1,size=len(clip),cues=[])],'cuts':[dict(a=0,b=1,id=0,offset=0,rate=1,vol=1,text='')],'ratio':0}
        assert c.post('/renders',json={**data,'cuts':data['cuts']*41}).status_code==422
        r=c.post('/renders',json=data).json()
        assert 'id' in r,r;path='/renders/'+r['id']
        assert c.get(path).status_code==404
        c.headers['Authorization']='Bearer '+r['token']
        assert c.put(path+'/0?offset=0',content=clip[:90]).is_success
        assert c.get(path).json()['offsets']==[90]
        assert c.put(path+'/0?offset=90',content=clip[90:]).is_success
        assert c.post(path+'/submit',json={}).is_success
        for i in range(100):
            if c.get(path).json()['state']=='complete':break
            time.sleep(.2)
        assert c.get(path+'/file').content[4:8]==b'ftyp'
        assert c.get(path+'/file',headers={'Authorization':'Bearer wrong'}).status_code==404
        cloud.cleanup()
        assert c.delete(path).json()['deleted']
        assert c.get(path).status_code==404
        print('PASS cloud isolation, transfer resume, FFmpeg, download and removal')
