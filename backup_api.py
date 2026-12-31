"""Independent encrypted snapshots. Local render jobs never require Postgres."""
import contextlib, hashlib, os, re, threading, time
from fastapi import APIRouter, Body, HTTPException, Request, Response

router = APIRouter()
dsn = os.environ.pop("CUTFRAME_VAULT_URL", "")
slots = threading.BoundedSemaphore(3)
writes = []
limit_lock = threading.Lock()

@contextlib.contextmanager
def database():
    if not dsn:
        raise HTTPException(503, "Storage unavailable on this worker.")
    if not slots.acquire(False):
        raise HTTPException(429, "Storage busy. Try again shortly.")
    try:
        import psycopg
        with psycopg.connect(dsn, connect_timeout=15, prepare_threshold=None) as conn:
            conn.execute("SET LOCAL statement_timeout = '8s'")
            yield conn
    except HTTPException:
        raise
    except Exception as exc:
        reason = next((item for item in ("password authentication failed","channel binding","ssl error","permission denied","does not exist","timed out","unsupported startup parameter","connection refused","could not translate host","network is unreachable","endpoint id") if item in str(exc).lower()),"unknown")
        print("Vault error",type(exc).__name__,getattr(exc,"sqlstate",None),reason,flush=True)
        raise HTTPException(503, "Storage unavailable. Keep a local copy and retry.") from None
    finally:
        slots.release()

def handle(request):
    token = request.headers.get("authorization", "")
    if not re.fullmatch(r"Bearer [A-Za-z0-9_-]{43}", token):
        raise HTTPException(404, "Unknown backup.")
    return hashlib.sha256(token[7:].encode()).digest()

@router.post("/backups")
def save_backup(request: Request, payload: bytes = Body(media_type="application/octet-stream")):
    if not payload.startswith(b"CFLOCK01") or not 54 <= len(payload) <= 262144:
        raise HTTPException(422, "Use an encrypted timeline up to 256 KiB.")
    key = handle(request)
    with limit_lock:
        now = time.monotonic()
        writes[:] = [t for t in writes if now-t < 3600]
        if len(writes) >= 60:
            raise HTTPException(429, "Backup limit reached. Try later.")
        writes.append(now)
    with database() as conn:
        conn.execute("SELECT pg_advisory_xact_lock(3406)")
        if conn.execute("SELECT count(*) FROM cutframe_backups").fetchone()[0] >= 1500:
            raise HTTPException(507, "Backup space full. Keep a local copy.")
        if not conn.execute("INSERT INTO cutframe_backups(handle,payload) VALUES (%s,%s) ON CONFLICT DO NOTHING RETURNING created",(key,payload)).fetchone():
            raise HTTPException(409, "This recovery code already has a backup.")
    return {"saved": True}

@router.get("/backups")
def read_backup(request: Request):
    key = handle(request)
    with database() as conn:
        row = conn.execute("SELECT payload FROM cutframe_backups WHERE handle=%s",(key,)).fetchone()
        if not row:
            raise HTTPException(404, "Unknown backup.")
        return Response(bytes(row[0]), media_type="application/octet-stream")

@router.delete("/backups")
def delete_backup(request: Request):
    key = handle(request)
    with database() as conn:
        if not conn.execute("DELETE FROM cutframe_backups WHERE handle=%s RETURNING created",(key,)).fetchone():
            raise HTTPException(404, "Unknown backup.")
    return {"deleted": True}

def probe():
    if dsn:
        try:
            with database() as conn:
                conn.execute("SELECT 1 FROM cutframe_backups LIMIT 1")
            print("Vault connected", flush=True)
        except HTTPException:
            pass
