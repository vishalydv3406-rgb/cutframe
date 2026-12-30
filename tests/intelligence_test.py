import sys,os,json
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import intelligence as ai
from fastapi import FastAPI
from fastapi.testclient import TestClient
app=FastAPI();app.include_router(ai.router)
with TestClient(app) as c:
    req=dict(prompt='Keep the second shot',shots=[dict(text=t,jpeg='test') for t in ('first','second')])
    os.environ.pop('CUTFRAME_VISION',None)
    assert c.post('/api/vision',json=req).status_code==503
    os.environ['CUTFRAME_VISION']='stub'
    proposal=dict(order=[1],reason='Second shot',hook=False,normalize=False,shorts=True)
    ai.post=lambda url,data:dict(message=dict(content=json.dumps(proposal)))
    assert c.post('/api/vision',json=req).json()==proposal
    for order in ([-1],[2],[0,0],['1'],[True],[]):
        proposal['order']=order
        assert c.post('/api/vision',json=req).status_code==422
    print('PASS vision contract, offline and invalid model responses (stub)')
