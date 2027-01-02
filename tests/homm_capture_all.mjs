// 自动截取游戏全场景高清截图（用于视觉评审与打磨）
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { CHROME } from './_chrome.mjs';

const OUT_DIR = process.argv[2] || 'docs/shots';
const LANG_ARG = process.argv[3] || '';
fs.mkdirSync(OUT_DIR, { recursive: true });
const PORT = 9355;

const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--enable-unsafe-swiftshader',
  `--remote-debugging-port=${PORT}`, '--window-size=1280,720', 'about:blank',
], { stdio: 'ignore' });

const sleep = ms => new Promise(r => setTimeout(r, ms));
let idSeq = 1;
const pending = new Map();
let ws;

const send = (method, params = {}) => new Promise(res => {
  const id = idSeq++;
  pending.set(id, res);
  ws.send(JSON.stringify({ id, method, params }));
});

async function evl(expression) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) {
    console.warn('eval err:', JSON.stringify(r.result.exceptionDetails).slice(0, 300));
  }
  return r.result?.result?.value;
}

async function waitFor(expr, timeoutMs = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try { if (await evl(`!!(${expr})`)) return true; } catch (e) {}
    await sleep(300);
  }
  return false;
}

// 展开标题页折叠面板（custom 与 more 互斥，仅在折叠时点击）
async function ensureStartPanel(panel) {
  const isCustom = panel === 'custom';
  const panelId = isCustom ? 'start-custom-panel' : 'start-more-panel';
  const btnId = isCustom ? 'btn-start-custom' : 'btn-start-more';
  await evl(`(() => {
    const p = document.getElementById('${panelId}');
    if (p && p.classList.contains('hidden')) document.getElementById('${btnId}').click();
  })()`);
}

// 展开战斗栏辅助按钮组（仅在折叠时点击）
async function ensureBattleAux() {
  await evl(`(() => {
    const bb = document.getElementById('battlebar');
    const g = document.getElementById('battle-aux-group');
    if (bb && g && !bb.classList.contains('aux-open')) document.getElementById('btn-battle-aux-toggle').click();
  })()`);
}

async function shot(name) {
  await sleep(600);
  const r = await send('Page.captureScreenshot', { format: 'png' });
  const file = path.join(OUT_DIR, `${name}.png`);
  fs.writeFileSync(file, Buffer.from(r.result.data, 'base64'));
  console.log('Saved:', file);
}

