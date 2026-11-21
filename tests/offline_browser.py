"""Real Chromium test. Requires the optional Python playwright package and a browser."""
import argparse
import base64
import json
import functools
import threading
import tempfile
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright
import re

ROOT = Path(__file__).resolve().parents[1]

class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--chromium', help='Path to an installed Chromium or Chrome Headless Shell')
    parser.add_argument('--chapter', action='store_true', help='Also render and decode an extended MP3 with the server stopped')
    parser.add_argument('--artifacts', type=Path, help='Optional directory for the generated audio and screenshot')
    args = parser.parse_args()
    server = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(QuietHandler, directory=str(ROOT)))
    base = 'http://127.0.0.1:' + str(server.server_port)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    alive = True
    script = 'Good morning from Marietta. The last train leaves the station at noon.'
    try:
        with tempfile.TemporaryDirectory() as profile, sync_playwright() as p:
            browser = p.chromium.launch_persistent_context(profile, executable_path=args.chromium,
                args=['--disable-gpu','--no-zygote','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required'],
                viewport={'width': 1024, 'height': 860}, accept_downloads=True)
            external = []
            errors = []
            browser.on('request', lambda r: external.append(r.url) if r.url.startswith(('http:', 'https:'))
                       and urlsplit(r.url).netloc != urlsplit(base).netloc else None)
            page = browser.pages[0]
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(base)
            expect(page.locator('#offline')).to_have_text('Available offline on this device.',timeout=90000)
            page.evaluate("""async () => { if (!navigator.serviceWorker.controller) await new Promise(r => navigator.serviceWorker.addEventListener('controllerchange',r,{once:true})); }""")
            page.locator('textarea').fill('Remember this local draft.')
            page.close()
            server.shutdown()
            server.server_close()
            alive = False
            browser.set_offline(True)
            page = browser.new_page()
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(base + '/')
            assert page.locator('textarea').input_value() == 'Remember this local draft.'
            page.locator('textarea').fill(script)
            data = {}
            for voice, fmt in [('bella', 'wav'), ('bruno', 'mp3')]:
                page.locator('input[value='+voice+']').check()
                page.locator('#format').select_option(fmt)
                page.get_by_role('button', name='Render audio').click()
                expect(page.locator('[data-status]')).to_have_text('Recording ready.',timeout=120000)
                with page.expect_download() as dl:
                    page.get_by_role('button', name='Download audio').click()
                download = dl.value
                assert download.suggested_filename.endswith('.'+fmt)
                rendered = Path(profile)/(voice+'.'+fmt)
                download.save_as(rendered)
                stats=page.evaluate("""async encoded => {
                  const data=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)), ctx=new AudioContext({sampleRate:24000});
                  try {
                    const bytes=data.byteLength;
                    const b=await ctx.decodeAudioData(data.buffer), pcm=b.getChannelData(0);
                    const rms=Math.sqrt(pcm.reduce((s,x)=>s+x*x,0)/pcm.length);
                    return {duration:b.duration,frames:b.length,channels:b.numberOfChannels,rms,bytes};
                  } finally { await ctx.close(); }
                }""", base64.b64encode(rendered.read_bytes()).decode('ascii'))
                assert stats['duration']>1 and stats['channels']==1 and .001<stats['rms']<1 and stats['bytes']>2000, stats
                if args.artifacts:
                    args.artifacts.mkdir(parents=True, exist_ok=True)
                    (args.artifacts/rendered.name).write_bytes(rendered.read_bytes())
                data[voice]=stats
            assert data['bella']['frames'] != data['bruno']['frames']
            before=page.locator('textarea').input_value()
            with page.expect_download() as dl:
                page.get_by_role('button',name='Save script',exact=True).click()
            script_file=Path(profile)/'saved.narration'
            dl.value.save_as(script_file)
            assert json.loads(script_file.read_text())['text']==before
            page.locator('input[type=file]').set_input_files(script_file)
            expect(page.locator('[data-status]')).to_have_text(re.compile('^Imported'))
            page.get_by_role('button',name='Read aloud').click()
            page.locator('[data-stop]').wait_for(state='visible')
            page.locator('[data-stop]').click()
            expect(page.locator('[data-status]')).to_have_text('Stopped.')
            # A fresh request after cancelling must still run.
            page.locator('textarea').fill('The rain has moved east.')
            page.get_by_role('button',name='Read aloud').click()
            expect(page.locator('[data-status]')).to_have_text('Recording ready.',timeout=120000)
            if args.artifacts:
                page.screenshot(path=str(args.artifacts/'narrator.png'))
            if args.chapter:
                sample = (ROOT/'examples'/'last-train.txt').read_text().strip()
                chapter = '\n\n'.join([sample] * 11)
                check = page.evaluate("""async text => {
                  const { renderAudio } = await import('./app.mjs');
                  let passages = 0;
                  const result = await renderAudio(text, { voice: 'bella', format: 'mp3', onChunk() { passages++; } });
                  const context = new AudioContext({ sampleRate: 24000 });
                  try {
                    const decoded = await context.decodeAudioData(await result.blob.arrayBuffer());
                    return { duration: result.duration, decoded: decoded.duration, passages,
                             channels: decoded.numberOfChannels, bytes: result.blob.size };
                  } finally { await context.close(); }
                }""", chapter)
                assert check['duration'] >= 600 and abs(check['duration'] - check['decoded']) < 0.25, check
                assert check['channels'] == 1 and check['passages'] > 1, check
                print(json.dumps({'chapter': check, 'words': len(chapter.split())}, indent=2))
            assert not external,external
            assert not errors,errors
            print(json.dumps({'standalone':'reopened in a new tab with server stopped and Chromium offline',
                              'audio':data,'externalRequests':external,'stopAndRetry':True},indent=2))
            browser.close()
    finally:
        if alive:
            server.shutdown()
            server.server_close()

if __name__ == '__main__':
    main()
