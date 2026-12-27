"""Serve the app on PORT 18733. Pass wk for WebKit or full for synthetic microphone practice."""
import sys,os,base64
from pathlib import Path
from playwright.sync_api import sync_playwright
wk='wk' in sys.argv
port=os.getenv('PORT','18733')
host='http://127.0.0.1:'+port+'/'
with sync_playwright() as pw:
 b=pw.webkit.launch() if wk else pw.chromium.launch(channel='chrome',args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
 ctx=b.new_context(viewport={'width':390 if wk else 1024,'height':844 if wk else 768},has_touch=True,is_mobile=True,service_workers='block' if wk else 'allow')
 p=ctx.new_page();p.set_default_timeout(55000)
 errors=[]
 p.on('pageerror',lambda e:(print('ERROR',e),errors.append(str(e))))
 p.on('response',lambda r:errors.append(r.url) if r.status>=400 else None)
 p.on('request',lambda r:errors.append(r.url) if not r.url.startswith((host,'data:','blob:')) or r.method!='GET' else None)
 def tap(s):p.locator(s).first.tap()
 def show(s):p.locator(s).first.wait_for()
 def c(s):tap('[data-coach='+s+']')
 def a(s):tap('[data-act='+s+']')
 def shot(n):
  p.wait_for_timeout(300)
  if os.getenv('PICS'):p.screenshot(path=os.getenv('PICS')+n+'.png')
  assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
 p.goto(host+'?coach' + ('&test' if wk else ''));show('dialog.coach');shot('intro')
 c('try');c('check');show('.coachWord');shot('practice')
 assert p.locator('.coachWord mark').inner_text()=='ai',p.locator('.coachWord').inner_text()
 c('speakWord');show('[data-coach=speakLine]');shot('line')
 c('speakLine');show('.coachBody h3:has-text("清楚")');shot('win')
 c('close');print('PASS model demo',errors)
 assert p.evaluate("""async()=>{
   const {listenFor}=await import('./coach-engine.js');

   const model=await (await fetch('audio/coach/trainGood.mp3')).blob();
   const correct=await listenFor('This train is red.',model);
   const unknown=await listenFor('123',model);
   return correct.kind==='clear'&&unknown.kind==='unsupported';
 }""")
 if not wk:
  p.evaluate("async()=>{await navigator.serviceWorker.ready}")
  ctx.set_offline(True)
  p.reload()
  show('dialog.coach')
  c('try');c('check');show('.coachWord mark')
  assert p.locator('.coachWord mark').inner_text()=='ai'
  c('close');print('PASS offline analysis after cache')
  ctx.set_offline(False)
 if 'full' in sys.argv:
  tap('[data-do=coach]');c('toggle');show('[data-coach=try]');c('close')
  p.goto(host+'reader.html?story=0008&test');show('[data-act=coach]')
  p.evaluate("""async()=>{
    const db=await import('./store.js'),s=await db.latest(),book=s.books[0];
    book.pages[0].lines[0].text='This train is red.';
    await db.save(s,[[book.pages[0].lines[0].model,await(await fetch('audio/coach/trainModel.mp3')).blob()]]);
  }""")
  p.reload();show('[data-act=coach]')
  assert '陪读已开' in p.locator('[data-act=coach]').inner_text()
  shot('reader')
  def mic(file,sel,stop):
   data=base64.b64encode((Path(__file__).resolve().parents[1]/'web/audio/coach'/file).read_bytes()).decode()
   duration=p.evaluate("""async b=>{
    const ac=new AudioContext();await ac.resume();
    const buf=await ac.decodeAudioData(Uint8Array.from(atob(b),c=>c.charCodeAt(0)).buffer);
    const fake=async()=>{await ac.resume();const dst=ac.createMediaStreamDestination(),node=ac.createBufferSource();
     node.buffer=buf;node.connect(dst);node.start(ac.currentTime+.24);window.mock={ac,node,dst};return dst.stream};
    Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:fake},configurable:true});return buf.duration;
   }""",data)
   tap(sel);show(stop+':enabled');p.wait_for_timeout(duration*1000+480);tap(stop)
  mic('trainTry.mp3','[data-act=record]','[data-act=stopMic]')
  show('.coachWord, .coachBody [data-coach=speakLine], .coachBody [data-coach=save]')
  shot('live');print('LIVE',p.locator('dialog.coach').inner_text()[:144])
  assert p.locator('.coachWord mark').inner_text(timeout=2000)=='ai'
  mic('trainWord.mp3','[data-coach=speakWord]','[data-coach=stop]')
  show('[data-coach=speakLine]')
  mic('trainGood.mp3','[data-coach=speakLine]','[data-coach=stop]')
  show('h3:has-text("这次读得很清楚")')
  c('save');show('.bookScore:has-text("1 / 8")')
  state=p.evaluate("async()=>await(await import('./store.js')).latest()")
  line=state['books'][0]['pages'][0]['lines'][0]
  assert line.get('first') and line['take']['coaching']['improved'],line
  assert sorted(k.split(':')[0] for k in state['starIds'])==['coach','page'],state['starIds']
  print('PASS synthetic mic, reread, coach and page awards')
  p.goto(host+'reader.html?id=yige-story-0008&compare=0&test')
  tap('dialog.finish [data-act=dismiss]')
  mic('trainTry.mp3','[data-act=record]','[data-act=stopMic]')
  show('.coachWord mark')
  mic('trainWord.mp3','[data-coach=speakWord]','[data-coach=stop]')
  show('[data-coach=speakLine]')
  mic('trainGood.mp3','[data-coach=speakLine]','[data-coach=stop]')
  show('h3:has-text("这次读得很清楚")')
  c('save')
  p.wait_for_function("async rev=>(await(await import('./store.js')).latest()).rev>rev",arg=state['rev'])
  again=p.evaluate("async()=>await(await import('./store.js')).latest()")
  assert again['starIds']==state['starIds']
  updated=again['books'][0]['pages'][0]['lines'][0]
  assert updated['first']==line['first'] and updated['take']['id']!=line['take']['id']
  print('PASS no duplicate awards, first version retained')
 assert not errors,errors
 b.close()
