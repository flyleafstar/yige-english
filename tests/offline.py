from playwright.sync_api import sync_playwright
import sys
PORT=sys.argv[1] if len(sys.argv)>1 else '18733'
with sync_playwright() as p:
 b=p.chromium.launch(channel='chrome',headless=True)
 c=b.new_context(viewport={'width':1024,'height':768},is_mobile=True,has_touch=True)
 page=c.new_page()
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.on('console',lambda m:print(m.type,m.text[:160]) if m.type in ['error','warning'] else None)
 page.set_default_timeout(16000)
 page.goto('http://127.0.0.1:'+PORT+'/')
 page.wait_for_load_state('networkidle')

 print(page.evaluate("async()=>{await navigator.serviceWorker.ready;return await caches.keys()}"))
 page.wait_for_timeout(1000)
 c.set_offline(True)
 page.reload(wait_until='networkidle')
 print('offline render',page.locator('h1').inner_text())
 page.get_by_text('拍照建课',exact=True).click()
 page.get_by_text('用示例课本试试识别',exact=False).click()
 page.wait_for_selector('.pair')
 assert page.locator('.pair .inside:first-child').all_inner_texts()==['pen','bed','hen','red']
 page.get_by_text('生成三关练习').click()
 page.get_by_role('button',name='开始闯关').click()
 page.wait_for_timeout(3700)
 assert page.locator('.answer').count()==3
 print('offline scan + play OK',errors,page.locator('#notice').inner_text())
 assert not errors and not page.locator('#notice.show').count()
 page.locator('.answer').filter(has_text='pen').click()
 page.locator('[data-do=next]').click()
 page.get_by_text('2 / 4',exact=True).wait_for()
 page.reload(wait_until='networkidle')
 page.locator('[data-do=stage][data-v="2"]').click()
 page.locator('[data-do=record]').click()
 page.wait_for_timeout(1700)
 print('denied microphone',page.locator('.recHelp').inner_text())
 page.locator('[data-do=self]').click()
 page.locator('[data-do=spoken]').click()
 page.get_by_text('2 / 4',exact=True).wait_for()
 print('offline + refused microphone flow passed')
 b.close()
