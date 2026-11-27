// Headless-Chrome driver for screenshots, recordings and performance checks.
// Usage: node tools/cdp.mjs <steps.json>
// steps.json: { url, width, height, dsf, mobile, scheme, cpuThrottle, profileDir, outDir, steps: [...] }
// cfg.network: 'slow-4g' | 'fast-3g' (throttled network). Step keys: eval (async JS body), wait (ms), shot (name), file (path for next file chooser),
//   grantGeo ({lat,lon}), geoWalk ({steps, metresPerSec}), nav (url), recordStart (name), recordStop,
//   scroll ({distance, speed}) — real touch/wheel scroll gesture, measureFrames (true) — returns frame stats.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const cfg = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const outDir = cfg.outDir;
fs.mkdirSync(outDir, { recursive: true });
const port = 9400 + Math.floor(Math.random() * 400);
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
  '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${cfg.profileDir}`, '--no-first-run', '--hide-scrollbars', 'about:blank',
], { stdio: 'ignore' });
const kill = () => { try { chrome.kill('SIGKILL'); } catch {} };
process.on('exit', kill);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const HELPERS = `
window.__q=(t,exact=true)=>[...document.querySelectorAll('div,span,a,button,input,h1,h2,h3,p')].filter(e=>e.offsetParent!==null&&(exact?(e.innerText||'').trim()===t:(e.innerText||'').includes(t))).sort((a,b)=>a.innerText.length-b.innerText.length)[0];
window.__click=(t,exact=true)=>{const e=__q(t,exact);if(!e)throw new Error('not found: '+t);(e.closest('[role=button],[role=radio],[role=link],a,button')||e).click();return true};
window.__type=(label,v)=>{const i=document.querySelector('input[aria-label="'+label+'"]');if(!i)throw new Error('no input '+label);Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,v);i.dispatchEvent(new Event('input',{bubbles:true}));return true};
window.__scroll=(y)=>{const s=[...document.querySelectorAll('div')].filter(d=>{const st=getComputedStyle(d);return(st.overflowY==='auto'||st.overflowY==='scroll')&&d.scrollHeight>d.clientHeight+5&&d.offsetParent!==null});const t=s[s.length-1];if(t)t.scrollTop=y==='end'?t.scrollHeight:y;return s.length};
`;

