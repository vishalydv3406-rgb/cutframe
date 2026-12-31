import sys,os,base64
from pathlib import Path
from types import SimpleNamespace
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import intelligence, diffusion
from fastapi.testclient import TestClient
from PIL import Image

os.environ.pop('CUTFRAME_MODEL_NETWORK',None)
assert intelligence.endpoint('ollama')=='http://127.0.0.1:11434/api/chat'
os.environ['CUTFRAME_MODEL_NETWORK']='compose'
assert intelligence.endpoint('ollama')=='http://ollama:11434/api/chat'
assert intelligence.endpoint('diffusion')=='http://diffusion:7860/sdapi/v1/txt2img'
result=SimpleNamespace(images=[Image.new('RGB',(16,9))],nsfw_content_detected=[False])
diffusion.app.state.pipe=lambda *args,**kwargs:result
client=TestClient(diffusion.app)
def submit():
    return client.post('/sdapi/v1/txt2img',json={'prompt':'blue skyline'})
assert base64.b64decode(submit().json()['images'][0]).startswith(b'\x89PNG')
result.nsfw_content_detected=[True]
assert submit().status_code==422
print('PASS container routing and mock image contract')
