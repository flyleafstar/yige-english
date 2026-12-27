"""Run with PORT=18733 using serve.py, in Chromium or pass wk for WebKit. No real mic."""
import os,sys,zipfile,json,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
wk='wk' in sys.argv
host='http://127.0.0.1:'+os.getenv('PORT','18733')+'/'
with tempfile.TemporaryDirectory() as td, sync_playwright() as pw:
 b=pw.webkit.launch() if wk else pw.chromium.launch(channel='chrome',args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
 ctx=b.new_context(viewport={'width':390 if wk else 1024,'height':844 if wk else 768},has_touch=True,is_mobile=True,service_workers='block')
 p=ctx.new_page();p.set_default_timeout(15000)
 errors=[];requests=[]
 p.on('pageerror',lambda e:(print(e),errors.append(str(e))))
 p.on('response',lambda r:errors.append(r.url) if r.status>=400 else None)
 p.on('request',lambda r:requests.append(r.url) if r.url.startswith((host,'blob:','data:')) and r.method=='GET' else errors.append(r.url))
 def tap(s):p.locator(s).first.tap()
 def show(s):p.locator(s).first.wait_for()
 def state():return p.evaluate("async()=>await (await import('./store.js')).latest()")
 def width():assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
 def sound(s):
  tap(s);show(s+'.sounding');p.locator(s+'.sounding').first.wait_for(state='detached')
 p.goto(host+'?library&test')
 show('.storySpot')
 assert p.locator('[data-do=feature]').count()==5
 for w in [320,390,720,744,834,1024,1180,1366,390 if wk else 1024]:
  p.set_viewport_size({'width':w,'height':844})
  width()
 sound('[data-do=snippet][data-v=en]');sound('[data-do=snippet][data-v=zh]')
 tap('.storyCollection [data-do=studio]');show('.speechStudio')
 tap('[data-rate="0.78"]')
 p.locator('#sound-zh').select_option('light')
 p.locator('#sound-en').select_option('american')
 tap('#twice');tap('[data-save]')
 p.reload()
 show('.storySpot')
 cfg=p.evaluate("JSON.parse(localStorage['yige.speech.1'])")
 assert cfg==dict(zh='light',en='american',pace=.78,repeat=2),cfg
 print('PASS settings and bilingual preview')
 meta=p.evaluate("async()=> (await import('./stories.js')).stories")
 assert sum(len(s['pages']) for s in meta)==40
 assert sum(len(page) for s in meta for page in s['pages'])==47
 assert p.evaluate("""async()=>{
   const {stories}=await import('./stories.js');
   const {featured,storyPath,artPath}=await import('./story-data.js');
   const {units}=await import('./lessons.js');
   const {scripts}=await import('./voices.js');
   const ac=new AudioContext();
   const audio=async file=>{
    const data=await ac.decodeAudioData(await (await fetch('audio/'+file)).arrayBuffer());
    if(data.duration<.14)throw Error(file);
   };
   for(const s of stories){
    for(let i=0;i<s.pages.length;i++){
     const img=new Image();img.src=artPath(s.code,i+1);await img.decode();
     for(const j of s.pages[i].keys())for(const lang of ['en','zh'])await audio(storyPath(s.code,i+1,j,lang));
    }
    for(const w of featured[s.code]){
     if(units(w).join('')!==w||!s.pages.flat().some(l=>l.en.toLowerCase().split(/[^a-z]+/).includes(w)))throw Error(w);
     await audio('stories/words/'+w+'.mp3');
    }
   }
   for(const key of Object.keys(scripts))for(const v of ['light','kind'])await audio('voices/'+v+'/'+key+'.mp3');
   for(let i=0;i<8;i++)for(const v of ['british','american'])await audio('voices/'+v+'/'+i+'.mp3');
   const {defaults}=await import('./lessons.js');
   for(const {words} of defaults)for(const w of words)await audio('voices/american/'+w+'.mp3');
   await ac.close();
   return true;
  }""")
 print('PASS 40 illustrations, 94 sentence readings, 20 words, 54 prompts, 20 starter words and 16 camp lines')
 for index,book in enumerate(meta+meta[:1]):
  code=book['code']
  tap('[data-do=feature][data-v="'+code+'"]')
  assert p.locator('.spotText h2').inner_text()==book['name']
  tap('[data-do=fun]');show('.sceneOptions');width()
  n=p.locator('.storyMeter i').count()
  for j in range(n):
   tap('[data-fun=zh]')
   zh=p.locator('.storyGame [role=status]').inner_text()
   answers=[i+1 for i,page in enumerate(book['pages']) if any(line['zh']==zh for line in page)]
   assert len(answers)==1,zh
   right='[data-option="'+str(answers[0])+'"]'
   if j==0:
    tap('[data-option]:not('+right+')')
    show('[data-option]:disabled')
   tap(right);show('.match')
   tap('[data-fun=next]')
  show('.challengeWin')
  assert len(state()['starIds'])==min(5,index+1)
  tap('[data-fun=close]')
  tap('[data-do=story]');show('[data-act=meaning]')
  assert len(state()['books'])==min(5,index+1)
  width()
  if index==0:
   sound('[data-act=meaning]');assert p.locator('#meaning').inner_text()==book['pages'][0][0]['zh']
   p.evaluate("""()=>{window.durations=[];const start=AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start=function(...a){durations.push(this.buffer.duration);return start.apply(this,a)}}""")
   sound('[data-act=model]')
   assert p.evaluate('durations.length===2 && durations[0]===durations[1]'),p.evaluate('durations')
   tap('[data-act=pair]');show('[data-act=stop]')
   for _ in range(100):
    if p.evaluate('durations.length>=4'):break
    p.wait_for_timeout(100)
   assert p.evaluate('durations.length>=4')
   tap('[data-act=stop]')
   tap('[data-act=keys]');show('.keyParts')
   p.reload();show('[data-act=meaning]')
  print('PASS challenge, star and reading',code)
  if index!=5: tap('[data-act=library]');show('.storyRow')
 if wk:
  p.evaluate("""()=>{const fake=async()=>{
   const ac=new AudioContext();await ac.resume();const dst=ac.createMediaStreamDestination();
   const node=ac.createBufferSource();
   node.buffer=await ac.decodeAudioData(await (await fetch('audio/words/day.mp3')).arrayBuffer());
   node.loop=true;node.connect(dst);node.start();window.mock={ac,dst,node};return dst.stream};
   Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:fake},configurable:true})}""")
 tap('[data-act=record]');show('[data-act=stopMic]');p.wait_for_timeout(1100);tap('[data-act=stopMic]');tap('[data-act=keep]')
 show('.bookScore:has-text("1 / 8")')
 p.reload();show('[data-act=meaning]')
 tap('[data-act=allMine]');show('[data-act=stop]');show('[data-act=model]')
 tap('[data-act=shelf]');show('.shelfGrid')
 with p.expect_download() as result:tap('[data-act=export][data-key="yige-story-0008"]')
 file=Path(td)/'book.zip';result.value.save_as(file)
 with zipfile.ZipFile(file) as z:
  assert 'Darshan Soni' in z.read('Storybooks-Credits.txt').decode()
  data=json.loads(z.read('lili.json'))
  assert data['books'][0]['pages'][0]['lines'][0]['take']
 assert not errors,errors
 print('PASS recording, replay, export with credits and local requests only')
 b.close()
