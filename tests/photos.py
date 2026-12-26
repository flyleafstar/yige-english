"""Reproduce the in-app photo test with local files supplied in reading order.
Use: python3 tests/photos.py chrome /path/photo1.jpg /path/photo2.jpg ...
No lesson text, test answers, or OCR overrides are injected.
"""
import json, sys, tempfile, time, zipfile
from pathlib import Path
from playwright.sync_api import sync_playwright

def run(engine, photos):
    base='http://127.0.0.1:18733/'
    assert engine in ('chrome','webkit') and 1<=len(photos)<=12
    with sync_playwright() as p, tempfile.TemporaryDirectory() as tmp:
        browser=p.webkit.launch() if engine=='webkit' else p.chromium.launch(channel='chrome')
        page=browser.new_page(viewport={'width':834,'height':1194},is_mobile=True,has_touch=True)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('request',lambda r:errors.append(r.url) if r.method!='GET' or not r.url.startswith((base,'blob:','data:')) else None)
        page.goto(base+'?test',wait_until='networkidle')
        page.locator('button.camera').click()
        with page.expect_file_chooser() as picker:
            page.locator('[data-do=photo]').click()
        started=time.monotonic()
        picker.value.set_files([str(Path(f).resolve(strict=True)) for f in photos])
        page.locator('#scanbar').wait_for()
        page.locator('.editBlock').wait_for(timeout=50000*len(photos))
        selected=page.locator('.pair .inside:first-child').all_inner_texts()
        print(round(time.monotonic()-started,2),page.locator('.scanRow strong').inner_text(),selected)
        print('Needs review',page.locator('.pair.check .inside:first-child').all_inner_texts())
        assert not errors and page.locator('#words').input_value()==''
        if not selected:
            print('No course selected')
            browser.close()
            return
        page.locator('[data-do=generate]').click()
        page.locator('dialog').wait_for(state='hidden')
        page.locator('nav [data-v=archive]').click()
        with page.expect_download() as download:
            page.locator('[data-do=export]').click()
        path=Path(tmp)/'course.zip'
        download.value.save_as(path)
        with zipfile.ZipFile(path) as z:
            assert z.namelist()==['lili.json']
            data=json.loads(z.read('lili.json'))
            assert not data['runs'] and not data['recordings']
            assert sorted(selected)==sorted(w for l in data['lessons'] for w in l['words'])
            for lesson in data['lessons']:
                print(lesson['title'],lesson['words'])
        assert not errors,errors
        browser.close()

if __name__=='__main__':
    run(sys.argv[1],sys.argv[2:])
