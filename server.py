"""Single-user loopback-only workstation. Start with python server.py."""
from contextlib import contextmanager,asynccontextmanager
from pathlib import Path
import math,json,os,sqlite3,subprocess,sys,threading,time,uuid,shutil,signal
from fastapi import FastAPI,HTTPException,Request
from fastapi.responses import FileResponse,JSONResponse
from pydantic import BaseModel,Field,ConfigDict

ROOT=Path(__file__).resolve().parent
STORE=Path(os.environ.get('CUTFRAME_HOME',Path.home()/'.cutframe')).resolve()
STORE.mkdir(parents=True,exist_ok=True,mode=0o700)
lock=threading.RLock()
running={}
WORKERS=max(1,min(8,int(os.getenv('CUTFRAME_WORKERS','2'))))
def kind(con,j):
    r=con.execute('SELECT kind FROM timings WHERE job=?',(j,)).fetchone()
    return r[0] if r else 'render'
@contextmanager
def db():
    con=sqlite3.connect(STORE/'studio.db',timeout=20)
    con.row_factory=sqlite3.Row
    try:
        con.execute('PRAGMA foreign_keys=ON')
        with con:yield con
    finally:con.close()
def get(con,j):
    row=con.execute('SELECT * FROM jobs WHERE id=?',(j,)).fetchone()
    if not row:raise HTTPException(404,'Unknown job')
    return dict(row)
def update(j,state,error=''):
    with db() as con:
        con.execute('UPDATE jobs SET state=?,error=? WHERE id=?',(state,error,j))
HOSTS=[h.strip() for h in os.getenv('CUTFRAME_SSH_WORKERS','').split(',') if h.strip()][:8]
def worker(stop,host=None):
    while not stop.wait(.25):
        with lock,db() as con:
            row=con.execute("SELECT id FROM jobs WHERE state='queued' AND EXISTS(SELECT 1 FROM routes WHERE job=id)=? ORDER BY created LIMIT 1",(int(host is not None),)).fetchone()
            if not row:continue
            j=row[0]
            jobkind=kind(con,j)
            con.execute('UPDATE timings SET started=? WHERE job=?',(time.time(),j))
            con.execute("UPDATE jobs SET state='rendering',done=0 WHERE id=?",(j,))
        folder=STORE/j
        try:
            with lock:
                with db() as con:
                    if get(con,j)['state']!='rendering':continue
                (folder/'final.mp4').unlink(missing_ok=True)
                for i in range(1,4):(folder/f'short-{i}.mp4').unlink(missing_ok=True)
                cmd=[sys.executable,'-u',str(ROOT/'indexing.py'),str(folder/'project.json')] if jobkind=='index' else [sys.executable,'-u',str(ROOT/'cutframe.py'),'render',str(folder/'project.json'),'--output',str(folder/'final.mp4')]
                if host:cmd=[sys.executable,'-u',str(ROOT/'farm.py'),'dispatch',host]
                proc=subprocess.Popen(cmd,
                    stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,errors='replace',start_new_session=True,cwd=folder)
                running[j]=proc
            for line in proc.stdout:
                if line.startswith('Encoding clip '):
                    with db() as con:con.execute('UPDATE jobs SET done=? WHERE id=?',(int(line.split()[2])-1,j))
            status=proc.wait()
            with lock,db() as con:
                if get(con,j)['state']=='rendering':
                    con.execute('UPDATE timings SET finished=? WHERE job=?',(time.time(),j))
                    if status:con.execute("UPDATE jobs SET state='failed',error='Encoding failed. Check codecs, cut lengths and storage.' WHERE id=?",(j,))
                    else:con.execute("UPDATE jobs SET state='complete',done=total WHERE id=?",(j,))
        except Exception:
            with lock,db() as con:
                con.execute("UPDATE jobs SET state='failed',error='Worker interrupted' WHERE id=? AND state='rendering'",(j,))
        finally:
            with lock:running.pop(j,None)

def terminate(proc):
    if proc.poll() is None:
        if os.name=='posix':
            try:os.killpg(proc.pid,signal.SIGTERM)
            except ProcessLookupError:pass
        else:proc.terminate()
@asynccontextmanager
async def lifespan(app):
    with db() as con:
        for migration in sorted((ROOT/'database').glob('*.sql')):con.executescript(migration.read_text())
        con.execute("UPDATE jobs SET state='failed',error='Worker restarted. Retry job.' WHERE state='rendering'")
    stop=threading.Event()
    threads=[threading.Thread(target=worker,args=(stop,),daemon=True) for _ in range(WORKERS)]
    threads.extend(threading.Thread(target=worker,args=(stop,h),daemon=True) for h in HOSTS)
    for thread in threads:thread.start()
    try:yield
    finally:
        stop.set()
        with lock:
            for proc in running.values():terminate(proc)
        for thread in threads:thread.join(5)
app=FastAPI(title='CutFrame local queue',lifespan=lifespan,docs_url=None,redoc_url=None)

