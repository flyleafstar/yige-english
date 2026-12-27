"""No personal data. In-process test server and fresh browser contexts."""
from functools import partial
from pathlib import Path
from http.server import ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright
import sys, os, tempfile
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from serve import Handler

wk='wk' in sys.argv
root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as td, sync_playwright() as pw:
 os.environ.pop('YIGE_CLOUD_ORIGIN',None)
 os.environ['YIGE_VAULT_DIR']=td
 server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(root/'web')))
 Thread(target=server.serve_forever,daemon=True).start()
 addr='http://127.0.0.1:%s/'%server.server_port
 b=pw.webkit.launch() if wk else pw.chromium.launch(channel='chrome')
 errs=[]
 def new():
  page=b.new_page(viewport={'width':390 if wk else 834,'height':900},has_touch=True,is_mobile=True,service_workers='block')
  page.set_default_timeout(12000)
  page.on('pageerror',lambda e:errs.append(str(e)))
  page.on('request',lambda r:errs.append(r.url) if not r.url.startswith((addr,'data:','blob:')) else None)
  page.on('response',lambda r:print('http',r.status,r.url) if r.status>=400 else None)
  return page
 def tap(s):p.locator(s).first.tap()
 def show(s):p.locator(s).first.wait_for()
 def v(a):tap('[data-vault="'+a+'"]')
 def shot(n):
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1 && document.querySelector(".vault").scrollWidth<=document.querySelector(".vault").clientWidth+1')
  if os.getenv('PICS'):p.screenshot(path=os.getenv('PICS')+n+'.png')
 def cloud(pin):
  p.goto(addr+'?cloud&test')
  tap('[data-do=cloud]')
  p.fill('#parentCode',pin)
  if p.locator('#parentAgain').count():p.fill('#parentAgain',pin)
  tap('dialog.rewards button[type=submit]')
  show('[data-vault=file]')
  print(p.locator('.vault h2').inner_text())
  show('[data-vault=new]')
 def count():return len(list(Path(td).glob('*.yige')))
 def read():return p.evaluate("""async()=>{
  const db=await import('./store.js'),s=await db.latest(),t=s.books?.[0].pages[0].lines[0].take;
  return [s.rev,s.family?.pin?.value,s.starIds,s.family?.gifts?.length,s.family?.history?.length,s.books?.length||0,
   t?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await(await db.clip(t.id)).arrayBuffer()))):null];
 }""")
 phrase='Demo only : 681726'
 p=new()
 p.goto(addr+'reader.html?story=0008&test')
 show('[data-act=record]')
 p.evaluate("""()=>{const fake=async()=>{
   const ac=new AudioContext();await ac.resume();const dst=ac.createMediaStreamDestination(),node=ac.createBufferSource();
   node.buffer=await ac.decodeAudioData(await (await fetch('audio/words/day.mp3')).arrayBuffer());
   node.loop=true;node.connect(dst);node.start();window.mock={ac,dst,node};return dst.stream};
   Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:fake},configurable:true})}""")
 tap('[data-act=record]');show('[data-act=stopMic]');p.wait_for_timeout(1100);tap('[data-act=stopMic]');tap('[data-act=keep]')
 p.wait_for_function("""async()=>!!(await(await import('./store.js')).latest()).books[0].pages[0].lines[0].take""")
 p.evaluate("""async()=>{const db=await import('./store.js'),s=await db.latest(),gift={name:'Sample',cost:1,id:crypto.randomUUID(),photo:''};
  s.family={gifts:[gift],history:[{...gift,time:Date.now()}],active:false};s.starIds=['demo-one','demo-two'];await db.save(s)}""")
 cloud('8256');shot('home')
 assert not count()
 before=read()
 assert before[-1] and before[1]
 v('new');shot('form')
 p.fill('#phrase',phrase);p.fill('#again',phrase);p.check('#automatic')
 v('save');show('.vaultNotice');shot('saved')
 assert count()==1
 raw=next(Path(td).glob('*.yige')).read_bytes()
 assert raw.startswith(b'YIGE4') and b'lili.json' not in raw and phrase.encode() not in raw
 assert p.evaluate("""async()=>{const c=await(await import('./store.js')).readAuto();
   return !c.key.extractable && c.key.usages.join()==='encrypt' && !c.password}""")
 print('PASS sealed archive and restricted automatic key')
 v('close')
 # Move the clock for a new session. Only shorten the auto timer in this test.
 p.evaluate("""async()=>{const db=await import('./store.js'),s=await db.latest(),a=await db.readAuto();
  await db.writeAuto({...a,at:1});const st=window.setTimeout;window.setTimeout=(f,t,...x)=>st(f,t===45000?100:t,...x);
  await db.save({...s,guide:!s.guide})}""")
 for _ in range(70):
  if count()==2:break
  p.wait_for_timeout(100)
 assert count()==2
 cloud('8256');v('disable');show('.vaultNotice')
 assert p.evaluate("async()=>!(await (await import('./store.js')).readAuto())")
 v('file');p.fill('#phrase',phrase);p.fill('#again',phrase);v('makeFile')
 with p.expect_download() as dl:v('download')
 dl.value.save_as(str(Path(td)/'test.bin'))
 assert (Path(td)/'test.bin').read_bytes().startswith(b'YIGE4')
 print('PASS automatic version, stop and file export')
 p.close()
 p=new();cloud('4516')
 empty=read()
 assert not empty[-1] and before[1]!=empty[1]
 v('read-1');p.fill('#phrase','incorrect password');v('preview')
 show('.vaultMessage:has-text("口令不对")')
 assert read()==empty
 p.fill('#phrase',phrase);v('preview');show('[data-vault=apply]');shot('preview')
 assert read()==empty
 v('apply');show('.vaultNotice')
 restored=read()
 assert restored[1]==empty[1] and restored[2:]==before[2:],(before,restored)
 print('PASS password, preview, exact recording, rewards and independent PIN')
 v('read-1');p.fill('#phrase',phrase);v('preview');show('b:has-text("没有需要新增")')
 v('back')
 def load(data):
  p.set_input_files('#vaultFile',dict(name='demo.yige',mimeType='application/octet-stream',buffer=data))
  p.fill('#phrase',phrase);v('preview')
 load(raw[:-1]+bytes([raw[-1]^1]));show('.vaultMessage:has-text("损坏")')
 assert read()==restored
 v('back');load((Path(td)/'test.bin').read_bytes());show('b:has-text("没有需要新增")')
 v('back');v('close')
 p.evaluate("""async()=>{const db=await import('./store.js'),s=await db.latest();s.books[0].title='My current version';s.starIds.push('demo-three');await db.save(s)}""")
 cloud('4516');v('read-1');p.fill('#phrase',phrase);v('preview');show('.vaultInfo:has-text("另存副本")');v('apply');show('.vaultNotice')
 assert read()[5]==2 and len(read()[2])==3
 v('read-1');p.fill('#phrase',phrase);v('preview');show('b:has-text("没有需要新增")')
 print('PASS tamper rejection, file import, deduplication, conflict copy and local stars')
 assert not errs,errs
 b.close();server.shutdown();server.server_close()