async function main() {
  let wsUrl = null;
  for (let i = 0; i < 30 && !wsUrl; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      wsUrl = list.find(t => t.type === 'page')?.webSocketDebuggerUrl;
    } catch (e) {}
    if (!wsUrl) await sleep(500);
  }
  ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = ev => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  };
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });

  // 1. Title screen
  await send('Page.navigate', { url: `http://localhost:8000/${LANG_ARG ? `?lang=${LANG_ARG}` : ''}` });
  await waitFor(`window.__game && __game.isBootDone()`, 35000);
  await sleep(1000);
  await shot('01_title');

  // 1.5 Story Campaign 3-Chapter Modal
  await ensureStartPanel('more');
  await evl(`document.getElementById('btn-start-campaign')?.click()`);
  await sleep(350);
  await shot('09_campaign');
  await evl(`__game.ui.closeModal()`);

  // 1.6 Codex Unit Duel Simulator & Custom Skirmish Modal
  await ensureStartPanel('more');
  await evl(`document.getElementById('btn-start-codex')?.click()`);
  await sleep(320);
  await shot('12_codex_duel');
  await evl(`__game.ui.closeModal()`);

  await ensureStartPanel('more');
  await evl(`document.getElementById('btn-start-arena')?.click()`);
  await sleep(220);
  await evl(`document.getElementById('btn-open-skirmish')?.click()`);
  await sleep(320);
  await shot('13_skirmish_modal');
  await evl(`__game.ui.closeModal()`);

  // 2. Start normal game -> World Map
  await ensureStartPanel('custom');
  await evl(`document.querySelector('button[data-diff="normal"]')?.click()`);
  await waitFor(`__game.state.mode === 'map'`, 15000);
  await sleep(1000);
  await shot('02_map_day');

  // 3. Castle Building Tree tab (give sample built structures + Griffin Week to showcase evolving Castle Panorama!)
  await evl(`__game.state.buildings = { city_hall: true, citadel: true, mage_guild_2: true, tavern: true, blacksmith: true }; __game.state.weekEvent = { id: 'griffin', name: '狮鹫之周', desc: '狮鹫繁衍生息' };`);
  await evl(`document.getElementById('btn-castle-quick')?.click()`);
  await sleep(400);
  await evl(`document.querySelector('[data-tab="build"]')?.click()`);
  await sleep(400);
  await shot('03_town_build');
  await evl(`__game.ui.closeModal()`);

  // 3.5 Fullscreen Tactical World Map
  await evl(`__game.world.revealRadius(__game.world.hero.x, __game.world.hero.y, 14); document.getElementById('btn-worldmap')?.click()`);
  await sleep(400);
  await shot('08_world_map');
  await evl(`__game.ui.closeModal()`);

  // 4. Hero Sheet modal
  await evl(`document.getElementById('btn-hero-sheet')?.click()`);
  await sleep(400);
  await shot('04_hero_sheet');
  await evl(`__game.ui.closeModal()`);

  // 5. Standard Grass Battle
  await evl(`(() => {
    const obj = [...__game.world.objects.values()].find(o => o.kind === 'monster' && !o.data.boss);
    if (obj) __game.startBattle(obj);
  })()`);
  await waitFor(`__game.state.mode === 'battle' && __game.getBattle()?.active?.side === 0`, 15000);
  await sleep(700);
  await shot('05_battle_grass');

  // 5.5 Open Spellbook with school filter tabs & live exact damage
  await evl(`document.getElementById('btn-spell')?.click()`);
  await sleep(260);
  await shot('10_spellbook');
  await evl(`__game.ui.closeSpellMenu()`);

  // 6. Castle Siege Battle
  await evl(`(() => {
    const b = __game.getBattle(); if (b) b.dispose();
    const obj = [...__game.world.objects.values()].find(o => o.kind === 'enemyCastle');
    if (obj) __game.startBattle(obj);
  })()`);
  await waitFor(`__game.state.mode === 'battle' && __game.getBattle()?.active`, 15000);
  await sleep(900);
  await shot('06_battle_siege');

  // 7. Black Dragon Volcanic Lair Battle (with Grail Archangels + Stone Shield Aura showcase!)
  await evl(`(() => {
    const b = __game.getBattle(); if (b) b.dispose();
    if (!__game.state.hero.army.some(a => a.type === 'angel')) __game.state.hero.army.push({ type: 'angel', count: 2 });
    const obj = [...__game.world.objects.values()].find(o => o.kind === 'monster' && o.data.boss);
    if (obj) __game.startBattle(obj);
  })()`);
  await waitFor(`__game.state.mode === 'battle' && __game.getBattle()?.active`, 15000);
  await evl(`(() => { const b = __game.getBattle(); const a = b?.aliveStacks(0)[0]; if (a) a.blessRounds = 3; })()`);
  await sleep(900);
  await shot('07_battle_dragon');

  // 8. Endless Arena Gauntlet Roguelite 3-Pick Draft Screen
  await evl(`__game.startArenaRun('warlord')`);
  await waitFor(`__game.state.arena?.active && __game.getBattle()?.active`, 15000);
  await ensureBattleAux();
  await evl(`document.getElementById('btn-quick-resolve')?.click()`);
  await waitFor(`document.querySelectorAll('[data-arena-pick]').length === 3`, 12000);
  await sleep(300);
  await shot('11_arena_draft');

  ws.close();
}

main().catch(e => { console.error(e); process.exitCode = 1; })
  .finally(() => { chrome.kill(); setTimeout(() => process.exit(process.exitCode || 0), 400); });
