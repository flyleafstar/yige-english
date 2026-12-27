"""Run against serve.py with a throwaway browser profile. Uses only original sample art and a synthetic mic."""
import os,sys,tempfile,zipfile,json,re
from pathlib import Path
from playwright.sync_api import sync_playwright
wk='wk' in sys.argv
host='http://127.0.0.1:'+os.getenv('PORT','18733')+'/'
with tempfile.TemporaryDirectory() as td, sync_playwright() as pw:
 b=pw.webkit.launch() if wk else pw.chromium.launch(channel='chrome',args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
 c=b.new_context(viewport={'width':390 if wk else 1024,'height':844 if wk else 768},has_touch=True,is_mobile=True,service_workers='block')
 p=c.new_page();p.set_default_timeout(9000)
 errors=[]
 p.on('pageerror',lambda e:(print('pageerror',e),errors.append(str(e))))
 p.on('response',lambda r:errors.append(r.url) if r.status>=400 else None)
 p.on('request',lambda r:errors.append(r.url) if not r.url.startswith((host,'blob:','data:')) or r.method!='GET' else None)
 def shot(name):
  p.wait_for_timeout(100)
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),name
  if os.getenv('PICS'):p.screenshot(path=os.getenv('PICS')+name+'.png')
 def click(kind,a):p.locator('[data-'+kind+'="'+a+'"]:visible').last.tap()
 def act(a):click('act',a)
 def do(a):click('do',a)
 def q(a):click('quiz',a)
 def score():return int(p.locator('.coin b').first.inner_text())
 def state():return p.evaluate("async()=>await (await import('./store.js')).latest()")
 def station(k):
  p.locator('.stopCard').nth(k).tap()
  p.locator('.tripStrip' if k in [2,3,5,6] else '.keyLesson').wait_for()
 def win(n):
  p.wait_for_selector('.tripWin[open]',timeout=22000)
  print('pass',p.locator('.tripWin h2').inner_text(),score())
  assert score()==n,(score(),n)
  act('home')
  p.wait_for_selector('.routeHero')
  assert score()==n
 def take():
  if wk:
   p.evaluate("""() => {const fake=async()=>{
     const ctx=new AudioContext();await ctx.resume();
     const dst=ctx.createMediaStreamDestination();
     const node=ctx.createBufferSource();const res=await fetch('audio/words/day.mp3');
     node.buffer=await ctx.decodeAudioData(await res.arrayBuffer());node.loop=true;
     node.connect(dst);node.start();window.mockTrack={ctx,node,dst};return dst.stream
   };Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:fake},configurable:true})}""")
  act('record');p.locator('[data-act=stopMic]').wait_for()
  p.wait_for_timeout(920);act('stopMic');act('keep')
 def solve(k,fail=False):
  p.wait_for_selector('.tripQuiz[open]')
  words=p.evaluate("""async k=>{
   const state=await (await import('./store.js')).latest(),j=await import('./journey.js');
   const w=j.stationData(state.books[0],state.paths[0],k).words;
   return w.map(v=>j.question(v,w,k).answer)
  }""",k)
  for i,ans in enumerate(words):
   p.get_by_text(f'第 {i+1} / {len(words)} 题',exact=True).wait_for()
   if fail and i==0:
    wrong=p.locator('.quizChoices button').filter(has_not_text=re.compile('^'+ans+'$')).first
    wrong.tap();p.wait_for_selector('.tryChoice')
    p.reload();p.wait_for_selector('.tripQuiz');shot('wrong')
   if fail and i==1:
    q('hint');p.wait_for_selector('.quizStatus:has-text("听一听")')
   p.locator('.quizChoices button').get_by_text(ans,exact=True).first.tap()
   q('next')
 try:
  p.goto(host);do('camp');p.wait_for_selector('.routeHero')
  assert 'A Day at Camp' in p.locator('.routeHero').inner_text()
  for w,h in [(320,640),(390,844),(500,900),(710,960),(768,1024),(834,1194),(1024,768),(1366,860)]:
   p.set_viewport_size({'width':w,'height':h});shot('home'+str(w))
  p.set_viewport_size({'width':390 if wk else 1024,'height':844 if wk else 768})
  assert score()==0
  station(0);shot('spell')
  for i in range(5):
   p.get_by_text(f'第 {i+1} / 5 个词',exact=True).wait_for()
   for s in p.locator('.keyParts button').all_inner_texts():
    p.locator('.keyTiles button:enabled').get_by_text(s,exact=True).first.tap()
   click('keyword','next')
   if i==0:
    p.get_by_text('第 2 / 5 个词',exact=True).wait_for()
    p.reload();p.wait_for_selector('.keyParts')
  win(1);station(1);shot('listen')
  solve(1,True);win(2)
  do('report');p.locator('[data-do=revisit]').wait_for();shot('report')
  assert '3 / 5' in p.locator('.routeStats').inner_text()
  do('revisit');solve(7);win(2)
  do('report');assert not p.locator('[data-do=revisit]').count()
  do('close')
  for k,n in [(2,3),(3,3),(4,5),(5,2)]:
   station(k)
   if k==4:
    shot('gap');solve(4)
   else:
    shot('read'+str(k))
    for i in range(n):
     take()
     if i<n-1:
      p.locator('.tripStrip').filter(has_text=f'{i+1} / {n}').wait_for()
      if k==2 and i==0:
       p.reload();p.wait_for_selector('.tripStrip')
       assert 'We pack a bag.' in p.locator('.sentence.now').inner_text()
   win(k+1)
  station(6);act('reviewPart');p.wait_for_selector('[data-act=stop]');act('stop')
  assert score()==6
  act('reviewPart');win(7);shot('done')
  assert len(p.locator('.stopCard.passed').all())==7
  station(2);act('reviewPart');win(7)
  do('resumeStory');p.wait_for_selector('.reading')
  p.locator('.tiny').first.tap();take();p.locator('.tiny').first.tap()
  p.wait_for_selector('[data-act=compare]');shot('compare')
  act('compare');p.wait_for_selector('.readHint:has-text("最新的录音")')
  act('saveAudio')
  p.locator('.audioOut select').select_option(index=3)
  assert '对比' in p.locator('.audioOut option:checked').inner_text()
  with p.expect_download() as comparison:p.locator('.audioOut .primary').tap()
  assert comparison.value.suggested_filename.endswith('对比.mp3')
  assert comparison.value.path().stat().st_size>5000
  act('tools')
  with p.expect_download() as dl:act('export')
  file=Path(td)/'book.zip';dl.value.save_as(file)
  with zipfile.ZipFile(file) as z:
   data=json.loads(z.read('lili.json'))
   assert len(data['paths'][0]['log'])==9
   assert len(z.namelist())==1+4+8+8+1
  new=b.new_context(has_touch=True,service_workers='block');p=new.new_page()
  p.set_default_timeout(8000)
  p.goto(host+'reader.html');p.wait_for_selector('.startBook')
  p.locator('#uploadBook').set_input_files(file)
  p.wait_for_selector('.reading')
  assert score()==0
  p.locator('.tiny').first.click()
  p.locator('[data-act=compare]').wait_for()
  p.goto(host);p.wait_for_selector('.routeHero')
  assert p.locator('.stopCard.passed').count()==7
  assert '8 / 8' in p.locator('.bookMeter').inner_text()
  do('report');p.locator('.comparisons summary').click();do('compareStory')
  p.locator('#modal [data-act=compare]').wait_for()
  act('compare');p.locator('.readHint:has-text("最新的录音")').wait_for()
  act('tools');act('erase');act('confirm')
  p.locator('.bookScore:has-text("7 / 8")').wait_for()
  assert not p.locator('[data-act=compare]').count()
  assert not errors,errors
  print('PASS backup, first/latest, error review, 7 stations, 7 stars, no external requests')
 except Exception:
  print(p.url,p.locator('body').inner_text()[-850:],errors)
  raise
 finally:b.close()
