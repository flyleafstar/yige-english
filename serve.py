"""Serve the family app on loopback and accept only sealed archives."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.request import urlopen
import subprocess, argparse, os, vault

class Handler(SimpleHTTPRequestHandler):
    extensions_map = dict(SimpleHTTPRequestHandler.extensions_map, **{'.webmanifest':'application/manifest+json','.js':'text/javascript', '.wasm':'application/wasm', '.woff2':'font/woff2', '.webp':'image/webp'})
    def do_POST(self):
        if self.path.startswith('/_vault/'):
            return vault.handle(self)
        self.send_error(404)
    def do_GET(self):
        if self.path == '/local/voice/narrators.json' and not Path(self.translate_path(self.path)).is_file():
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', '2')
            self.end_headers()
            self.wfile.write(b'[]')
            return
        super().do_GET()
    def log_message(self, format, *args):
        pass
    def list_directory(self, path):
        self.send_error(404)
    def end_headers(self):
        self.send_header('Cache-Control','no-cache')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Permissions-Policy','microphone=(self), camera=(self), geolocation=()')
        self.send_header('Content-Security-Policy', "default-src 'self'; script-src 'self' 'wasm-unsafe-eval' 'unsafe-inline' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self' blob: data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
        super().end_headers()

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--open',action='store_true')
    parser.add_argument('--port',type=int,default=18732)
    opts=parser.parse_args()
    if os.getenv('YIGE_CLOUD_ORIGIN') and (Path(__file__).resolve().parent/'web/local').exists():
        parser.error('Cloud deployments must use a clean build without web/local.')
    url='http://127.0.0.1:%s/' % opts.port
    try:
        server=ThreadingHTTPServer(('127.0.0.1',opts.port),partial(Handler,directory=str(Path(__file__).resolve().parent/'web')))
    except OSError:
        if not opts.open: raise
        with urlopen(url+'app.webmanifest',timeout=2) as f:
            if '一格英语' not in f.read().decode(): raise
        subprocess.run(['open',url])
        raise SystemExit(0)
    print('一格英语已启动  '+url+'\n保留此窗口即可使用。按 Control + C 停止服务。',flush=True)
    if opts.open: subprocess.Popen(['open',url])
    try: server.serve_forever()
    except KeyboardInterrupt: pass
    finally: server.server_close()
