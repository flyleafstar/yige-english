"""Exercise the child and parent flows on a throw-away browser, with only test PINs."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import sys,tempfile,zipfile
wk='wk' in sys.argv
root=Path(__file__).resolve().parent
web=root.parent/'web'
home='http://127.0.0.1:18733/'
temp=tempfile.TemporaryDirectory()
out=Path(temp.name)
with sync_playwright() as pw:
 b=pw.webkit.launch() if wk else pw.chromium.launch(channel='chrome',args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
 c=b.new_context(viewport={'width':390 if wk else 1024,'height':844 if wk else 768},has_touch=True,is_mobile=True,device_scale_factor=1)
 p=c.new_page();p.set_default_timeout(6500)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('response',lambda r:errors.append(r.url) if r.status>=400 else None)
 def fam(a):return p.locator('[data-family="'+a+'"]').last
 def act(a):return p.locator('[data-act="'+a+'"]').first
 def do(a):return p.locator('[data-do="'+a+'"]').first
 def tap(a):fam(a).tap()
 def snap(name):
  p.wait_for_timeout(200);assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1');p.screenshot(path=str(out/('family'+name+('wk' if wk else '')+'.png')))
 def auth(code='618376',initial=False):
  p.locator('#parentCode').fill(code)
  if initial:p.locator('#parentAgain').fill(code)
  p.locator('.familyForm [type=submit]').tap()
 def score():return int(p.locator('.coin b').first.inner_text())
 def keys():
  act('keys').tap()
  for i in range(5):
   p.get_by_text('第 '+str(i+1)+' / 5 个词',exact=True).wait_for()
   parts=p.locator('.keyParts button').all_inner_texts()
   print('word',parts)
   if i==0:
    p.wait_for_timeout(800)
    snap('keys')
    assert ''.join(parts)=='train' and 'ai' in parts
   for x in parts:
    p.locator('.keyTiles').get_by_role('button',name=x,exact=True,disabled=False).first.tap()
   p.locator('[data-keyword=next]').tap()
  p.locator('dialog.keyLesson').wait_for(state='detached')
 try:
  p.goto(home+'reader.html?test&sample',wait_until='networkidle');p.wait_for_selector('.keystrip')
  assert score()==0
  print(p.locator('.keystrip').inner_text())
  snap('read');keys()
  assert score()==1
  p.reload(wait_until='networkidle');assert score()==1
  tap('rewards');tap('settings');auth(initial=True)
  tap('new');p.locator('#giftName').fill('周末野餐');p.locator('#giftFile').set_input_files(str(web/'art/sticker3.webp'))
  p.get_by_text('图片已选好',exact=False).wait_for()
  p.get_by_role('button',name='保存奖品',exact=True).tap()
  p.get_by_text('奖品已保存。').wait_for()
  tap('rewards')
  assert '还差 9' in p.locator('.gift').inner_text() and fam('redeem-0').is_disabled()
  snap('goal')
  tap('zoom-0')
  p.wait_for_selector('.rewardZoom')
  assert p.locator('.rewardZoom').evaluate('img => img.naturalWidth>0')
  tap('rewards')
  tap('settings');auth();tap('edit-0');p.locator('#giftCost').fill('1')
  p.get_by_role('button',name='保存奖品',exact=True).tap()
  p.get_by_text('奖品已保存。').wait_for()
  tap('rewards');tap('redeem-0');auth('999998')
  p.get_by_text('密码不对',exact=False).wait_for();assert score()==1
  auth();p.get_by_text('兑换成功',exact=False).wait_for();assert score()==0
  snap('used')
  tap('focus');auth()
  p.get_by_text('已开启专注',exact=False).wait_for()
  tap('close')
  p.reload(wait_until='networkidle');p.get_by_text('请家长解锁',exact=True).wait_for()
  p.keyboard.press('Escape');assert p.locator('.rewards').is_visible()
  auth();p.locator('.rewards').wait_for(state='hidden')
  # Simulate the browser visibility event and verify the focus gate on return.
  p.evaluate("""()=>{
   Object.defineProperty(document,'hidden',{configurable:true,value:true});
   document.dispatchEvent(new Event('visibilitychange'));
   delete document.hidden;
   document.dispatchEvent(new Event('visibilitychange'));
  }""")
  p.get_by_text('请家长解锁',exact=True).wait_for()
  auth();p.locator('.rewards').wait_for(state='hidden')
  act('shelf').tap();act('home').tap()
  p.wait_for_selector('.storyCard')
  assert not p.locator('dialog.rewards').is_visible()
  snap('home')
  do('resumeStory').tap();p.wait_for_selector('.reading')
  assert not p.locator('dialog.rewards').is_visible()
  act('tools').tap();p.wait_for_selector('#parentCode');tap('close')
  tap('rewards');tap('focus');auth('999997');p.get_by_text('密码不对',exact=False).wait_for()
  auth();p.get_by_text('已退出专注',exact=False).wait_for();tap('close')
  print('PIN/goal/spend/reload/focused navigation ok')
  if not wk:
   for j in [0,1,2,0]:
    if j==0:p.get_by_label('第 1 页',exact=True).tap()
    act('record').tap();act('stopMic').wait_for();p.wait_for_timeout(890);act('stopMic').tap();act('keep').tap()
    p.wait_for_selector('.bookScore:has-text("已录 '+str(j+1 if j else (3 if score() else 1))+' /")')
    print('take',j,score())
   assert score()==1
  tap('rewards');tap('settings');auth()
  tap('change');auth('782415',True);p.get_by_text('添加奖品').wait_for()
  tap('close');tap('rewards');tap('settings');auth();p.get_by_text('密码不对',exact=False).wait_for()
  auth('782415');tap('edit-0');tap('remove');tap('confirmRemove')
  p.get_by_text('已移除奖品。').wait_for();tap('rewards')
  p.get_by_text('兑换记录',exact=False).first.wait_for()
  assert p.locator('.gift').count()==0
  tap('close')
  act('tools').tap()
  with p.expect_download() as d:act('export').tap()
  with zipfile.ZipFile(d.value.path()) as z:
   assert b'family' not in z.read('lili.json') and b'starIds' not in z.read('lili.json')
  print('PASS',errors);assert not errors
 except Exception:
  print('failure',p.locator('body').inner_text()[-450:],errors)
  snap('error');raise
 finally:b.close()