try {
  let tabs;
  for (let i = 0; i < 60; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (tabs.length) break; } catch {} await sleep(250); }
  const ws = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const pending = {}; const errors = []; let pendingFile = null; let rec = null;
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  ws.onmessage = async (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pending[d.id]) { pending[d.id](d); delete pending[d.id]; }
    if (d.method === 'Runtime.exceptionThrown') errors.push('EXC: ' + (d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text).slice(0, 300));
    if (d.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(d.params.type)) errors.push(`CONSOLE ${d.params.type}: ` + d.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 300));
    if (d.method === 'Network.loadingFailed' && !d.params.canceled) errors.push('NETFAIL: ' + d.params.errorText + ' ' + (d.params.requestId));
    if (d.method === 'Network.responseReceived' && d.params.response.status >= 400) errors.push(`HTTP ${d.params.response.status}: ${d.params.response.url}`);
    if (d.method === 'Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog', { accept: true });
    if (d.method === 'Page.fileChooserOpened' && pendingFile) { await send('DOM.setFileInputFiles', { files: [pendingFile], backendNodeId: d.params.backendNodeId }); pendingFile = null; }
    if (d.method === 'Page.screencastFrame' && rec) {
      const n = String(rec.frames.length).padStart(5, '0');
      const f = path.join(rec.dir, `f${n}.jpg`);
      fs.writeFileSync(f, Buffer.from(d.params.data, 'base64'));
      rec.frames.push({ f, t: d.params.metadata.timestamp });
      send('Page.screencastFrameAck', { sessionId: d.params.sessionId });
    }
  };
  await send('Runtime.enable'); await send('Page.enable'); await send('DOM.enable'); await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: cfg.width, height: cfg.height, deviceScaleFactor: cfg.dsf ?? 2, mobile: !!cfg.mobile });
  if (cfg.mobile) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: cfg.scheme ?? 'dark' }, { name: 'prefers-reduced-motion', value: cfg.reducedMotion ? 'reduce' : 'no-preference' }] });
  if (cfg.cpuThrottle) await send('Emulation.setCPUThrottlingRate', { rate: cfg.cpuThrottle });
  // Network presets (Chrome DevTools / Lighthouse values): bytes/s = kbps * 1024 / 8
  const NET = { 'slow-4g': { latency: 150, down: 1638.4, up: 750, type: 'cellular4g' }, 'fast-3g': { latency: 562.5, down: 1474.56, up: 675, type: 'cellular3g' } };
  if (cfg.network) {
    const n = NET[cfg.network];
    await send('Network.emulateNetworkConditions', { offline: false, latency: n.latency, downloadThroughput: (n.down * 1024) / 8, uploadThroughput: (n.up * 1024) / 8, connectionType: n.type });
  }
  await send('Page.setInterceptFileChooserDialog', { enabled: true });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: HELPERS });
  const t0 = Date.now();
  await send('Page.navigate', { url: cfg.url });
  await sleep(cfg.loadWait ?? 4000);
  const ev = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: `(async()=>{${expr}})()`, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.result.exceptionDetails) return 'EVAL-ERR ' + (r.result.exceptionDetails.exception?.description || '').slice(0, 300);
    return r.result.result.value;
  };
  for (const st of cfg.steps) {
    if (st.file) pendingFile = st.file;
    if (st.grantGeo) { await send('Browser.grantPermissions', { permissions: ['geolocation'], origin: new URL(cfg.url).origin }); await send('Emulation.setGeolocationOverride', { latitude: st.grantGeo.lat, longitude: st.grantGeo.lon, accuracy: 5 }); }
    if (st.nav) { await send('Page.navigate', { url: st.nav }); await sleep(st.navWait ?? 3000); }
    if (st.recordStart) {
      const dir = path.join(outDir, `.frames-${st.recordStart}`); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
      rec = { name: st.recordStart, dir, frames: [] };
      await send('Page.startScreencast', { format: 'jpeg', quality: 85, everyNthFrame: 1 });
    }
    if (st.eval) { const v = await ev(st.eval); if (v !== undefined) console.log(`[${st.name || 'eval'}]`, typeof v === 'string' ? v.slice(0, st.max || 800) : JSON.stringify(v).slice(0, st.max || 2000)); }
    if (st.geoWalk) {
      const g = st.geoWalk;
      for (let i = 0; i < g.steps; i++) { await send('Emulation.setGeolocationOverride', { latitude: g.lat + (i * g.metresPerSec) / 111195, longitude: g.lon, accuracy: 5 }); await sleep(1000); }
    }
    if (st.scroll) {
      await send('Input.synthesizeScrollGesture', { x: Math.round(cfg.width / 2), y: Math.round(cfg.height * 0.6), yDistance: -st.scroll.distance, speed: st.scroll.speed ?? 800, gestureSourceType: cfg.mobile ? 'touch' : 'mouse', repeatCount: st.scroll.repeat ?? 0 });
    }
    if (st.wait) await sleep(st.wait);
    if (st.shot) { const fmt = st.format || 'png'; const r = await send('Page.captureScreenshot', { format: fmt, ...(fmt === 'png' ? {} : { quality: st.quality ?? 80 }) }); fs.writeFileSync(path.join(outDir, `${st.shot}.${fmt}`), Buffer.from(r.result.data, 'base64')); }
    if (st.recordStop && rec) {
      await send('Page.stopScreencast'); await sleep(300);
      const r = rec; rec = null;
      // ffmpeg concat with real frame durations -> constant 30 fps H.264
      const lines = [];
      r.frames.forEach((fr, i) => { const next = r.frames[i + 1]; lines.push(`file '${fr.f}'`); lines.push(`duration ${Math.max(0.016, Math.min(1, (next ? next.t : fr.t + 0.5) - fr.t)).toFixed(3)}`); });
      lines.push(`file '${r.frames[r.frames.length - 1].f}'`);
      const list = path.join(r.dir, 'list.txt'); fs.writeFileSync(list, lines.join('\n'));
      const out = path.join(outDir, `${r.name}.mp4`);
      const scale = st.recordStop.width ? `scale=${st.recordStop.width}:-2:flags=lanczos,` : '';
      await new Promise((res, rej) => {
        const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-vf', `${scale}fps=30,format=yuv420p`, '-c:v', 'libx264', '-preset', 'slow', '-crf', String(st.recordStop.crf ?? 26), '-movflags', '+faststart', '-an', out], { stdio: 'inherit' });
        ff.on('exit', (c) => (c === 0 ? res() : rej(new Error('ffmpeg ' + c))));
      });
      fs.rmSync(r.dir, { recursive: true, force: true });
      console.log(`[record] ${out} (${r.frames.length} frames, ${(fs.statSync(out).size / 1024).toFixed(0)} KB)`);
    }
  }
  console.log(`DONE in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  console.log('ERRORS:', errors.length ? '\n' + [...new Set(errors)].join('\n') : 'none');
  ws.close();
} finally {
  kill();
  setTimeout(() => process.exit(0), 300);
}
