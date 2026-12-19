"""Optional browser smoke: pip install playwright; playwright install chromium; set KIN_CHROMIUM or install Playwright Chromium.
Run from the repo root: python scripts/verify-pdf-reading.py . Builds an isolated production bundle and starts its own local preview."""
import argparse, os, sys, tempfile, subprocess, time, socket
from pathlib import Path
from urllib.request import urlopen
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

root=Path(__file__).resolve().parents[1]
def pdf(path, scan=False):
    from reportlab.pdfgen.canvas import Canvas  # Only needed for --regenerate-fixtures.
    c=Canvas(str(path),pagesize=(360,620),pageCompression=1,invariant=1)
    for i,(w,h) in enumerate([(360,620),(360,620),(820,410)],1):
        c.setPageSize((w,h)); c.bookmarkPage("p"+str(i))
        c.addOutlineEntry(["Arrival","Folio two","The foldout"][i-1],"p"+str(i))
        c.rect(15,15,w-30,h-30)
        if not scan:
            c.drawString(33,h-52,["First leaf","The second leaf","A wide spread"][i-1])
            if i==1:
                c.drawString(33,h-100,"Open the foldout")
                c.linkRect("Open the foldout","p3",(30,h-106,125,h-85),thickness=0)
            if i>1: c.drawString(34,65,"A silver spiral follows the line.")
        c.showPage()
    c.save()

parser=argparse.ArgumentParser(description='Real-browser PDF reading regression checks')
parser.add_argument('--base-url', help='Existing local production preview (e.g. http://127.0.0.1:4173)')
parser.add_argument('--regenerate-fixtures',action='store_true',help='Rebuild original test files with reportlab and exit')
args=parser.parse_args()
fixtures=root/'scripts/qa/fixtures'
path=fixtures/'The foldout test.pdf'; image=fixtures/'Only ink.pdf'
if args.regenerate_fixtures:
    fixtures.mkdir(parents=True,exist_ok=True); pdf(path); pdf(image,True); sys.exit(0)
expect.set_options(timeout=25000)
with tempfile.TemporaryDirectory() as d:
    proc=None
    if args.base_url:
        origin=args.base_url.rstrip('/')
        url=urlsplit(origin)
        if url.scheme not in ('http','https') or url.hostname not in ('localhost','127.0.0.1','::1') or url.path:
            raise ValueError('Use the origin of a local test preview; never a live deployment.')
    else:
        with socket.socket() as sock: sock.bind(('127.0.0.1',0)); port=sock.getsockname()[1]
        origin='http://127.0.0.1:'+str(port)
        env=dict(os.environ, VITE_SUPABASE_URL='', VITE_SUPABASE_ANON_KEY='')
        built=Path(d)/'dist'
        vite=str(root/'node_modules/.bin/vite')
        subprocess.run([vite,'build','--outDir',str(built)],cwd=root,env=env,check=True,stdout=subprocess.DEVNULL)
        proc=subprocess.Popen([vite,'preview','--outDir',str(built),'--host','127.0.0.1','--port',str(port),'--strictPort'],env=env,cwd=root,
                              stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    try:
        for _ in range(120):
            try:
                if urlopen(origin,timeout=1).status==200: break
            except OSError: time.sleep(.25)
        else: raise RuntimeError("Local Vite preview failed")
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.getenv('KIN_CHROMIUM') or None,args=['--no-sandbox','--disable-dev-shm-usage'])
            for size in [(1200,820),(390,844)]:
                ctx=browser.new_context(viewport=dict(width=size[0],height=size[1]),reduced_motion='reduce')
                page=ctx.new_page(); page.set_default_timeout(15000)
                errors=[];failures=[];page.on("requestfailed",lambda r: failures.append((r.url,r.failure)));page.on("pageerror",lambda e: errors.append(str(e)))
                page.route("**/*",lambda route: route.continue_() if (route.request.url.startswith(origin+'/') or route.request.url.startswith(('data:','blob:'))) else route.abort())
                def open_file(p):
                    page.goto(origin);page.get_by_role('button',name='Add a book',exact=True).click()
                    page.get_by_label('Choose PDF or EPUB').set_input_files(str(p))
                    page.get_by_role('button',name='Open book',exact=True).click()
                    try: expect(page.locator('.react-pdf__Page canvas')).to_be_visible()
                    except AssertionError:
                        print('Failed to open',page.url,page.locator('body').inner_text()[:600],errors,failures[-8:],flush=True);raise
                def tools():
                    reveal=page.get_by_role('button',name='Show reading controls')
                    if reveal.count(): reveal.click()
                    page.get_by_role('button',name='Tools',exact=True).click()
                def goto_page_number():
                    return page.locator('.react-pdf__Page')
                open_file(path)
                page.locator('.react-pdf__Page__annotations a').first.click()
                expect(goto_page_number()).to_have_attribute('data-page-number','3')
                page.get_by_role('button',name='Back to my place').click()
                expect(goto_page_number()).to_have_attribute('data-page-number','1')
                page.keyboard.press('Control+f')

                field=page.get_by_label('Search this book');expect(field).to_be_focused()
                field.fill('SILVER spiral');field.press('Enter')
                results=page.get_by_role('dialog').get_by_role('button').filter(has_text='A silver spiral')
                expect(results).to_have_count(2)
                results.nth(0).click()
                expect(goto_page_number()).to_have_attribute('data-page-number','2')
                expect(page.locator('mark.kin-pdf-hit').first).to_have_text('silver spiral')
                tools();page.get_by_role('button',name='Contents & pages').click()
                page.get_by_role('button',name='The foldout 3').click()
                expect(goto_page_number()).to_have_attribute('data-page-number','3')
                page.get_by_role('button',name='Expand zoom controls').click();page.get_by_role('button',name='Fit Page',exact=True).click()
                page.wait_for_function("""() => {
                   const c=document.querySelector('.react-pdf__Page canvas'), v=document.querySelector('.kin-pdf-viewport');
                   if(!c||!v)return false;const r=c.getBoundingClientRect(),b=v.getBoundingClientRect();
                   return r.width>100 && r.width/r.height>1.9 && r.left>=b.left-1 && r.right<=b.right+1 && r.top>=b.top-1 && r.bottom<=b.bottom+1;
                }""")
                geometry=page.locator('.react-pdf__Page canvas').bounding_box()
                tools(); page.get_by_role('button',name='Contents & pages').click()
                page.get_by_role('spinbutton',name='Go to page',exact=True).fill('2')
                page.get_by_role('button',name='Go to page',exact=True).click()
                expect(goto_page_number()).to_have_attribute('data-page-number','2')
                page.reload();expect(goto_page_number()).to_have_attribute('data-page-number','2')
                open_file(image);tools();page.get_by_role('button',name='Search book').click()
                field=page.get_by_label('Search this book');field.fill('spiral');field.press('Enter')
                expect(page.get_by_role('alert').filter(has_text='no searchable text')).to_be_visible()
                assert not errors,errors
                print(f'{size}: local import, two hits, exact mark, native outline, fit {geometry}, numeric jump, reload and no-text state PASS',flush=True)
                ctx.close()
            browser.close()
    finally:
        if proc is not None: proc.terminate();proc.wait(timeout=10)
