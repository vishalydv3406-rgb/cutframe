"""Restricted, ephemeral, single-instance FFmpeg gateway. Never mount the workstation API."""
import os, time, secrets, asyncio, contextlib, shutil, threading, sys
os.environ['CUTFRAME_WORKERS']='1'
os.environ['CUTFRAME_CLOUD']='1'
from fastapi import FastAPI,Request,HTTPException,Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import backup_api
import server as engine

TTL=1800
MAX_SECONDS=480
MAX_BYTES=256*1024**2
MAX_CUTS=180
MAX_CUES=1000
tokens={}
arrivals=[]
def cleanup():
    now=time.time()
    with engine.lock,engine.db() as con:
        for j,created,state,started in con.execute('SELECT id,created,state,started FROM jobs JOIN timings ON job=id').fetchall():
            if state=='rendering' and started and now-started>2400:
                if j in engine.running:engine.terminate(engine.running[j])
            finished=con.execute('SELECT finished FROM timings WHERE job=?',(j,)).fetchone()[0]
            if now-(finished or created)>TTL and state!='rendering' and j not in engine.running:
                con.execute('DELETE FROM jobs WHERE id=?',(j,))
                tokens.pop(j,None)
                shutil.rmtree(engine.STORE/j,ignore_errors=True)

@contextlib.asynccontextmanager
async def lifespan(app):
    async with engine.lifespan(app):
        async def reap():
            while True:
                await asyncio.sleep(30)
                await asyncio.to_thread(cleanup)
        task=asyncio.create_task(reap())
        threading.Thread(target=backup_api.probe,daemon=True).start()
        try:yield
        finally:task.cancel()

app=FastAPI(lifespan=lifespan,docs_url=None,redoc_url=None,openapi_url=None)
app.include_router(backup_api.router)
ORIGIN='https://vishalydv3406-rgb.github.io'
@app.middleware('http')
async def guard(request:Request,call_next):
    if request.url.path!='/healthz':
        if request.headers.get('origin')!=ORIGIN or request.headers.get('x-cutframe')!='1':
            return JSONResponse({'detail':'Use the CutFrame editor'},403)
        if request.method in ('POST','PUT'):
            n=request.headers.get('content-length','')
            if not n.isdigit() or int(n)>(4194304 if request.method=='PUT' else 262144):
                return JSONResponse({'detail':'Request too large'},413)
    result=await call_next(request)
    result.headers['Cache-Control']='private,no-store'
    result.headers['X-Content-Type-Options']='nosniff'
    return result
app.add_middleware(CORSMiddleware,allow_origins=[ORIGIN],allow_methods=['GET','PUT','POST','DELETE'],allow_headers=['Authorization','Content-Type','X-Cutframe'])

@app.get('/healthz')
def health():return {'status':'ready','service':'CutFrame FFmpeg','maxSeconds':MAX_SECONDS,'maxMiB':MAX_BYTES//1024**2,'maxCuts':MAX_CUTS,'expiresMinutes':30}

def owned(j:str,request:Request):
    expected=tokens.get(j)
    if not expected or not secrets.compare_digest(request.headers.get('authorization','').encode(),('Bearer '+expected).encode()):
        raise HTTPException(404,'Unknown or expired render')

@app.post('/renders')
def create(p:engine.Timeline):
    if len(p.media)>8 or sum(x.size for x in p.media)>MAX_BYTES or sum(len(x.cues) for x in p.media)>MAX_CUES:
        raise HTTPException(413,'Limit 8 sources, 256 MiB total, 1000 caption lines')
    if len(p.cuts)>MAX_CUTS or not .1<=sum((c.b-c.a)/c.rate for c in p.cuts)<=MAX_SECONDS+.001 or any(c.b-c.a<.04 for c in p.cuts):
        raise HTTPException(422,'Use 1–180 cuts of at least 40 ms and a total of 0.1 to 480 seconds')
    now=time.time()
    with engine.lock:
        arrivals[:]=[t for t in arrivals if now-t<3600]
        if len(tokens)>=6 or len(arrivals)>=20:raise HTTPException(429,'Shared queue full. Retry later or use local FFmpeg.')
        with engine.db() as con:
            reserved=con.execute('SELECT coalesce(sum(bytes),0) FROM uploads').fetchone()[0]
            if reserved+sum(m.size for m in p.media)>512*1024**2 or shutil.disk_usage(engine.STORE).free<900*1024**2:
                raise HTTPException(503,'Insufficient temporary space. Retry later or render locally.')
        for m in p.media:m.name='source'
        j=engine.create(p,False)['id']
        arrivals.append(now)
        tokens[j]=secrets.token_urlsafe(32)
        return dict(id=j,token=tokens[j],expires=now+TTL)

@app.get('/renders/{j}',dependencies=[Depends(owned)])
def state(j:str):
    result=engine.status(j)
    with engine.db() as con:
        ts=con.execute('SELECT submitted,started,finished FROM timings WHERE job=?',(j,)).fetchone()
        result['expires']=None if result['state']=='rendering' else (ts[2] or result['created'])+TTL
        result['queueSeconds']=round(ts[1]-ts[0],2) if ts[1] else None
        result['renderSeconds']=round((ts[2] or time.time())-ts[1],2) if ts[1] else None
    return result
@app.put('/renders/{j}/{slot}',dependencies=[Depends(owned)])
async def upload(j:str,slot:int,offset:int,request:Request):return await engine.chunk(j,slot,offset,request)
@app.post('/renders/{j}/submit',dependencies=[Depends(owned)])
def submit(j:str):return engine.submit(j)
@app.get('/renders/{j}/file',dependencies=[Depends(owned)])
def file(j:str,short:int=0):return engine.download(j,short)
@app.delete('/renders/{j}',dependencies=[Depends(owned)])
def discard(j:str):
    with engine.lock:
        if engine.status(j)['state'] in ('queued','rendering'):engine.cancel(j)
        if j in engine.running: return {'stopping':True}
        engine.remove(j);tokens.pop(j,None)
        return {'deleted':True}

if __name__=='__main__':
    import uvicorn
    uvicorn.run(app,host='0.0.0.0',port=int(os.environ.get('PORT','10000')),access_log=False)
