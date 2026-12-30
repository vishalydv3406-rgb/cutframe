import sys,subprocess,tempfile
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from voices import label
with tempfile.TemporaryDirectory() as d:
    p=Path(d)/'voices.wav'
    subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','aevalsrc=sin(2*PI*if(between(t\\,1\\,2)\\,700\\,180)*t):d=3',str(p)],check=True)
    cues=[dict(a=i,b=i+1,text='test') for i in range(3)]
    result=label(p,cues)
    print(result)
    assert [x['text'] for x in result]==['Voice 1: test','Voice 2: test','Voice 1: test']
    assert label(p,result)==result
