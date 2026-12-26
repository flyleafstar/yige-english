from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.webkit.launch(headless=True)
 page=b.new_page(viewport={'width':1024,'height':768},has_touch=True,is_mobile=True)
 page.on('pageerror',lambda e:print("error",e))
 page.on('console',lambda m:print(m.type,m.text[:150]) if m.type in ['error','warning'] else None)
 page.set_default_timeout(9000)
 page.goto('http://127.0.0.1:18733/?test',wait_until='networkidle')
 page.evaluate("""() => {
  const fake=async()=>{
   const ctx=new AudioContext();await ctx.resume();
   const dst=ctx.createMediaStreamDestination();
   const node=ctx.createBufferSource();const res=await fetch('audio/words/cat.mp3');
   node.buffer=await ctx.decodeAudioData(await res.arrayBuffer());node.loop=true;
   node.connect(dst);node.start();window.mockTrack={ctx,node,dst};return dst.stream
  };
  Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:fake},configurable:true});
  window.mockGet=fake
 }""")
 assert page.evaluate('navigator.mediaDevices.getUserMedia===window.mockGet && !!window.mockGet')
 def click(n):
  page.locator('[data-do="'+n+'"]').first.tap()
 page.locator('.stage2').tap()
 click('record')
 page.wait_for_timeout(1700)
 print(page.locator('.recordPanel').inner_text(),page.locator('.recHelp').inner_text())
 click('stopMic')
 click('mine')
 page.wait_for_timeout(500)
 print('replayed',page.locator('.sounding').count(),page.locator('.recHelp').inner_text())
 click('keep')
 page.wait_for_timeout(750)
 page.get_by_text('2 / 4',exact=True).wait_for()
 page.reload(wait_until='networkidle')
 page.locator('nav [data-v=archive]').tap()
 click('replay')
 page.wait_for_timeout(400)
 assert page.locator('.sounding').count()==1
 print(page.locator('.clip').inner_text())
 print('PASS WebKit recorded mock voice / persisted / played')
 b.close()
