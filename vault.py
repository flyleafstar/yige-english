"""Private, immutable encrypted archives for one family. No directory listing or delete API."""
import datetime
import hashlib
import hmac
import json
import os
import re
import tempfile
import uuid
from pathlib import Path

LIMIT = 128 * 1024 * 1024
MAGIC = b'YIGE4\x00\x01'
VERSION = re.compile(r'(\d{13})-([0-9a-f]{32})\.yige')
ICLOUD = Path.home() / 'Library/Mobile Documents/com~apple~CloudDocs'


def configured():
    root = os.getenv('YIGE_VAULT_DIR')
    if root:
        return Path(root).expanduser().resolve(), 'folder'
    if ICLOUD.is_dir():
        return ICLOUD / '一格英语' / '家庭存档', 'icloud'
    return None, 'none'


def item(path):
    return dict(name=path.name, time=int(path.name[:13]), size=path.stat().st_size)


def create_archive(root, stream, size):
    if not (len(MAGIC) + 44 < size <= LIMIT):
        raise ValueError('size')
    root.mkdir(mode=0o700, parents=True, exist_ok=True)
    name = '%013d-%s.yige' % (int(datetime.datetime.now().timestamp()*1000), uuid.uuid4().hex)
    target = root / name
    digest = hashlib.sha256()
    tmp = None
    try:
        with tempfile.NamedTemporaryFile(dir=root, prefix='.pending-', delete=False) as out:
            tmp = Path(out.name)
            remaining = size
            while remaining:
                data = stream.read(min(remaining, 512*1024))
                if not data or (remaining == size and not data.startswith(MAGIC)):
                    raise ValueError('format')
                digest.update(data)
                out.write(data)
                remaining -= len(data)
            out.flush()
            os.fsync(out.fileno())
        check = hashlib.sha256()
        with tmp.open('rb') as handle:
            for chunk in iter(lambda:handle.read(512*1024), b''):
                check.update(chunk)
        if check.digest() != digest.digest():
            raise OSError('archive verification failed')
        tmp.replace(target)
        return dict(item(target), digest=digest.hexdigest())
    finally:
        if tmp and tmp.exists():
            tmp.unlink()


def handle(handler):
    def send(code, obj):
        raw = obj if isinstance(obj, bytes) else json.dumps(obj).encode()
        handler.send_response(code)
        handler.send_header('Content-Type', 'application/octet-stream' if isinstance(obj, bytes) else 'application/json')
        handler.send_header('Content-Length', str(len(raw)))
        handler.send_header('Cache-Control', 'no-store')
        handler.end_headers()
        handler.wfile.write(raw)

    headers = handler.headers
    origin = headers.get('Origin', '')
    host = headers.get('Host', '')
    port = handler.server.server_port
    root, provider = configured()
    external = os.getenv('YIGE_CLOUD_ORIGIN', '')
    if external:
        key = os.getenv('YIGE_CLOUD_TOKEN', '')
        if (not external.startswith('https://') or origin != external or
                provider != 'folder' or len(key) < 32):
            return send(403, {})
        if not hmac.compare_digest(headers.get('Authorization', '').encode(), ('Bearer '+key).encode()):
            return send(401, {})
        provider = 'server'
    elif host not in ('127.0.0.1:'+str(port), 'localhost:'+str(port)) or origin != 'http://'+host:
        return send(403, {})
    if headers.get('X-Yige-Archive') != '4' or headers.get('Transfer-Encoding'):
        return send(403, {})
    if root is not None and (root == Path(handler.directory).resolve() or Path(handler.directory).resolve() in root.parents):
        return send(403, {})
    dest = hashlib.sha256((provider+'|'+str(root)).encode()).hexdigest()
    try:
        if handler.path == '/_vault/list':
            items = []
            if root and root.is_dir():
                items = [item(p) for p in root.iterdir() if VERSION.fullmatch(p.name)
                         and not p.is_symlink() and p.is_file() and p.stat().st_size <= LIMIT]
            return send(200, dict(provider=provider, dest=dest, versions=sorted(items,key=lambda f:f['time'], reverse=True)))
        if root is None:
            return send(503, {})
        if handler.path == '/_vault/save':
            if headers.get('X-Yige-Destination') != dest:
                return send(409, {})
            length = int(headers.get('Content-Length', '0'))
            if headers.get_content_type() != 'application/octet-stream' or length > LIMIT:
                return send(413, {})
            handler.connection.settimeout(90)
            return send(201,create_archive(root,handler.rfile,length))
        if handler.path.startswith('/_vault/get/'):
            name = handler.path[len('/_vault/get/'):]
            if VERSION.fullmatch(name):
                path = root/name
                if not path.is_symlink() and path.is_file() and path.stat().st_size <= LIMIT:
                    return send(200,path.read_bytes())
    except (ValueError, OverflowError):
        return send(400, {})
    except OSError:
        return send(503, {})
    return send(404, {})
