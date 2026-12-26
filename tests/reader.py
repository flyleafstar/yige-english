"""Smoke-test the 6-page local trial with a synthetic microphone, using a temporary profile.
Run python3 tests/reader.py chrome full or python3 tests/reader.py wk.
Start serve.py --port 18733 first. The local book package is required.
"""
import tempfile,os
from playwright.sync_api import sync_playwright
import sys,zipfile,json,time,wave,io,struct
from pathlib import Path
wk='wk' in sys.argv;full='full' in sys.argv
scratch=tempfile.TemporaryDirectory()
os.chdir(scratch.name)
prefix='book'
host='http://127.0.0.1:18733/'
errors=[]
with sync_playwright() as p:
 b=p.webkit.launch() if wk else p.chromium.launch(channel='chrome',args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
 ctx=b.new_context(viewport={'width':1180,'height':820},has_touch=True,is_mobile=True)
 page=ctx.new_page()
 page.set_default_timeout(10000)
 page.on('pageerror',lambda e:(errors.append(str(e)),print('ERROR',e)))
 page.on('response',lambda r:errors.append(r.url[:72]) if r.status>=400 else None)
 page.on('request',lambda r:errors.append(r.url[:72]) if r.method!='GET' or not r.url.startswith((host,'blob:','data:')) else None)
 def btn(a,v=None):return page.locator('[data-act="'+a+'"]'+('' if v is None else '[data-key="'+str(v)+'"]')).first
 def click(a,v=None):btn(a,v).click()
 def shot(k,w=0,h=0):
  if w:page.set_viewport_size({'width':w,'height':h})
  page.wait_for_timeout(250)
  page.screenshot(path=prefix+k+'.png',full_page=True)
  assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1"),k
 def mock():
  page.evaluate("""() => {
  const fake=async()=>{
   const ctx=new AudioContext();await ctx.resume();
   const dst=ctx.createMediaStreamDestination();
   const node=ctx.createBufferSource();const res=await fetch('audio/words/day.mp3');
   node.buffer=await ctx.decodeAudioData(await res.arrayBuffer());node.loop=true;
   node.connect(dst);node.start();window.mockTrack={ctx,node,dst};return dst.stream
  };
  Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:fake},configurable:true});
  window.mockGet=fake
  }""")
  assert page.evaluate('navigator.mediaDevices.getUserMedia===window.mockGet && !!window.mockGet')
 def take(t=870):
  click('record')
  btn('stopMic').wait_for()
  page.wait_for_timeout(t)
  click('stopMic')
  btn('keep').wait_for()
 try:
  page.goto(host+'reader.html?sample&test',wait_until='networkidle')
  page.locator('.reading').wait_for()
  print('opened',page.locator('.readerTitle').inner_text(),page.locator('.bookScore').inner_text())
  shot('0')
  click('model')
  page.locator('.listenModel.sounding').wait_for()
  click('line',2)
  shot('landscape',1024,768)
  shot('portrait',834,1194)
  shot('mobile',390,844)
  shot('narrow',320,678)
  page.set_viewport_size({'width':1024,'height':768})
  click('enlarge')
  page.locator('dialog .hotspot').first.click()
  click('dismiss')
  assert page.locator('.sentence.now').first.inner_text().strip().endswith('way.')
  click('allModel')
  page.get_by_text('第 2 / 19 句',exact=True).wait_for()
  click('stop')
  click('go',0)
  mock()
  take(950)
  click('draft');shot('draft')
  click('redo');btn('stopMic').wait_for();page.wait_for_timeout(920)
  click('stopMic');click('keep')
  page.get_by_text('第 2 / 19 句',exact=True).wait_for()
  page.reload(wait_until='networkidle')
  assert '1 / 19' in page.locator('.bookScore').inner_text()
  print('first persisted')
  click('allMine')
  page.locator('.sentence.now.sounding').wait_for()
  btn('model').wait_for()
  click('gap');mock()
  if full:
   for j in range(1,19):
    page.get_by_text('第 '+str(j+1)+' / 19 句',exact=True).wait_for()
    take(690+20*j);click('keep');print('record',j+1)
   page.locator('dialog.finish').wait_for()
   shot('done')
   page.locator('dialog [data-act=allMine]').click()
   btn('stop').wait_for();page.locator('.sentence.now.sounding').wait_for()
   heard=[]
   t=time.time()
   while time.time()-t<50:
    status=page.locator('.nextLine small').inner_text()
    if status not in heard:heard.append(status)
    if btn('model').count():break
    page.wait_for_timeout(100)
   print('heard',heard)
   assert len(heard)==19
   with page.expect_download() as dl:click('wav')
   dl.value.save_as(prefix+'.wav')
   click('tools')
   with page.expect_download() as dl:click('export')
   dl.value.save_as(prefix+'.zip')
   z=zipfile.ZipFile(prefix+'.zip');d=json.loads(z.read('lili.json'))
   lines=[l for pp in d['books'][0]['pages'] for l in pp['lines']]
   result=wave.open(prefix+'.wav','rb');assert result.getframerate()==16000
   expected=[]
   for j,l in enumerate(lines):
    ss=wave.open(io.BytesIO(z.read('books/'+l['take']['id']+'.wav')),'rb')
    expected.append(ss.getnframes()/ss.getframerate())
   assert abs(result.getnframes()/16000-sum(expected)-.35*18)<.06
   print('WAV',result.getnframes()/16000,'seconds, checked 19 takes')
   page.goto(host+'?test',wait_until='networkidle')
   page.locator('nav [data-v=archive]').click();shot('archive')
   assert '19 段录音' in page.locator('.collection').inner_text()
   with page.expect_download() as dl:page.locator('[data-do=export]').click()
   dl.value.save_as(prefix+'-family.zip')
   ctx2=b.new_context();pg=ctx2.new_page();pg.goto(host+'?test',wait_until='networkidle')
   pg.locator('nav [data-v=archive]').click();pg.locator('#restore').set_input_files(prefix+'-family.zip')
   pg.locator('[data-do=merge]').click();pg.locator('[data-do=openStory]').click()
   pg.locator('.bookScore.finished').wait_for()
   pg.locator('[data-act=allMine]').click();pg.locator('.sentence.now.sounding').wait_for()
   print('restored full archive')
  print('errors',errors);assert not errors
 except Exception as ex:
  print('failed',str(ex)[:310],page.locator('body').inner_text()[:380])
  page.screenshot(path=prefix+'-error.png',full_page=True)
  raise
 finally:b.close()
