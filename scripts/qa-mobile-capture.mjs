// Capturas locais em largura de celular via Chrome DevTools, sem dependências extras.
import { spawn } from 'node:child_process';
import { writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const chromePath = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const baseUrl = process.argv[2] || 'http://localhost:3100/';
const mode = ['map', 'map2d'].includes(process.argv[3]) ? process.argv[3] : 'home';
const outputDir = join(process.cwd(), 'output', 'visual-qa');
const port = 9300 + Math.floor(Math.random() * 500);
const profileDir = join(outputDir, `profile-${process.pid}-${Date.now()}`);
const chrome = spawn(chromePath, [
  '--headless=new', '--disable-extensions', '--no-first-run',
  '--disable-gpu', '--disable-dev-shm-usage',
  '--remote-allow-origins=*',
  `--remote-debugging-port=${port}`, '--remote-debugging-address=127.0.0.1',
  `--user-data-dir=${profileDir}`, 'about:blank',
], { windowsHide: true, stdio: 'ignore' });

async function waitForTarget() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = targets.find((target) => target.type === 'page');
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch { /* Chrome ainda está iniciando. */ }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error('Chrome DevTools não abriu.');
}

await mkdir(outputDir, { recursive: true });
const socket = new WebSocket((await waitForTarget()).replace('localhost', '127.0.0.1'));
const waiting = new Map();
const browserEvents = [];
let sequence = 0;
socket.onmessage = ({ data }) => {
  const response = JSON.parse(data);
  if (!response.id) {
    if (response.method === 'Runtime.exceptionThrown' || response.method === 'Log.entryAdded') browserEvents.push(response);
    return;
  }
  if (!waiting.has(response.id)) return;
  const { resolve, reject, timer } = waiting.get(response.id);
  waiting.delete(response.id);
  clearTimeout(timer);
  if (response.error) reject(new Error(response.error.message));
  else resolve(response.result);
};
socket.onclose = () => {
  for (const { reject, timer } of waiting.values()) {
    clearTimeout(timer);
    reject(new Error('Chrome DevTools fechou antes de responder.'));
  }
  waiting.clear();
};
await new Promise((resolve, reject) => {
  socket.onopen = resolve;
  socket.onerror = reject;
});
function send(method, params = {}) {
  const id = ++sequence;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      waiting.delete(id);
      reject(new Error(`Timeout no comando DevTools: ${method}`));
    }, 30000);
    waiting.set(id, { resolve, reject, timer });
    socket.send(JSON.stringify({ id, method, params }));
  });
}

