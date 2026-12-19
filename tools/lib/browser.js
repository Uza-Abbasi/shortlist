// Opens the dialogs (built by harness.js) in headless Chrome and drives them over the
// DevTools protocol. Used by the screenshot and demo scripts. Needs Google Chrome
// (set CHROME to its path if it isn't in the usual macOS place) and Node 22 or later.
const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { buildHarness } = require('./harness');

const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// root: the repo. pages: extra files to serve next to tailor.html and settings.html.
async function startBrowser(root, pages) {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'shortlist-browser-'));
  buildHarness(root, work);
  pages.forEach((p) => fs.copyFileSync(p, path.join(work, path.basename(p))));
  const server = http.createServer((req, res) => {
    const file = path.join(work, path.basename(new URL(req.url, 'http://x').pathname));
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(data);
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port + '/';

  const profile = path.join(work, 'profile');
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile,
    '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--force-color-profile=srgb', 'about:blank'], { stdio: 'ignore' });
  let port;
  for (let i = 0; i < 100 && !port; i++) {
    try { port = fs.readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch (e) { await sleep(100); }
  }
  if (!port) throw new Error('Chrome did not start. Set CHROME to its path.');
  let page;
  for (let i = 0; i < 50 && !page; i++) {
    try { page = (await (await fetch('http://127.0.0.1:' + port + '/json')).json()).find((t) => t.type === 'page'); } catch (e) { /* starting */ }
    if (!page) await sleep(100);
  }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });
  let seq = 0; const pending = new Map();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); if (m.error) p.rej(new Error(JSON.stringify(m.error))); else p.res(m.result); }
  };
  const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); });

  // Runs code in the top page, with f (the dialog iframe, id "f"), F (its window), D (its document) and $ (its getElementById).
  const js = async (code) => {
    const r = await send('Runtime.evaluate', { awaitPromise: true, returnByValue: true,
      expression: '(async () => { const f = document.getElementById("f"); const F = f && f.contentWindow; const D = F && F.document; const $ = (id) => D.getElementById(id); ' + code + ' })()' });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception ? r.exceptionDetails.exception.description : r.exceptionDetails.text);
    return r.result.value;
  };
  const until = async (cond, what) => {
    for (let i = 0; i < 100; i++) { try { if (await js('return !!(' + cond + ');')) return; } catch (e) { /* still loading */ } await sleep(100); }
    throw new Error('Timed out waiting for ' + what);
  };
  const close = async () => {
    ws.close(); chrome.kill(); server.close();
    await sleep(300);
    fs.rmSync(work, { recursive: true, force: true });
  };
  return { base, send, js, until, sleep, close };
}

module.exports = { startBrowser, sleep };
