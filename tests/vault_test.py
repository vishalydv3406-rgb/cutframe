"""Exercise the gateway without database credentials or external network calls."""
import contextlib,sys,tempfile,os
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from fastapi.testclient import TestClient
with tempfile.TemporaryDirectory() as folder:
    os.environ['CUTFRAME_HOME']=folder
    os.environ.pop('CUTFRAME_VAULT_URL',None)
    import cloud,backup_api
    rows={}
    class Connection:
        def execute(self,sql,args=None):
            self.row=None
            if sql.startswith('SELECT count'):self.row=(len(rows),)
            elif sql.startswith('INSERT') and args[0] not in rows:
                rows[args[0]]=args[1]
                self.row=(True,)
            elif sql.startswith('SELECT payload') and args[0] in rows:self.row=(rows[args[0]],)
            elif sql.startswith('DELETE') and args[0] in rows:self.row=(rows.pop(args[0]),)
            return self
        def fetchone(self):return self.row
    with TestClient(cloud.app) as c:
        c.headers.update({'Origin':cloud.ORIGIN,'X-Cutframe':'1','Content-Type':'application/octet-stream'})
        assert c.get('/backups').status_code==404
        c.headers['Authorization']='Bearer '+'x'*43
        assert c.get('/backups').status_code==503
        backup_api.database=lambda:contextlib.nullcontext(Connection())
        payload=b'CFLOCK01'+os.urandom(65)
        assert c.post('/backups',content=b'plain text').status_code==422
        assert c.post('/backups',content=payload).is_success
        assert c.post('/backups',content=payload).status_code==409
        assert c.get('/backups',headers={'Authorization':'Bearer '+'y'*43}).status_code==404
        assert c.get('/backups').content==payload
        assert c.delete('/backups').is_success
        assert c.get('/backups').status_code==404
        print('PASS snapshot API with mock database, isolation and deletion')
