// 旗舰切片专项真实浏览器 CDP 端到端测试：《首日双收》（①+②）& 极简 UI
// 严禁使用 ?smoke=map！本测试通过干净浏览器上下文访问 / 并覆盖 Astra §5.5 全部路径与响应式/强调度审计。
// 用法: CHROME_PATH=/opt/meta-chromium/chrome node tests/homm_firstday.mjs [shotDir]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CHROME } from './_chrome.mjs';

const BASE_URL = process.env.BASE_URL || 'http://localhost:8000/';
const SHOT_DIR = process.argv[2] || process.env.SHOT_DIR || path.join(os.tmpdir(), 'h3-firstday-shots');
const PORT = Number(process.env.CDP_PORT || 9381);

fs.mkdirSync(SHOT_DIR, { recursive: true });

const sleep = ms => new Promise(r => setTimeout(r, ms));
let passed = 0, failed = 0;
const failures = [];
const screenshots = [];

function check(label, cond, detail = '') {
  if (cond) {
    passed++;
    console.log(`  PASS  ${label}${detail ? ` — ${detail}` : ''}`);
  } else {
    failed++;
    const msg = `${label}${detail ? ` — ${detail}` : ''}`;
    failures.push(msg);
    console.log(`  FAIL  ${msg}`);
  }
}

async function waitForWs(port, chromeExit) {
  for (let i = 0; i < 40; i++) {
    if (chromeExit.done) {
      throw new Error(`Chrome exited early (code=${chromeExit.code}, sig=${chromeExit.sig}): ${chromeExit.stderr.trim()}`);
    }
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      const list = await res.json();
      const page = list.find(t => t.type === 'page');
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(300);
  }
  throw new Error(`Timed out waiting for Chrome CDP port ${port}`);
}

class CDPClient {
  constructor(ws) {
    this.ws = ws;
    this.seq = 1;
    this.pending = new Map();
    this.errors = [];
    ws.onmessage = ev => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        this.pending.get(msg.id)(msg);
        this.pending.delete(msg.id);
      }
      if (msg.method === 'Runtime.exceptionThrown') {
        this.errors.push('EXC: ' + (msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text || ''));
      }
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        this.errors.push('ERR: ' + msg.params.args.map(a => a.value ?? a.description ?? '').join(' '));
      }
    };
  }
  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = this.seq++;
      this.pending.set(id, resolve);
      this.ws.send(JSON.stringify({ id, method, params }), err => {
        if (err) { this.pending.delete(id); reject(err); }
      });
    });
  }
  async evl(expression) {
    const r = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) {
      throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text || 'eval error');
    }
    return r.result?.result?.value;
  }
  async waitFor(expr, timeoutMs = 30000) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeoutMs) {
      try {
        if (await this.evl(`!!(${expr})`)) return true;
      } catch {}
      await sleep(250);
    }
    return false;
  }
  async shot(filename, desc) {
    const r = await this.send('Page.captureScreenshot', { format: 'png' });
    const fp = path.join(SHOT_DIR, filename);
    fs.writeFileSync(fp, Buffer.from(r.result.data, 'base64'));
    screenshots.push({ fp, desc });
    console.log(`  Screenshot: ${fp} | ${desc}`);
    return fp;
  }
  async resetClean(url = BASE_URL) {
    await this.send('Page.navigate', { url });
    await this.waitFor(`window.__game && typeof __game.isBootDone === 'function'`, 30000);
    await this.evl(`localStorage.clear(); sessionStorage.clear(); true;`);
    await this.send('Page.navigate', { url });
    const ok = await this.waitFor(`window.__game && __game.isBootDone()`, 35000);
    if (!ok) throw new Error('Game did not finish booting on clean reload');
    await sleep(500);
  }
  close() {
    try { this.ws.close(); } catch {}
  }
}

