from playwright.sync_api import sync_playwright
import sys, time, zipfile, json, traceback, os
from pathlib import Path
root=Path(__file__).resolve().parent
import tempfile
tmp=tempfile.TemporaryDirectory()
os.chdir(tmp.name)
Path('shots').mkdir()
engine=sys.argv[1] if len(sys.argv)>1 else 'chrome'
tablet=engine=='webkit'
url='http://127.0.0.1:18733/?test'
with sync_playwright() as p:
 b=p.webkit.launch(headless=True) if tablet else p.chromium.launch(channel='chrome',headless=True,args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
 errors=[]
 def make():
  page=b.new_page(viewport={'width':834 if tablet else 1180,'height':1194 if tablet else 820},has_touch=True,is_mobile=True,device_scale_factor=1)
  page.set_default_timeout(7000)
  page.on('pageerror',lambda e:(errors.append(str(e)),print('ERROR',e)))
  page.on('console',lambda m:print(m.type,m.text[:140]) if m.type in ['error','warning'] else None)
  page.on('request',lambda r:errors.append(r.url) if not r.url.startswith(('http://127.0.0.1:18733/','blob:','data:')) else None)
  page.goto(url,wait_until='networkidle')
  return page
 page=make()
 def act(name,val=None):
  return page.locator('[data-do="'+name+'"]'+('' if val is None else '[data-v="'+val+'"]')).first
 def click(n,v=None):
  act(n,v).click()
 def shot(n,w=0,h=0):
  if w:page.set_viewport_size({'width':w,'height':h})
  page.wait_for_timeout(320)
  page.screenshot(path='shots/'+engine+n+'.png',full_page=True)
  assert page.evaluate('document.body.scrollWidth<=innerWidth+1')
 def text(s):return page.locator(s).inner_text()
 def words():return page.locator('.pair .inside:first-child').all_inner_texts()
 def test():
  global page
  print('home');shot('home')
  click('create');click('sample')
  page.wait_for_selector('.pair',timeout=25000)
  print('scan',words());assert words()==['pen','bed','hen','red']
  click('remove','bed');assert 'bed' not in words()
  page.locator('#words').fill('leg');click('typed');assert 'leg' in words()
  click('close');click('create')
  page.locator('#upload').set_input_files(str(root/'newLesson.jpg'))
  page.wait_for_selector('.pair',timeout=25000)
  print('new scan',words());shot('scan')
  assert set(words())=={'sun','cup','bus','bug'}
  click('generate');page.wait_for_selector('dialog',state='hidden')
  assert '短元音 u' in text('h1')
  page.reload(wait_until='networkidle');assert '短元音 u' in text('h1')
  click('nav','books');shot('books');click('choose','short-a')
  click('start')
  for idx,w in enumerate(['cat','hat','map','bag']):
   if idx==0:
    wrong=page.locator('.answer').filter(has_not_text=w).first;wrong.click();assert '再听一次' in text('.feedback')
    shot('listen')
   page.get_by_text(w,exact=True).first.click()
   click('next')
   if idx==0:
    page.get_by_text('2 / 4', exact=True).wait_for()
    page.reload(wait_until='networkidle')
    assert '继续闯关' in text('.hero')
    click('start')
  assert '过关' in text('.result') and text('.coin b')=='1';shot('checkpoint')
  click('start')
  print('listen pass')
  for n,w in enumerate(['cat','hat','map','bag']):
   if n==0:
    page.locator('.tile').filter(has_not_text='c').first.click()
    assert '换块积木' in text('.feedback')
    click('hint');click('split')
   for j,x in enumerate(w):
    page.locator('.tile:not(.used)').filter(has_text=x).first.click()
    if n==0 and j==1:shot('build')
   click('next')
  click('start')
  print('build pass');shot('speech')
  if not tablet:
   click('record');page.wait_for_selector('.stopBtn');page.wait_for_timeout(1350);click('stopMic')
   page.wait_for_selector('[data-do=keep]');click('mine');shot('mine')
   click('record');page.wait_for_selector('.stopBtn');page.wait_for_timeout(1500);click('stopMic')
   click('keep')
   print('recorded')
  else:
   click('self');click('spoken')
  for n in range(3):
   click('self');click('spoken')
  page.wait_for_selector('.result');shot('win')
  assert '打卡成功' in text('.result') and text('.coin b')=='3'
  click('nav','archive');shot('archive')
  assert '1 天' in text('.collection')
  if tablet:
   assert not errors,errors
   return
  assert page.locator('.clip').count()==1
  page.reload(wait_until='networkidle')
  click('nav','archive');click('replay');page.wait_for_timeout(240)
  assert page.locator('.playClip.sounding').count()==1
  with page.expect_download() as dl:click('download')
  demo=dl.value;print('record file',demo.suggested_filename)
  assert demo.path().stat().st_size>4000
  with page.expect_download() as dl:click('export')
  dl.value.save_as('backup.zip')
  with zipfile.ZipFile('backup.zip') as f:
   print(f.namelist())
   meta=json.loads(f.read('lili.json'));print('saved',meta['runs'],meta['recordings'])
   assert len(meta['recordings'])==1 and meta['runs'][0]['self']==3 and meta['runs'][0]['counts']==[4]*3
   assert f.read(f.namelist()[1])==demo.path().read_bytes()
  click('deleteClip');click('removeClip');page.locator('.clip').wait_for(state='detached')
  page.close();page=make();click('nav','archive')
  for _ in range(2):
   page.locator('#restore').set_input_files('backup.zip');click('merge');page.wait_for_selector('dialog',state='hidden')
  assert page.locator('.clip').count()==1;click('replay')
  shot('mobileArchive',390,844)
  assert page.locator('.playClip.sounding').count()==1
  print('migration pass')
  click('retryWords')
  page.get_by_text('1 / 1',exact=True).wait_for()
  click('leave');click('nav','archive')
  click('nav','home');click('create')
  page.locator('#words').fill('ship fish dish wish');click('generate')
  page.get_by_text('字母组合 sh 大冒险').wait_for()
  click('stage','1')
  assert page.locator('.tile').all_inner_texts().count('sh')==1
  shot('mobileShip')
  click('leave');click('nav','archive')
  assert not errors,errors
 try:
  test()
  print('PASS',engine,errors)
 except Exception as e:
  print('body',text('body')[:600])
  page.screenshot(path='shots/'+engine+'failure.png',full_page=True)
  raise
 finally:
  b.close()