try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  for (const width of mode.startsWith('map') ? [390] : [320, 360, 390, 430, 480]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: true });
    await send('Page.navigate', { url: baseUrl });
    await new Promise((resolve) => setTimeout(resolve, 3300));
    await send('Runtime.evaluate', { expression: `document.querySelector('[aria-labelledby="cookie-banner-title"] button')?.click()` });
    await new Promise((resolve) => setTimeout(resolve, 200));
    if (mode.startsWith('map')) {
      let gateFound = false;
      for (let attempt = 0; attempt < 20; attempt += 1) {
        const gate = await send('Runtime.evaluate', { expression: `!!document.querySelector('.trail-map-gate button')`, returnByValue: true });
        if (gate.result.value) { gateFound = true; break; }
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
      if (!gateFound) throw new Error('Botão do mapa não apareceu na página de teste.');
      await send('Runtime.evaluate', { expression: `document.querySelector('.trail-map-gate button').click(); document.querySelector('.trail-map-shell').scrollIntoView()` });
      for (let attempt = 0; attempt < 38; attempt += 1) {
        const state = await send('Runtime.evaluate', { expression: `({ ready: !!document.querySelector('.trail-map-stage') && !document.querySelector('.trail-map-loading') && !document.querySelector('.trail-map-error'), loading: !!document.querySelector('.trail-map-loading'), error: document.querySelector('.trail-map-error, .trail-map-gate[role="alert"]')?.textContent || '', fallback: document.querySelector('.trail-map-fallback-note')?.textContent || '', lines: document.querySelectorAll('.trail-map-viewport gmp-polyline-3d').length, markers: document.querySelectorAll('.trail-map-viewport gmp-marker-3d-interactive').length, range: document.querySelector('.trail-map-viewport gmp-map-3d')?.range || null })`, returnByValue: true });
        if (state.result.value.ready || state.result.value.error) {
          process.stdout.write(`map: ${JSON.stringify(state.result.value)}\n`);
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
      if (mode === 'map2d') {
        await send('Runtime.evaluate', { expression: `document.querySelector('.trail-map-mode-toggle')?.click()` });
        for (let attempt = 0; attempt < 25; attempt += 1) {
          const state = await send('Runtime.evaluate', { expression: `({ ready: !!document.querySelector('.trail-map-fallback-note') && !document.querySelector('.trail-map-loading') && !document.querySelector('.trail-map-error'), error: document.querySelector('.trail-map-error')?.textContent || '' })`, returnByValue: true });
          if (state.result.value.ready || state.result.value.error) { process.stdout.write(`map2d: ${JSON.stringify(state.result.value)}\n`); break; }
          await new Promise((resolve) => setTimeout(resolve, 1000));
        }
      }
    }
    const metrics = await send('Runtime.evaluate', {
      expression: `(() => { const relief = document.querySelector('.site-home-organic-relief'); const rect = relief?.getBoundingClientRect(); const style = relief ? getComputedStyle(relief) : null; return { width: innerWidth, pageWidth: document.documentElement.scrollWidth, heroHeight: document.querySelector('.site-home-hero')?.getBoundingClientRect().height, titleWidth: document.querySelector('#home-title')?.getBoundingClientRect().width, relief: relief ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height, display: style.display, zIndex: style.zIndex, opacity: style.opacity, complete: relief.complete, naturalWidth: relief.naturalWidth } : null }; })()`,
      returnByValue: true,
    });
    const capture = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
    await writeFile(join(outputDir, `${mode}-${width}.png`), Buffer.from(capture.data, 'base64'));
    process.stdout.write(`${width}: ${JSON.stringify(metrics.result.value)}\n`);
    if (mode === 'home') {
      const triggerRect = await send('Runtime.evaluate', { expression: `(() => { const rect = document.querySelector('.compass-trigger-25d')?.getBoundingClientRect(); return rect ? { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 } : null; })()`, returnByValue: true });
      if (!triggerRect.result.value) throw new Error(`Bússola não encontrada em ${width}px.`);
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: triggerRect.result.value.x, y: triggerRect.result.value.y, button: 'left', clickCount: 1 });
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: triggerRect.result.value.x, y: triggerRect.result.value.y, button: 'left', clickCount: 1 });
      await new Promise((resolve) => setTimeout(resolve, 700));
      const compassMetrics = await send('Runtime.evaluate', {
        expression: `(() => { const overlay = document.querySelector('.compass-overlay'); const panel = document.querySelector('.compass-panel'); const dial = document.querySelector('.compass-dial-25d'); const trigger = document.querySelector('.compass-trigger-25d'); const rect = panel?.getBoundingClientRect(); const triggerRect = trigger?.getBoundingClientRect(); const hit = triggerRect ? document.elementFromPoint(triggerRect.x + triggerRect.width / 2, triggerRect.y + triggerRect.height / 2) : null; return { overlayParent: overlay?.parentElement?.tagName, panel: rect ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height, bottom: rect.bottom } : null, dialVisible: !!dial && getComputedStyle(dial).visibility !== 'hidden', triggerExpanded: trigger?.getAttribute('aria-expanded'), hit: hit?.className || hit?.tagName, bodyOverflow: getComputedStyle(document.body).overflow, viewport: { width: innerWidth, height: innerHeight } }; })()`,
        returnByValue: true,
      });
      const compassCapture = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      await writeFile(join(outputDir, `${mode}-${width}-compass.png`), Buffer.from(compassCapture.data, 'base64'));
      process.stdout.write(`compass-${width}: ${JSON.stringify(compassMetrics.result.value)}\n`);
      if (width === 390) {
        await send('Runtime.evaluate', { expression: `document.querySelector('.compass-dial-25d')?.focus()` });
        for (let step = 0; step < 5; step += 1) {
          await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowRight', code: 'ArrowRight' });
          await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowRight', code: 'ArrowRight' });
        }
        await new Promise((resolve) => setTimeout(resolve, 1200));
        const keyboardResult = await send('Runtime.evaluate', { expression: `({ phase: document.querySelector('.compass-panel')?.className || '', message: document.querySelector('.compass-feedback')?.textContent?.trim() || '', persisted: localStorage.getItem('maisTrilha_secretTrailFound') })`, returnByValue: true });
        process.stdout.write(`compass-keyboard-${width}: ${JSON.stringify(keyboardResult.result.value)}\n`);
      }
      if (browserEvents.length) process.stdout.write(`browser-events-${width}: ${JSON.stringify(browserEvents.splice(0))}\n`);
      await send('Runtime.evaluate', { expression: `document.querySelector('.compass-panel-header button')?.click()` });
    }
  }
  await send('Browser.close');
} finally {
  socket.close();
  chrome.kill();
}