async function launchChrome(port, w = 1280, h = 800) {
  const udd = fs.mkdtempSync(path.join(os.tmpdir(), 'h3-firstday-'));
  const chromeExit = { done: false, code: null, sig: null, stderr: '' };
  const chrome = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--enable-unsafe-swiftshader',
    '--disable-dev-shm-usage', `--user-data-dir=${udd}`,
    `--remote-debugging-port=${port}`, `--window-size=${w},${h}`, 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  chrome.stderr.on('data', d => { chromeExit.stderr += d.toString(); });
  chrome.on('exit', (code, sig) => { chromeExit.done = true; chromeExit.code = code; chromeExit.sig = sig; });
  try {
    const wsUrl = await waitForWs(port, chromeExit);
    const ws = new WebSocket(wsUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    const cdp = new CDPClient(ws);
    await cdp.send('Runtime.enable');
    await cdp.send('Page.enable');
    return { chrome, cdp, udd };
  } catch (err) {
    chrome.kill();
    try { fs.rmSync(udd, { recursive: true, force: true }); } catch {}
    throw err;
  }
}

async function auditLayout(cdp, tag) {
  const info = await cdp.evl(`(() => {
    const vis = el => {
      if (!el) return false;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 1 && r.height > 1;
    };
    const primaries = [...document.querySelectorAll('.btn-primary')].filter(vis).map(el => el.id || el.className);
    const overflowX = document.documentElement.scrollWidth > window.innerWidth + 2;
    const pa = document.getElementById('btn-primary-action');
    const paRect = vis(pa) ? pa.getBoundingClientRect() : null;
    const mm = document.getElementById('minimap');
    const mmRect = vis(mm) ? mm.getBoundingClientRect() : null;
    const overlapMm = !!(paRect && mmRect && !(paRect.right <= mmRect.left || paRect.left >= mmRect.right || paRect.bottom <= mmRect.top || paRect.top >= mmRect.bottom));
    const paInViewport = !paRect || (paRect.left >= -1 && paRect.right <= window.innerWidth + 1 && paRect.bottom <= window.innerHeight + 1 && paRect.top >= -1);
    const hintVis = vis(document.getElementById('hint'));
    const bh = document.getElementById('battle-hint');
    const bhRect = vis(bh) ? bh.getBoundingClientRect() : null;
    return {
      innerW: window.innerWidth, scrollW: document.documentElement.scrollWidth, overflowX,
      primaries, paVisible: !!paRect, paInViewport, overlapMm, hintVis,
      bhVisible: !!bhRect, bhHeight: bhRect ? bhRect.height : 0,
    };
  })()`);
  check(`[${tag}] zero horizontal overflow`, !info.overflowX, `${info.scrollW}/${info.innerW}`);
  check(`[${tag}] <= 1 visible .btn-primary`, info.primaries.length <= 1, JSON.stringify(info.primaries));
  check(`[${tag}] #hint hidden`, !info.hintVis);
  if (info.paVisible) {
    check(`[${tag}] #btn-primary-action in viewport & no minimap overlap`, info.paInViewport && !info.overlapMm);
  }
  return info;
}

async function run() {
  const { chrome, cdp, udd } = await launchChrome(PORT, 1280, 800);
  try {
    // Path 1: Clean context -> title screen <= 4 visible controls, 1 .btn-primary, subtitle shows Emerald Isle / Normal / Paladin
    console.log('\n=== Path 1: Title screen minimal UI ===');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await cdp.resetClean(BASE_URL);
    const titleAudit = await cdp.evl(`(() => {
      const vis = el => {
        if (!el) return false;
        const cs = getComputedStyle(el);
        return cs.display !== 'none' && cs.visibility !== 'hidden' && el.getBoundingClientRect().width > 1;
      };
      const card = document.querySelector('.start-card');
      const controls = card ? [...card.querySelectorAll('button, input, select')].filter(vis).map(el => el.id || el.dataset.diff || el.tagName) : [];
      const primaries = [...document.querySelectorAll('#start-screen .btn-primary')].filter(vis).map(el => el.id);
      return {
        controls, primaries,
        subText: document.getElementById('start-rec-sub')?.textContent?.trim() || '',
        customHidden: document.getElementById('start-custom-panel')?.classList.contains('hidden'),
        moreHidden: document.getElementById('start-more-panel')?.classList.contains('hidden'),
        customExpanded: document.getElementById('btn-start-custom')?.getAttribute('aria-expanded'),
        moreExpanded: document.getElementById('btn-start-more')?.getAttribute('aria-expanded'),
        isRecFirst: __game.isRecommendedFirstRun(),
      };
    })()`);
    check('Title visible controls <= 4', titleAudit.controls.length <= 4, JSON.stringify(titleAudit.controls));
    check('Title has exactly 1 .btn-primary (#btn-start-recommended)', titleAudit.primaries.length === 1 && titleAudit.primaries[0] === 'btn-start-recommended', JSON.stringify(titleAudit.primaries));
    check('Title subtitle shows Emerald Isle / Normal / Paladin', /翡翠龙岛|Emerald Isle/.test(titleAudit.subText) && /普通|Normal/.test(titleAudit.subText) && /圣殿骑士|Paladin/.test(titleAudit.subText), titleAudit.subText);
    check('Custom & More panels start collapsed with aria-expanded="false"', titleAudit.customHidden && titleAudit.moreHidden && titleAudit.customExpanded === 'false' && titleAudit.moreExpanded === 'false', JSON.stringify(titleAudit));
    check('isRecommendedFirstRun() === true on clean storage', titleAudit.isRecFirst === true);
    await cdp.shot('01_title_1280x800_zh.png', 'Title screen minimal ZH 1280x800');

    // Path 2: Click #btn-start-recommended -> mode=map, seed=ISLE-673, hero=paladin, diff=normal, day=1
    console.log('\n=== Path 2: Recommended first run ===');
    await cdp.evl(`document.getElementById('btn-start-recommended').click()`);
    const mapReady = await cdp.waitFor(`__game.state.mode === 'map' && __game.world?.built`, 20000);
    check('Recommended start enters map mode', mapReady);
    await sleep(700);
    const startState = await cdp.evl(`({
      mode: __game.state.mode,
      seed: __game.world.mapSeed,
      heroClass: __game.state.hero?.classId,
      scenario: __game.state.scenario,
      day: __game.state.day,
      diff: __game.state.diff || document.querySelector('.diff-btn.active')?.dataset?.diff,
      isRecDay1: __game.isRecommendedDay1(),
      qtHidden: document.getElementById('qt-body')?.classList.contains('hidden'),
      tbRightVis: [...document.querySelectorAll('#topbar .tb-right > button')].filter(b => getComputedStyle(b).display !== 'none').map(b => b.id),
      pa: __game.getPrimaryAction(),
      smokeParam: location.search,
    })`);
    check('No ?smoke=map used', !startState.smokeParam.includes('smoke=map'), startState.smokeParam || '(clean /)');
    check('Seed is ISLE-673', startState.seed === 'ISLE-673', startState.seed);
    check('Scenario classic & hero paladin & diff normal & day 1', startState.scenario === 'classic' && startState.heroClass === 'paladin' && (!startState.diff || startState.diff === 'normal') && startState.day === 1, JSON.stringify(startState));
    check('isRecommendedDay1() === true', startState.isRecDay1 === true);
    check('Quest tracker starts collapsed', startState.qtHidden === true);
    check('Topbar right has 3 permanent visible buttons', startState.tbRightVis.length === 3, JSON.stringify(startState.tbRightVis));
    check('Initial primary action is fight (9,35)', startState.pa?.kind === 'fight' && startState.pa?.target?.x === 9 && startState.pa?.target?.y === 35, JSON.stringify(startState.pa));
    await auditLayout(cdp, 'map-1280x800-zh');
    await cdp.shot('02_map_1280x800_zh.png', 'Map Day 1 primary action ZH');

    // Path 3: Verify ISLE-673 objects & exact route costs
    console.log('\n=== Path 3: ISLE-673 objects & 3 route costs ===');
    const geo = await cdp.evl(`(() => {
      const w = __game.world;
      const g = w.objects.get('9,35');
      const m = w.objects.get('10,35');
      const c = w.objects.get('8,29');
      const adj = g ? w.bestAdjacentTile(g) : null;
      const directMine = m ? w.findPath(w.hero.x, w.hero.y, m.x, m.y) : null;
      const firstGuard = directMine?.steps?.findIndex(st => !!w.guardAt(st.x, st.y)) ?? -1;
      const costToIntercept = firstGuard >= 0 ? directMine.steps.slice(0, firstGuard + 1).reduce((s, st) => s + st.cost, 0) : null;
      const toChest = c ? w.findPath(w.hero.x, w.hero.y, c.x, c.y) : null;
      const chestToMine = (c && m) ? w.findPath(c.x, c.y, m.x, m.y) : null;
      const tempRemove = g ? () => { w.objects.delete('9,35'); w._worldStateRev = (w._worldStateRev || 0) + 1; } : () => {};
      const tempRestore = g ? () => { w.objects.set('9,35', g); w._worldStateRev = (w._worldStateRev || 0) + 1; } : () => {};
      tempRemove();
      const adjToMine = (adj && m) ? w.findPath(adj.x, adj.y, m.x, m.y) : null;
      const mineToChest = (m && c) ? w.findPath(m.x, m.y, c.x, c.y) : null;
      const interceptSt = firstGuard >= 0 ? directMine.steps[firstGuard] : null;
      const interceptToMine = (interceptSt && m) ? w.findPath(interceptSt.x, interceptSt.y, m.x, m.y) : null;
      tempRestore();
      return {
        hero: [w.hero.x, w.hero.y, w.hero.movePoints],
        ghost: g ? { kind: g.kind, stacks: g.data?.stacks, reward: g.data?.reward } : null,
        mine: m ? { kind: m.kind, mine: m.data?.mine, owned: m.data?.owned } : null,
        chest: c ? { kind: c.kind, res: c.data?.res, amount: c.data?.amount } : null,
        r1: {
          adj: adj ? [adj.x, adj.y, adj.path.total] : null,
          adjToMine: adjToMine?.total ?? null,
          mineToChest: mineToChest?.total ?? null,
          total: (adj?.path?.total ?? 99) + (adjToMine?.total ?? 99) + (mineToChest?.total ?? 99),
        },
        r2: {
          rawMine: directMine?.total ?? null,
          interceptAt: interceptSt ? [interceptSt.x, interceptSt.y] : null,
          costToIntercept,
          interceptToMine: interceptToMine?.total ?? null,
          total: (costToIntercept ?? 99) + (interceptToMine?.total ?? 99) + (mineToChest?.total ?? 99),
        },
        r3: {
          toChest: toChest?.total ?? null,
          chestToMine: chestToMine?.total ?? null,
          total: (toChest?.total ?? 99) + (chestToMine?.total ?? 99),
        },
      };
    })()`);
    check('Ghost at (9,35), Gold Mine at (10,35), Chest at (8,29)', geo.ghost?.kind === 'monster' && geo.mine?.mine === 'gold' && geo.chest?.res === 'chest', JSON.stringify(geo));
    check('Route 1 total <= 15.01', geo.r1.total <= 15.01, `total=${geo.r1.total}`);
    check('Route 2 intercepted by guardAt with total 16.5', geo.r2.interceptAt !== null && Math.abs(geo.r2.total - 16.5) < 0.05, JSON.stringify(geo.r2));
    check('Route 3 total ~21.5', Math.abs(geo.r3.total - 21.5) < 0.05, JSON.stringify(geo.r3));

    // Path 4: Real combat via #btn-primary-action -> #battle-hint visible, single-line, updates after action, complete battle
    console.log('\n=== Path 4: Real combat via #btn-primary-action ===');
    await cdp.evl(`document.getElementById('btn-primary-action').click()`);
    const enteredBattle = await cdp.waitFor(`__game.state.mode === 'battle' && __game.getBattle()?.active?.side === 0 && !__game.getBattle()?.busy`, 25000);
    check('Real march triggers Ghost battle (player turn ready)', enteredBattle);
    await sleep(400);
    const bhBefore = await cdp.evl(`(() => {
      const el = document.getElementById('battle-hint');
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return { text: el.textContent.trim(), display: cs.display, height: r.height, whiteSpace: cs.whiteSpace };
    })()`);
    check('#battle-hint visible, single-line, shows first-battle tip', bhBefore.display !== 'none' && bhBefore.height <= 28 && /圣光号令|Light Command/.test(bhBefore.text), JSON.stringify(bhBefore));
    await cdp.shot('03_battle_1280x800_zh.png', 'First battle with tactical hint');
    // Wave 4 battle aux grouping: 4 core tactical buttons visible, #battle-aux-group collapsed by default
    const auxInit = await cdp.evl(`(() => {
      const vis = id => { const el = document.getElementById(id); return !!(el && getComputedStyle(el).display !== 'none'); };
      return {
        cores: ['btn-wait','btn-defend','btn-spell','btn-hero-ult'].every(vis),
        toggleVis: vis('btn-battle-aux-toggle'),
        groupHidden: getComputedStyle(document.getElementById('battle-aux-group')).display === 'none',
        expanded: document.getElementById('btn-battle-aux-toggle')?.getAttribute('aria-expanded'),
      };
    })()`);
    check('4 core tactical buttons visible & aux group starts collapsed', auxInit.cores && auxInit.toggleVis && auxInit.groupHidden && auxInit.expanded === 'false', JSON.stringify(auxInit));
    // Take one real action (Defend) so hint updates, then expand aux group, toggle Auto, collapse & check AI Active pill
    await cdp.evl(`document.getElementById('btn-defend')?.click()`);
    const acted = await cdp.waitFor(`!!__game.getBattle()?.anyActionTaken || __game.state.mode === 'map'`, 10000);
    const bhAfter = await cdp.evl(`document.getElementById('battle-hint')?.textContent?.trim() || ''`);
    check('#battle-hint updates after player action', acted && bhAfter !== bhBefore.text, `acted=${acted} before="${bhBefore.text}" after="${bhAfter}"`);
    await cdp.evl(`document.getElementById('btn-battle-aux-toggle')?.click()`);
    const auxOpenCheck = await cdp.evl(`document.getElementById('battlebar').classList.contains('aux-open') && getComputedStyle(document.getElementById('battle-aux-group')).display !== 'none' && document.documentElement.scrollWidth <= window.innerWidth + 2`);
    check('#btn-battle-aux-toggle expands aux group without overflow', auxOpenCheck);
    await cdp.evl(`const b = __game.getBattle(); if (b && !b.autoBattle && !b.over) document.getElementById('btn-auto')?.click();`);
    await cdp.evl(`document.getElementById('btn-battle-aux-toggle')?.click()`);
    await sleep(150);
    const autoCollapsedState = await cdp.evl(`({
      isAutoActive: document.getElementById('battlebar').classList.contains('is-auto-active'),
      auxText: document.getElementById('btn-battle-aux-toggle')?.textContent?.trim() || '',
    })`);
    check('AI takeover remains unmistakable when aux group collapsed', autoCollapsedState.isAutoActive && /自动接管中|AI Active/.test(autoCollapsedState.auxText), JSON.stringify(autoCollapsedState));
    const battleWon = await cdp.waitFor(`__game.state.mode === 'map' && __game.state.battlesWon >= 1`, 60000);
    check('Ghost battle completes cleanly back to map', battleWon);
    await sleep(500);

    // Path 5: Post-battle victory toast, #btn-primary-action becomes capture, reload restores state + battleHistory
    console.log('\n=== Path 5: Post-battle save & reload (P0-08) ===');
    const postBattle = await cdp.evl(`({
      pa: __game.getPrimaryAction(),
      hasGhost: !!__game.world.objects.get('9,35'),
      histLen: __game.state.battleHistory?.length || 0,
      mp: __game.world.hero.movePoints,
      savedMode: __game.readSave()?.state?.mode,
      savedHistLen: __game.readSave()?.state?.battleHistory?.length || 0,
      savedHasGhost: !!__game.readSave()?.world?.objects?.some(o => o.x === 9 && o.y === 35 && o.kind === 'monster'),
    })`);
    check('Guard defeated & primary action becomes capture', !postBattle.hasGhost && postBattle.pa?.kind === 'capture', JSON.stringify(postBattle.pa));
    check('Post-battle save records mode=map, defeated guard, battleHistory', postBattle.savedHistLen >= 1 && !postBattle.savedHasGhost && postBattle.savedMode === 'map', JSON.stringify(postBattle));
    // Reload page and click Continue
    await cdp.send('Page.reload', { ignoreCache: true });
    await cdp.waitFor(`window.__game && __game.isBootDone()`, 35000);
    await sleep(400);
    const hasSaveTitle = await cdp.evl(`(() => {
      const rec = document.getElementById('btn-start-recommended');
      const sub = document.getElementById('start-rec-sub');
      const cont = document.getElementById('btn-continue-save');
      const lbl = cont.querySelector('.save-resume-lbl')?.textContent?.trim() || cont.textContent.trim();
      return {
        recDisplay: getComputedStyle(rec).display,
        subDisplay: sub ? getComputedStyle(sub).display : 'none',
        contHidden: cont.classList.contains('hidden'),
        lbl,
      };
    })()`);
    check('Title with save shows short Continue as sole primary and hides #start-rec-sub',
      hasSaveTitle.recDisplay === 'none' && hasSaveTitle.subDisplay === 'none' && !hasSaveTitle.contHidden && /^(继续征程|Continue)$/.test(hasSaveTitle.lbl),
      JSON.stringify(hasSaveTitle));
    await cdp.evl(`document.getElementById('btn-continue-save').click()`);
    await cdp.waitFor(`__game.state.mode === 'map' && __game.world?.built`, 20000);
    const afterReload = await cdp.evl(`({
      hasGhost: !!__game.world.objects.get('9,35'),
      histLen: __game.state.battleHistory?.length || 0,
      mp: __game.world.hero.movePoints,
    })`);
    check('Reload restores defeated guard, MP & battleHistory', !afterReload.hasGhost && afterReload.histLen >= 1 && Math.abs(afterReload.mp - postBattle.mp) < 0.05, JSON.stringify(afterReload));

    // Path 6: Capture Gold Mine (10,35) & Chest (8,29) — XP branch (Lv.1 -> Lv.3) and double haul toast (Gold branch verified in unit/manual tests)
    console.log('\n=== Path 6: Gold Mine + Chest (XP & Gold branches) ===');
    await cdp.evl(`document.getElementById('btn-primary-action').click()`);
    await cdp.waitFor(`__game.state.mines?.gold === 1`, 15000);
    check('Gold Mine (10,35) captured', await cdp.evl(`__game.state.mines.gold === 1`));
    await cdp.evl(`document.getElementById('btn-primary-action').click()`);
    const chestModalOpen = await cdp.waitFor(`!!document.getElementById('chest-xp')`, 20000);
    check('Chest (8,29) reached & choice modal opened', chestModalOpen);
    const chestPreview = await cdp.evl(`document.querySelector('.choice-levelup-pill, .choice-level-preview')?.textContent?.trim() || ''`);
    check('Chest XP choice displays Lv.1 -> Lv.3 preview', /Lv\.1\s*→\s*Lv\.3/.test(chestPreview), chestPreview);
    await cdp.evl(`document.getElementById('chest-xp').click()`);
    await sleep(600);
    const afterXpChest = await cdp.evl(`({
      lv: __game.state.hero.level,
      chestLeft: !!__game.world.objects.get('8,29'),
      recDone: JSON.parse(localStorage.getItem('homm3d_guide') || '{}').recommendedDone,
    })`);
    check('XP branch levels hero to Lv.3 & removes chest & sets recommendedDone', afterXpChest.lv >= 3 && !afterXpChest.chestLeft && !!afterXpChest.recDone, JSON.stringify(afterXpChest));

    // Path 8 (from current state after Gold Mine captured): End Day 1 -> Day 2 income = 800 Gold
    console.log('\n=== Path 8: End Day 1 -> Day 2 income ===');
    const goldBefore = await cdp.evl(`__game.state.res.gold`);
    await cdp.evl(`document.getElementById('btn-endturn').click()`);
    await cdp.waitFor(`__game.state.day === 2`, 10000);
    const goldAfter = await cdp.evl(`__game.state.res.gold`);
    check('Day 2 income = 800 Gold (500 base + 300 mine)', goldAfter - goldBefore === 800, `${goldBefore} -> ${goldAfter}`);
    check('Day 1 guidance cleared on Day 2', await cdp.evl(`!__game.isRecommendedDay1()`));
    // Town duplicate display tightening check
    await cdp.evl(`document.getElementById('btn-castle-quick')?.click()`);
    const townReady = await cdp.waitFor(`!document.getElementById('town-screen')?.classList.contains('hidden')`, 10000);
    if (townReady) {
      const townAudit = await cdp.evl(`(() => {
        const hk = document.getElementById('town-hotkey-strip');
        const qp = document.getElementById('town-quick-pills');
        const tg = document.getElementById('btn-town-pills-toggle');
        const init = {
          hkHidden: !hk || getComputedStyle(hk).display === 'none',
          qpHidden: !qp || getComputedStyle(qp).display === 'none',
          tgExpanded: tg?.getAttribute('aria-expanded'),
        };
        tg?.click();
        const afterOpen = {
          openCls: document.getElementById('town-screen')?.classList.contains('town-pills-open'),
          tgExpanded: tg?.getAttribute('aria-expanded'),
        };
        tg?.click();
        const afterClose = {
          openCls: document.getElementById('town-screen')?.classList.contains('town-pills-open'),
          tgExpanded: tg?.getAttribute('aria-expanded'),
        };
        __game.ui.closeModal();
        return { init, afterOpen, afterClose };
      })()`);
      check('Town hides hotkey strip & quick pills by default, toggle opens and collapses them', townAudit.init.hkHidden && townAudit.init.qpHidden && townAudit.init.tgExpanded === 'false' && townAudit.afterOpen.openCls && townAudit.afterOpen.tgExpanded === 'true' && !townAudit.afterClose.openCls && townAudit.afterClose.tgExpanded === 'false', JSON.stringify(townAudit));
    } else {
      check('Town screen opens from #btn-castle-quick', false);
    }

    // Wave 2: ④ First Kingdom Investment on a fresh pristine castle + ⑤ Night Raid predictor / Scout line
    console.log('\n=== Wave 2: Night Raid (⑤) & First Kingdom Investment (④) ===');
    await cdp.resetClean(BASE_URL);
    await cdp.evl(`document.getElementById('btn-start-recommended').click()`);
    await cdp.waitFor(`__game.state.mode === 'map' && __game.world?.built`, 20000);
    const nrInfo = await cdp.evl(`(() => {
      const g = __game.world.objects.get('9,35');
      const gp = __game.getMonsterGrowthPreview?.(g);
      __game.ui.openMapObjectInspect(g, __game.state, 100, 90, { growthPreview: gp });
      const lineEl = document.querySelector('.scout-growth-line');
      const scoutTxt = lineEl?.textContent?.trim() || '';
      const hasStateCls = !!(lineEl && (lineEl.classList.contains('is-urgent') || lineEl.classList.contains('is-upcoming')));
      __game.ui.closeModal();
      return { hasGp: !!gp, deltaTroops: gp?.deltaTroops || 0, scoutTxt, hasStateCls };
    })()`);
    check('getMonsterGrowthPreview & .scout-growth-line (is-urgent/is-upcoming) render for wild garrison', nrInfo.hasGp && nrInfo.deltaTroops > 0 && nrInfo.hasStateCls && /成长|Grows in|Night Raid/.test(nrInfo.scoutTxt), JSON.stringify(nrInfo));
    await cdp.evl(`document.getElementById('btn-castle-quick')?.click()`);
    const pristineTownOk = await cdp.waitFor(`!document.getElementById('town-screen')?.classList.contains('hidden')`, 10000);
    if (pristineTownOk) {
      const invInfo = await cdp.evl(`(() => {
        const bar = document.getElementById('castle-advisor-bar');
        const hasRec = !!bar && bar.classList.contains('is-first-invest') && !!document.querySelector('[data-invest-opt="city_hall"]') && !!document.querySelector('[data-invest-opt="barracks"]');
        const upBrkCountRec = document.querySelectorAll('#btn-up-barracks').length;
        const upBrkInvestRec = document.querySelectorAll('#btn-up-barracks[data-invest-barracks="1"]').length;
        document.querySelector('.tab-btn[data-tab="build"]')?.click();
        const barB = document.getElementById('castle-advisor-bar');
        const buildCta = document.getElementById('btn-advisor-smart-build');
        const upBrkCountBuild = document.querySelectorAll('#btn-up-barracks').length;
        const invBrkBuild = document.querySelectorAll('#btn-advisor-invest-barracks[data-invest-barracks="1"]').length;
        const hasBuild = !!barB && barB.classList.contains('is-first-invest') && !!buildCta && upBrkCountBuild === 0 && invBrkBuild === 1;
        buildCta?.focus();
        buildCta?.click();
        const closedAfterBuild = !document.getElementById('castle-advisor-bar')?.classList.contains('is-first-invest');
        const focusKept = !!document.activeElement && document.activeElement !== document.body && document.activeElement !== document.documentElement;
        __game.ui.closeModal();
        return { hasRec, upBrkCountRec, upBrkInvestRec, upBrkCountBuild, invBrkBuild, hasBuild, closedAfterBuild, focusKept, activeId: document.activeElement?.id || '' };
      })()`);
      check('Pristine castle displays #castle-advisor-bar.is-first-invest on both tabs (#btn-up-barracks=1 on recruit, 0 on build), closes & keeps focus after build', invInfo.hasRec && invInfo.hasBuild && invInfo.upBrkCountRec === 1 && invInfo.upBrkInvestRec === 1 && invInfo.closedAfterBuild && invInfo.focusKept, JSON.stringify(invInfo));
    } else {
      check('Pristine town screen opens for First Kingdom Investment check', false);
    }

    // Path 7: Fresh run direct-to-mine & Wind March deficit + anti-false-positive + single cast
    console.log('\n=== Path 7: Direct-to-mine & Wind March rules ===');
    await cdp.resetClean(BASE_URL);
    await cdp.evl(`document.getElementById('btn-start-recommended').click()`);
    await cdp.waitFor(`__game.state.mode === 'map' && __game.world?.built`, 20000);
    const marchChecks = await cdp.evl(`(() => {
      const g = __game, w = g.world, s = g.state;
      // Save real position/mp
      const origX = w.hero.x, origY = w.hero.y, origMp = w.hero.movePoints, origHeroMp = s.hero.mp, origHaste = s.hero._hasteDay;
      const ghost = w.objects.get('9,35');
      // Guarded path test (ghost alive -> click mine blocked by guardAt, should NOT recommend march)
      w.hero.queuedGoal = { x: 10, y: 35, targetX: 10, targetY: 35 };
      const paGuarded = g.getPrimaryAction();
      // Remove ghost temporarily to isolate unguarded mine deficit tests
      if (ghost) w.objects.delete('9,35');
      w._worldStateRev = (w._worldStateRev || 0) + 1;
      w.hero.movePoints = 5.5; // path cost from (4,34) to (10,35) is 7 or 8 -> deficit <= 5
      s.hero.mp = 10; s.hero._hasteDay = 0;
      const paValid = g.getPrimaryAction();
      s.hero.mp = 0;
      const paNoMp = g.getPrimaryAction();
      s.hero.mp = 10; s.hero._hasteDay = s.day;
      const paUsed = g.getPrimaryAction();
      s.hero._hasteDay = 0; w.hero.movePoints = 0.5;
      const paBigDef = g.getPrimaryAction();
      // Restore
      w.hero.x = origX; w.hero.y = origY; w.hero.movePoints = origMp;
      s.hero.mp = origHeroMp; s.hero._hasteDay = origHaste;
      w.hero.queuedGoal = null;
      if (ghost) w.objects.set('9,35', ghost);
      w._worldStateRev++;
      return { paGuarded, paValid, paNoMp, paUsed, paBigDef };
    })()`);
    check('Guarded path never triggers march', marchChecks.paGuarded?.kind !== 'march', JSON.stringify(marchChecks.paGuarded));
    check('Unguarded deficit <= 5 triggers march', marchChecks.paValid?.kind === 'march', JSON.stringify(marchChecks.paValid));
    const marchLabelOk = await cdp.evl(`(() => {
      __game.ui.updatePrimaryAction(${JSON.stringify(marchChecks.paValid)});
      const paBtn = document.getElementById('btn-primary-action');
      const mainTxt = paBtn?.querySelector('.pa-main')?.textContent?.trim() || '';
      const hasKind = paBtn?.dataset?.actionKind === 'march';
      __game.ui.updatePrimaryAction(__game.getPrimaryAction());
      return { mainTxt, hasKind, noTrailingDot: !/·\\s*$/.test(mainTxt) };
    })()`);
    check('Wind March primary action shows honest Wind March / 疾风行军 label without trailing ·', marchLabelOk.hasKind && marchLabelOk.noTrailingDot && /疾风行军|Wind March/.test(marchLabelOk.mainTxt), JSON.stringify(marchLabelOk));
    check('0 MP prevents march', marchChecks.paNoMp?.kind !== 'march', JSON.stringify(marchChecks.paNoMp));
    check('Already cast today prevents march', marchChecks.paUsed?.kind !== 'march', JSON.stringify(marchChecks.paUsed));
    check('Deficit > 5 prevents march', marchChecks.paBigDef?.kind !== 'march', JSON.stringify(marchChecks.paBigDef));

    // Cast haste_march once via modal & verify second cast disabled
    const hasteRes = await cdp.evl(`(() => {
      const mp0 = __game.state.hero.mp;
      const mv0 = __game.world.hero.movePoints;
      __game.ui.openAdventureSpells(__game.state, () => {}, __game.world.getPlayerCastles(), { highlightSpell: 'haste_march' });
      const recCard = document.querySelector('.adv-spell-card.is-recommended-spell');
      __game.ui.closeModal();
      return { mp0, mv0, hasRecCard: !!recCard };
    })()`);
    await cdp.evl(`document.getElementById('btn-adv-spell')?.click()`);
    const spellBtnReady = await cdp.waitFor(`(() => { const b = document.querySelector('[data-adv="haste_march"]'); return !!(b && !b.disabled); })()`, 5000);
    await cdp.evl(`document.querySelector('[data-adv="haste_march"]')?.click()`);
    const mpSpent = await cdp.waitFor(`__game.state.hero.mp === ${hasteRes.mp0 - 4}`, 5000);
    const hasteAfter = await cdp.evl(`(() => {
      const mp1 = __game.state.hero.mp;
      const mv1 = __game.world.hero.movePoints;
      document.getElementById('btn-adv-spell')?.click();
      const dis2 = !!document.querySelector('[data-adv="haste_march"]')?.disabled;
      __game.ui.closeModal();
      return { dMp: mp1 - ${hasteRes.mp0}, dMove: mv1 - ${hasteRes.mv0}, secondDisabled: dis2 };
    })()`);
    check('Wind March highlighted, -4 MP, +5 movePoints, second cast disabled', hasteRes.hasRecCard && spellBtnReady && mpSpent && hasteAfter.dMp === -4 && Math.abs(hasteAfter.dMove - 5) < 0.05 && hasteAfter.secondDisabled, JSON.stringify({ ...hasteRes, spellBtnReady, mpSpent, ...hasteAfter }));

    // Path 9: Custom panel, More modes, ZH/EN toggle, multi-hero switch
    console.log('\n=== Path 9: Custom panel, More modes, EN toggle ===');
    await cdp.resetClean(BASE_URL);
    await cdp.evl(`document.getElementById('btn-start-custom').click()`);
    const customInfo = await cdp.evl(`({
      open: !document.getElementById('start-custom-panel').classList.contains('hidden'),
      scenarios: document.querySelectorAll('#scenario-picker > *').length,
      heroes: document.querySelectorAll('#class-picker > *').length,
      diffs: document.querySelectorAll('button[data-diff]').length,
      mutators: document.querySelectorAll('#mutator-picker > *').length,
      hasSeed: !!document.getElementById('map-seed'),
    })`);
    check('Custom panel exposes 4 scen / 4 heroes / 3 diffs / 6 mutators / seed', customInfo.open && customInfo.scenarios === 4 && customInfo.heroes === 4 && customInfo.diffs === 3 && customInfo.mutators === 6 && customInfo.hasSeed, JSON.stringify(customInfo));
    await cdp.evl(`document.getElementById('btn-start-more').click()`);
    const moreInfo = await cdp.evl(`({
      open: !document.getElementById('start-more-panel').classList.contains('hidden'),
      customClosed: document.getElementById('start-custom-panel').classList.contains('hidden'),
      campaignNoPrimary: !document.getElementById('btn-start-campaign').classList.contains('btn-primary'),
      codexZh: document.getElementById('btn-start-codex').textContent.trim(),
      hasAll: ['btn-start-campaign','btn-start-arena','btn-start-codex','btn-start-ach','btn-start-help'].every(id => !!document.getElementById(id)),
    })`);
    check('More panel mutually exclusive, exact codex text, campaign non-primary', moreInfo.open && moreInfo.customClosed && moreInfo.campaignNoPrimary && moreInfo.codexZh === '图鉴百科' && moreInfo.hasAll, JSON.stringify(moreInfo));
    await cdp.evl(`document.getElementById('btn-lang-toggle').click()`);
    await sleep(250);
    const enLangAudit = await cdp.evl(`({
      codexEn: document.getElementById('btn-start-codex').textContent.trim(),
      langAria: document.getElementById('btn-lang-toggle').getAttribute('aria-label') || '',
    })`);
    check('EN toggle switches Codex exact text & #btn-lang-toggle aria-label without CJK leak', enLangAudit.codexEn === 'Codex' && !/[\u4e00-\u9fff]/.test(enLangAudit.langAria), JSON.stringify(enLangAudit));
    const escInfo = await cdp.evl(`(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
      const moreClosed = document.getElementById('start-more-panel').classList.contains('hidden');
      const moreAria = document.getElementById('btn-start-more').getAttribute('aria-expanded');
      const focusMore = document.activeElement?.id === 'btn-start-more';
      document.getElementById('btn-start-custom').click();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
      const customClosed = document.getElementById('start-custom-panel').classList.contains('hidden');
      const customAria = document.getElementById('btn-start-custom').getAttribute('aria-expanded');
      const focusCustom = document.activeElement?.id === 'btn-start-custom';
      return { moreClosed, moreAria, focusMore, customClosed, customAria, focusCustom };
    })()`);
    check('Escape closes start more/custom panels, syncs aria-expanded="false" & restores focus', escInfo.moreClosed && escInfo.moreAria === 'false' && escInfo.focusMore && escInfo.customClosed && escInfo.customAria === 'false' && escInfo.focusCustom, JSON.stringify(escInfo));
    await cdp.shot('04_title_1280x800_en.png', 'Title screen EN 1280x800');

    // Path 10: Responsive & emphasis matrix across 1280x800 EN, 110% scale, 390x844, 844x390
    console.log('\n=== Path 10: Responsive & emphasis audit ===');
    await auditLayout(cdp, 'title-1280x800-en');
    await cdp.evl(`document.getElementById('btn-start-recommended').click()`);
    await cdp.waitFor(`__game.state.mode === 'map' && __game.world?.built`, 20000);
    await auditLayout(cdp, 'map-1280x800-en');
    await cdp.evl(`__game.setUiScale?.(1.1)`);
    await sleep(250);
    await auditLayout(cdp, 'map-1280x800-110pct');
    await cdp.evl(`__game.setUiScale?.(1)`);
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await sleep(400);
    await auditLayout(cdp, 'map-390x844');
    await cdp.shot('05_map_390x844.png', 'Mobile portrait map 390x844');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true });
    await sleep(400);
    await auditLayout(cdp, 'map-844x390');
    await cdp.shot('06_map_844x390.png', 'Mobile landscape map 844x390');

    check('Zero console/runtime exceptions', cdp.errors.length === 0, cdp.errors.slice(0, 3).join(' | '));
  } finally {
    cdp.close();
    chrome.kill();
    try { fs.rmSync(udd, { recursive: true, force: true }); } catch {}
  }
}

run().then(() => {
  console.log(`\n=== SUMMARY: ${passed} passed, ${failed} failed ===`);
  if (failures.length) console.log('FAILURES:\n' + failures.map(f => '  - ' + f).join('\n'));
  process.exit(failed > 0 ? 1 : 0);
}).catch(err => {
  console.error('FAIL:', err.message);
  process.exit(1);
});