from intelligence import router as ai_router
app.include_router(ai_router)
@app.middleware('http')
async def local_only(request:Request,call_next):
    host=request.headers.get('host','')
    origin=request.headers.get('origin')
    if host not in ('127.0.0.1:8765','localhost:8765') or (origin and origin!='http://'+host) or request.headers.get('sec-fetch-site')=='cross-site':
        return JSONResponse({'detail':'Local requests only'},403)
    if request.method!='GET':
        if request.headers.get('x-cutframe')!='1':return JSONResponse({'detail':'Missing local client header'},403)
        if request.method!='DELETE' and (not request.headers.get('content-length','').isdigit() or int(request.headers['content-length'])>8388608):
            return JSONResponse({'detail':'Limit 8 MiB per request'},413)
    result=await call_next(request)
    result.headers['X-Frame-Options']='DENY'
    result.headers['X-Content-Type-Options']='nosniff'
    result.headers['Cache-Control']='no-store'
    return result

class Schema(BaseModel):
    model_config=ConfigDict(allow_inf_nan=False,strict=True)
class Cue(Schema):
    a:float=Field(ge=0)
    b:float=Field(gt=0)
    text:str=Field(max_length=1000)
class Media(Schema):
    name:str
    duration:float=Field(gt=0,le=86400)
    size:int=Field(gt=0,le=32*1024**3)
    cues:list[Cue]=Field(max_length=30000)
class Clip(Cue):
    id:int=Field(ge=0)
    rate:float=Field(ge=.25,le=4)
    vol:float=Field(ge=0,le=2)
    overlay:int|None=Field(default=None,ge=0)
    offset:float=Field(ge=0,le=86400)
    fx:dict[str,float]=Field(default_factory=dict)
class Excerpt(Schema):
    start:float=Field(ge=0)
    end:float=Field(gt=0)
class Timeline(Schema):
    shorts:list[Excerpt]=Field(default_factory=list,max_length=3)
    cuts:list[Clip]=Field(min_length=1,max_length=3000)
    media:list[Media]=Field(min_length=1,max_length=100)
    ratio:int=Field(ge=0,le=2)

@app.post('/api/jobs')
def create(p:Timeline,index:bool=False,farm:bool=False):
    if farm and (index or not HOSTS):raise HTTPException(409,'No private workers configured')
    duration=sum((c.b-c.a)/c.rate for c in p.cuts)
    if len(p.shorts) not in (0,3) or any(x.end>duration+.001 or not .05<=x.end-x.start<=60.001 for x in p.shorts):raise HTTPException(422,'Invalid short range')
    if sum(m.size for m in p.media)>32*1024**3:raise HTTPException(413,'32 GiB job limit')
    for c in p.cuts:
        if c.id>=len(p.media) or (c.overlay is not None and c.overlay>=len(p.media)) or c.b<=c.a or c.b>p.media[c.id].duration+.01:
            raise HTTPException(422,'Invalid source range')
        if not index and any(c.fx.get(k,default)!=default for k,default in [('turn',0),('x',0),('y',0),('zoom',100),('endZoom',100),('sepia',0),('opacity',100)]):
            raise HTTPException(422,'Use browser export for transforms, opacity or sepia.')
    if sum((c.b-c.a)/c.rate for c in p.cuts)>86400:raise HTTPException(422,'24 hour timeline limit')
    with lock,db() as con:
        if con.execute('SELECT count(*) FROM jobs').fetchone()[0]>=50:raise HTTPException(429,'Remove old jobs first')
        j=uuid.uuid4().hex;folder=STORE/j;folder.mkdir()
        data=p.model_dump();data['demo']=False
        con.execute("INSERT INTO jobs(id,state,created,total) VALUES(?,'uploading',?,?)",(j,int(time.time()),len(p.media) if index else len(p.cuts)))
        con.execute('INSERT INTO timings(job,kind) VALUES(?,?)',(j,'index' if index else 'render'))
        if farm:con.execute('INSERT INTO routes(job) VALUES(?)',(j,))
        for i,m in enumerate(data['media']):
            m['name']=f'{i}.media'
            con.execute('INSERT INTO uploads VALUES(?,?,?)',(j,i,m['size']))
        (folder/'project.json').write_text(json.dumps(data),encoding='utf8')
    return {'id':j}

@app.get('/api/jobs')
def jobs():
    with db() as con:
        return [dict(x,excerpts=sum((STORE/x['id']/f'short-{i}.mp4').exists() for i in range(1,4)) if x['state']=='complete' else 0) for x in con.execute("SELECT jobs.*,coalesce(timings.kind,'render') AS kind FROM jobs LEFT JOIN timings ON job=id ORDER BY created DESC")]

@app.get('/api/jobs/{j}')
def status(j:str):
    with db() as con:
        r=get(con,j)
        r['kind']=kind(con,j)
        r['offsets']=[]
        for slot,size in con.execute('SELECT slot,bytes FROM uploads WHERE job=? ORDER BY slot',(j,)):
            p=STORE/j/f'{slot}.media'
            r['offsets'].append(p.stat().st_size if p.exists() else 0)
        return r

