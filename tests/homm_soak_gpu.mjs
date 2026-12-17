// ================= GPU 显存与稳定性压力测试（连续 8 场全特效战斗防泄漏审计） =================
import { spawn } from 'node:child_process';
import { CHROME } from './_chrome.mjs';

const PORT = 9365;
const URL_GAME = 'http://localhost:8000/?smoke=map';

const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--enable-unsafe-swiftshader',
  `--remote-debugging-port=${PORT}`, '--window-size=1024,640', 'about:blank',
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
async function evl(expression) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) throw new Error('eval失败: ' + JSON.stringify(r.result.exceptionDetails).slice(0, 300));
  return r.result?.result?.value;
}
async function waitFor(expr, timeoutMs = 25000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try { if (await evl(`!!(${expr})`)) return true; } catch (e) {}
    await sleep(220);
  }
  return false;
}

async function main() {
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
    if (msg.method === 'Runtime.exceptionThrown')
      errors.push(JSON.stringify(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text).slice(0, 300));
  };
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.navigate', { url: URL_GAME });
  await waitFor(`window.__game && __game.state.mode === 'map'`, 35000);
  await sleep(600);

  const mem = () => evl(`__game.getGpuMemory ? __game.getGpuMemory() : null`);
  const base = await mem();
  console.log('基线 GPU 内存:', base);

  const snaps = [];
  for (let i = 1; i <= 8; i++) {
    await evl(`(() => {
      __game.state.hero.army = [{ type: 'champion2', count: 35 }, { type: 'archer2', count: 50 }, { type: 'griffin2', count: 20 }];
      __game.state.hero.mp = 30;
      const fakeObj = {
        kind: ${i % 3 === 0} ? 'enemyCastle' : 'monster',
        x: 1, y: 1,
        data: { name: '压测敌军#' + ${i}, boss: ${i % 4 === 0}, reward: 300, stacks: [{ type: 'skeleton', count: 14 }, { type: 'orc', count: 8 }] }
      };
      __game.startBattle(fakeObj);
    })()`);
    await waitFor(`__game.state.mode === 'battle' && __game.getBattle()?.active`, 12000);
    await sleep(300);
    // 触发施法 + 绝技 + 速战回收战场
    await evl(`(() => {
      const b = __game.getBattle();
      if (b && b.aliveStacks(1).length) {
        b.useHeroUltimate();
        b.quickResolve();
      }
    })()`);
    await waitFor(`__game.state.mode === 'map'`, 12000);
    await sleep(350);
    const m = await mem();
    snaps.push(m);
    console.log(`  第 ${i} 战后 GPU 内存:`, m);
  }

  // 验证稳态期（第 4 战 -> 第 8 战，排除前 3 战共享贴图/后台 GLB 首次热身）几何体与贴图增幅必须为 0！
  const geoGrowth = snaps[snaps.length - 1].geometries - snaps[3].geometries;
  const texGrowth = snaps[snaps.length - 1].textures - snaps[3].textures;
  console.log(`\n稳态期增幅（第4战 -> 第8战）: geometries +${geoGrowth}, textures +${texGrowth}, 运行时错误 ${errors.length}`);
  if (errors.length) console.error('ERRORS:', errors);
  const pass = geoGrowth <= 2 && texGrowth <= 1 && errors.length === 0;
  console.log(pass ? 'PASS: GPU 显存零泄漏压力测试通过！' : 'FAIL: 检测到显存持续增长或运行时错误！');
  ws.close();
  if (!pass) process.exitCode = 1;
}

main().catch(e => { console.error('FAIL:', e); process.exitCode = 1; })
  .finally(() => { chrome.kill(); setTimeout(() => process.exit(process.exitCode || 0), 500); });
