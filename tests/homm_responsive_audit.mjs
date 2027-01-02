// 多设备响应式视觉巡检：Steam Deck (1280x800) + 移动端竖屏 (390x844) 实机截图审计
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { CHROME } from './_chrome.mjs';

const OUT = process.argv[2] || 'docs/shots_responsive';
fs.mkdirSync(OUT, { recursive: true });
const PORT = 9358;

async function captureProfile(name, w, h, mobile = false) {
  const chrome = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--enable-unsafe-swiftshader',
    `--remote-debugging-port=${PORT}`, `--window-size=${w},${h}`, 'about:blank',
  ], { stdio: 'ignore' });
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  let idSeq = 1;
  const pending = new Map();
  const errors = [];
  let ws;
  const send = (method, params = {}) => new Promise(res => {
    const id = idSeq++;
    pending.set(id, res);
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evl = async expr => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 260));
    return r.result?.result?.value;
  };
  const waitFor = async (expr, ms = 30000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      try { if (await evl(`!!(${expr})`)) return true; } catch (e) {}
      await sleep(250);
    }
    return false;
  };
  const shot = async tag => {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    const fp = path.join(OUT, `${name}_${tag}.png`);
    fs.writeFileSync(fp, Buffer.from(r.result.data, 'base64'));
    console.log('Saved:', fp);
  };

  try {
    let wsUrl = null;
    for (let i = 0; i < 30 && !wsUrl; i++) {
      try {
        const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
        wsUrl = list.find(t => t.type === 'page')?.webSocketDebuggerUrl;
      } catch (e) {}
      if (!wsUrl) await sleep(400);
    }
    ws = new WebSocket(wsUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    ws.onmessage = ev => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
      if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.text);
    };
    await send('Runtime.enable');
    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile });
    await send('Page.navigate', { url: 'http://localhost:8000/' });
    await waitFor(`window.__game && __game.isBootDone()`, 35000);
    await sleep(700);
    await shot('01_title');

    // 难度按钮收纳于 #start-custom-panel，仅在折叠时点击 #btn-start-custom 展开
    await evl(`(() => {
      const p = document.getElementById('start-custom-panel');
      if (p && p.classList.contains('hidden')) document.getElementById('btn-start-custom').click();
    })()`);
    await evl(`document.querySelector('button[data-diff="normal"]')?.click()`);
    await waitFor(`__game.state.mode === 'map'`, 15000);
    await sleep(700);
    await shot('02_map');

    await evl(`(() => {
      const obj = [...__game.world.objects.values()].find(o => o.kind === 'monster' && !o.data.boss);
      if (obj) __game.startBattle(obj);
    })()`);
    await waitFor(`__game.state.mode === 'battle' && __game.getBattle()?.active`, 15000);
    await sleep(700);
    await shot('03_battle');
    console.log(`[${name}] errors=${errors.length}`);
    ws.close();
  } finally {
    chrome.kill();
    await sleep(450);
  }
}

await captureProfile('steamdeck_1280x800', 1280, 800, false);
await captureProfile('mobile_390x844', 390, 844, true);
process.exit(0);