@app.put('/api/jobs/{j}/{slot}')
async def chunk(j:str,slot:int,offset:int,request:Request):
    data=await request.body()
    with lock,db() as con:
        if get(con,j)['state']!='uploading':raise HTTPException(409,'Job closed')
        row=con.execute('SELECT bytes FROM uploads WHERE job=? AND slot=?',(j,slot)).fetchone()
        if not row:raise HTTPException(404,'Unknown slot')
        path=STORE/j/f'{slot}.media'
        if offset!=(path.stat().st_size if path.exists() else 0):raise HTTPException(409,'Check upload offset')
        if not data or offset+len(data)>row[0]:raise HTTPException(413,'Invalid chunk length')
        with path.open('ab') as f:f.write(data)
        return {'offset':offset+len(data)}

@app.post('/api/jobs/{j}/submit')
def submit(j:str):
    with lock,db() as con:
        if j in running or get(con,j)['state'] not in ('uploading','failed','cancelled'):raise HTTPException(409,'Job busy or complete')
        for slot,size in con.execute('SELECT slot,bytes FROM uploads WHERE job=?',(j,)):
            p=STORE/j/f'{slot}.media'
            if not p.exists() or p.stat().st_size!=size:raise HTTPException(409,'Incomplete media')
            with p.open('rb') as f:h=f.read(16)
            if h[4:8]!=b'ftyp' and h[:4]!=bytes.fromhex('1a45dfa3'):raise HTTPException(422,'Expected MP4 or WebM')
        con.execute('UPDATE timings SET submitted=?,started=NULL,finished=NULL WHERE job=?',(time.time(),j))
        con.execute("UPDATE jobs SET state='queued',error='',done=0 WHERE id=?",(j,))
    return {'id':j}

@app.post('/api/jobs/{j}/cancel')
def cancel(j:str):
    with lock,db() as con:
        if get(con,j)['state'] not in ('queued','rendering'):raise HTTPException(409,'No active job')
        con.execute("UPDATE jobs SET state='cancelled' WHERE id=?",(j,))
        if j in running:terminate(running[j])
    return {'id':j}

@app.get('/api/jobs/{j}/index')
def index_result(j:str):
    with db() as con:
        if get(con,j)['state']!='complete' or kind(con,j)!='index':raise HTTPException(409,'Index unavailable')
    return FileResponse(STORE/j/'index.json',media_type='application/json')

@app.get('/api/metrics')
def metrics():
    output={'workers':WORKERS,'privateWorkers':len(HOSTS)}
    with db() as con:
        for k in ('render','index'):
            rows=con.execute("SELECT started-submitted,finished-started FROM timings JOIN jobs ON id=job WHERE kind=? AND state='complete' AND finished IS NOT NULL",(k,)).fetchall()
            def p95(i):
                return round(sorted(r[i]*1000 for r in rows)[math.ceil(.95*len(rows))-1],1) if rows else None
            output[k]=dict(count=len(rows),queue_p95_ms=p95(0),processing_p95_ms=p95(1))
    return output

@app.get('/api/jobs/{j}/video')
def download(j:str,short:int=0):
    with db() as con:
        if get(con,j)['state']!='complete' or kind(con,j)!='render':raise HTTPException(409,'Not complete')
    if short:
        if short not in (1,2,3) or not (STORE/j/f'short-{short}.mp4').is_file():raise HTTPException(404,'No such excerpt')
        return FileResponse(STORE/j/f'short-{short}.mp4',media_type='video/mp4',filename=f'short-{short}.mp4')
    return FileResponse(STORE/j/'final.mp4',media_type='video/mp4',filename='cutframe.mp4')

@app.delete('/api/jobs/{j}')
def remove(j:str):
    with lock,db() as con:
        if j in running or get(con,j)['state'] in ('queued','rendering'):raise HTTPException(409,'Cancel first')
        shutil.rmtree(STORE/j);con.execute('DELETE FROM jobs WHERE id=?',(j,))
    return {'id':j}

@app.get('/')
def home():return FileResponse(ROOT/'index.html')
@app.get('/{asset}')
def static(asset:str):
    if asset not in {'index.html','theme.css','polish.css','studio.js','speech.js','workbench.js','vault.js','archive.js','media-safe.js','illustration.js','tools.js','diagnostics.js','art.js','reels.js','auto.js','instant.js','reels.css','lift.mp3','dawn.mp3','chai.mp3','drift.mp3','moments.js','spoken.js','rank.js','queue.js','director.js','precise.js','intelligence.js','match.js','visual-worker.js','voice-worker.js','speaker.js','speaker-check.html','conversations.js','cloud.js','online.js','parallel.js','layers.js','projects.html','embed.js','retrieval.js'}:
        raise HTTPException(404)
    return FileResponse(ROOT/asset)
if __name__=='__main__':
    import uvicorn
    uvicorn.run(app,host=os.getenv('BIND_ADDRESS','127.0.0.1'),port=8765)
