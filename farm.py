"""One job per SSH session. The trusted receiver has no HTTP listener."""
import os,sys,subprocess,tempfile,struct,json,shutil,re
from pathlib import Path

def transfer(src,dst,n):
    while n:
        chunk=src.read(min(n,1024*1024))
        if not chunk:raise EOFError('short transfer')
        dst.write(chunk);n-=len(chunk)
def send(src,out):
    size=src.stat().st_size
    out.write(struct.pack('!Q',size))
    with src.open('rb') as f:transfer(f,out,size)
    out.flush()
def receive(inp,path,limit):
    size=struct.unpack('!Q',inp.read(8))[0]
    if not 0<size<=limit:raise ValueError('unexpected file length')
    tmp=path.with_suffix('.part'+path.suffix)
    with tmp.open('wb') as f:transfer(inp,f,size)
    tmp.replace(path)
def names(data):
    return ['final.mp4']+[f'short-{i+1}.mp4' for i in range(len(data.get('shorts',[])))]
def serve():
    with tempfile.TemporaryDirectory() as tmp:
        root=Path(tmp);project=root/'project.json'
        receive(sys.stdin.buffer,project,8388608)
        data=json.loads(project.read_text())
        if len(data['media'])>100 or sum(m['size'] for m in data['media'])>32*1024**3:raise ValueError()
        for i,item in enumerate(data['media']):
            if item['name']!=f'{i}.media':raise ValueError()
            receive(sys.stdin.buffer,root/item['name'],item['size'])
        subprocess.run([sys.executable,str(Path(__file__).with_name('cutframe.py')),'render',str(project),'--output',str(root/'final.mp4')],stdout=subprocess.DEVNULL,check=True,cwd=root)
        for name in names(data):send(root/name,sys.stdout.buffer)

def dispatch(root,host):
    if not re.fullmatch('[a-zA-Z0-9][a-zA-Z0-9_.-]{0,90}',host):raise ValueError('Use an SSH config alias')
    cmd=['ssh','-T','-o','BatchMode=yes','-o','StrictHostKeyChecking=yes','-o','ConnectTimeout=15','-o','ServerAliveInterval=20','-o','ServerAliveCountMax=3',host,'python3 ~/cutframe/farm.py receive']
    if host=='loopback':cmd=[sys.executable,str(Path(__file__).resolve()),'receive']
    project=root/'project.json';data=json.loads(project.read_text())
    with subprocess.Popen(cmd,stdin=subprocess.PIPE,stdout=subprocess.PIPE) as p:
        try:
            send(project,p.stdin)
            for i,_ in enumerate(data['media']):send(root/f'{i}.media',p.stdin)
            p.stdin.close()
            for name in names(data):receive(p.stdout,root/name,32*1024**3)
            if p.wait():raise RuntimeError('Remote worker failed')
        finally:
            if p.poll() is None:p.kill()

if __name__=='__main__':
    if sys.argv[1]=='receive':serve()
    else:dispatch(Path.cwd(),sys.argv[2])
