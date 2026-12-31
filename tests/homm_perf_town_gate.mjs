// ================= 全屏 3D 主城与商业级渲染性能门禁（Overworld + TownScene3D + 3 Battle Biomes） =================
// 用法：
//   node tests/homm_perf_town_gate.mjs              # 严格 Wave-1+ 门禁模式（断言性能预算 + 全屏 3D 主城全交互 + GPU +0/+0）
//   node tests/homm_perf_town_gate.mjs --baseline   # 基线采样 / 脚手架干跑模式（仅在 JS/WebGL 异常或脚本崩溃时失败）
//   node tests/homm_perf_town_gate.mjs --url=http://localhost:8000 --shots-dir=<absDir> [--no-shots]
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { CHROME } from './_chrome.mjs';

async function getFreePort() {
  return new Promise((res, rej) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', rej);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => res(port));
    });
  });
}

const args = process.argv.slice(2);
const BASELINE = args.includes('--baseline');
const NO_SHOTS = args.includes('--no-shots');
const USE_HW_GPU = args.includes('--gpu');
const SAMPLE_FRAMES = BASELINE ? 6 : 10;
const getArg = (prefix, fallback) => {
  const hit = args.find(a => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : fallback;
};

const BASE_URL = getArg('--url=', process.env.GAME_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');
const PORT = Number(getArg('--port=', process.env.CDP_PORT || '0')) || await getFreePort();
const DEFAULT_BRAIN_DIR = 'C:\\Users\\大梦&可能实验室\\.gemini\\antigravity\\brain\\ae1fbb8a-12d9-43e1-a112-9152a49538df';
const SHOTS_DIR = getArg(
  '--shots-dir=',
  process.env.SHOTS_DIR || (fs.existsSync(DEFAULT_BRAIN_DIR) ? DEFAULT_BRAIN_DIR : path.join(os.tmpdir(), 'homm_perf_town_shots'))
);
const PROFILE_DIR = path.join(os.tmpdir(), `homm_perf_town_prof_${process.pid}_${Date.now()}`);

// Wave-1 严格性能预算（与 #744 / #745 / #747 对齐）
const BUDGET = {
  overworldTotalMeshes: 1200,
  overworldVisibleMeshes: 260,
  overworldTriangles: 450000,
  overworldCastShadows: 140,
  townMeshesMax: 100,
  townShadowsMax: 35,
  siegeVisibleMeshes: 380,
  siegeCastShadows: 85,
  siegeUniqueMaterials: 65,
  siegeDeltaGeometries: 750,
  siegeSyncMs: 900,
};

let passed = 0;
let failed = 0;
let baselineNotes = 0;
const failures = [];
const savedShots = [];

function check(label, ok, detail = '', { baselineInfo = false } = {}) {
  const suffix = detail ? ` (${detail})` : '';
  if (BASELINE && baselineInfo) {
    baselineNotes++;
    console.log(`  ℹ [BASELINE] ${label}: ${ok ? 'OK' : 'PENDING'}${suffix}`);
    return;
  }
  if (ok) {
    passed++;
    console.log(`  ✔ ${label}${suffix}`);
  } else {
    failed++;
    failures.push(`${label}${suffix}`);
    console.log(`  ✘ ${label}${suffix}`);
  }
}

const chromeArgs = [
  `--remote-debugging-port=${PORT}`,
  '--headless=new',
  '--no-sandbox',
  ...(USE_HW_GPU ? ['--disable-gpu-sandbox'] : ['--disable-gpu', '--enable-unsafe-swiftshader']),
  '--window-size=1280,720',
  '--autoplay-policy=no-user-gesture-required',
  `--user-data-dir=${PROFILE_DIR}`,
  'about:blank',
];
const chrome = spawn(CHROME, chromeArgs, { stdio: 'ignore' });

let ws = null;
const pageErrors = [];

try {
  let target = null;
  for (let i = 0; i < 45; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      target = list.find(t => t.type === 'page');
      if (target) break;
    } catch {}
    await sleep(160);
  }
  if (!target) throw new Error(`Chrome CDP 未在端口 ${PORT} 就绪`);

  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

  let cid = 0;
  const pending = new Map();
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const { res, rej } = pending.get(m.id);
      pending.delete(m.id);
      if (m.error) rej(new Error(m.error.message));
      else res(m.result);
    } else if (m.method === 'Runtime.exceptionThrown') {
      const txt = m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text || 'RuntimeException';
      pageErrors.push(txt);
    } else if (m.method === 'Log.entryAdded' && m.params.entry?.level === 'error') {
      const txt = m.params.entry.text || 'ConsoleError';
      if (!txt.includes('favicon.ico')) pageErrors.push(txt);
    }
  };

  const send = (method, params = {}) => new Promise((res, rej) => {
    const id = ++cid;
    pending.set(id, { res, rej });
    ws.send(JSON.stringify({ id, method, params }));
  });

  const evl = async expr => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) {
      throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text || 'eval error');
    }
    return r.result?.value;
  };

  const waitFor = async (expr, timeoutMs = 25000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < timeoutMs) {
      try { if (await evl(`!!(${expr})`)) return true; } catch {}
      await sleep(140);
    }
    return false;
  };

  const waitFrames = n => evl(`new Promise(r => { let c = ${n}; const f = () => --c <= 0 ? r(1) : requestAnimationFrame(f); requestAnimationFrame(f); })`);

  const snap = async (filename, caption) => {
    if (NO_SHOTS) return null;
    fs.mkdirSync(SHOTS_DIR, { recursive: true });
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    const abs = path.join(SHOTS_DIR, filename);
    fs.writeFileSync(abs, Buffer.from(data, 'base64'));
    savedShots.push({ abs, caption });
    return abs;
  };

  // 通用场景统计与帧耗时采样（同时兼容基线与 Wave-1 getPerfStats()）
  const sampleSceneMetrics = async (sceneKind, sampleFrames = 10) => evl(`(async () => {
    const g = window.__game;
    const deltas = [];
    await new Promise(resolve => {
      let prev = performance.now(), n = 0;
      const step = now => {
        if (n > 0) deltas.push(now - prev);
        prev = now;
        if (++n > ${sampleFrames}) resolve();
        else requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    const sorted = [...deltas].sort((a, b) => a - b);
    const avgMs = +(deltas.reduce((s, v) => s + v, 0) / Math.max(1, deltas.length)).toFixed(1);
    const p50Ms = +(sorted[Math.floor(sorted.length * 0.5)] || avgMs).toFixed(1);
    const p95Ms = +(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] || avgMs).toFixed(1);
    const fps = +(1000 / Math.max(1, avgMs)).toFixed(1);

    const perf = typeof g.getPerfStats === 'function' ? g.getPerfStats() : null;
    const gpuMem = typeof g.getGpuMemory === 'function' ? g.getGpuMemory() : { geometries: 0, textures: 0 };

    let scene = null;
    if (${JSON.stringify(sceneKind)} === 'map') scene = g.world?.scene || g.world?.root?.parent || null;
    else if (${JSON.stringify(sceneKind)} === 'battle') scene = g.getBattle()?.scene || g.getBattle()?.root?.parent || null;
    else if (${JSON.stringify(sceneKind)} === 'town') {
      const ts = typeof g.getTownScene === 'function' ? g.getTownScene() : (g.townScene || null);
      scene = ts?.scene || null;
    }

    let meshes = 0, visibleMeshes = 0, castShadows = 0, totalCastShadows = 0, instanced = 0, geoTris = 0, totalGeoTris = 0;
    const matIds = new Set();
    const isEffectivelyVisible = obj => {
      let cur = obj;
      while (cur) {
        if (cur.visible === false) return false;
        cur = cur.parent;
      }
      return true;
    };
    if (scene) {
      scene.traverse(o => {
        if (!o.isMesh) return;
        meshes++;
        const vis = isEffectivelyVisible(o);
        if (vis) visibleMeshes++;
        if (o.castShadow) totalCastShadows++;
        if (vis && o.castShadow) castShadows++;
        if (o.isInstancedMesh) instanced++;
        if (o.material) {
          const arr = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of arr) if (m) matIds.add(m.uuid);
        }
        if (o.geometry?.attributes?.position) {
          const baseTris = o.geometry.index ? (o.geometry.index.count / 3) : (o.geometry.attributes.position.count / 3);
          const mult = o.isInstancedMesh ? (o.count || 1) : 1;
          totalGeoTris += baseTris * mult;
          if (vis) geoTris += baseTris * mult;
        }
      });
    }

    const cv = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
    const gl = cv?.getContext('webgl2') || cv?.getContext('webgl');
    const glErr = gl ? gl.getError() : -1;

    return {
      mode: g.state?.mode,
      hasPerfApi: !!perf,
      meshes: perf?.meshes ?? meshes,
      visibleMeshes: scene ? visibleMeshes : (perf?.visibleMeshes ?? 0),
      perfVisibleMeshes: perf?.visibleMeshes ?? null,
      castShadows: scene ? castShadows : (perf?.castShadows ?? 0),
      totalCastShadows,
      perfCastShadows: perf?.castShadows ?? null,
      uniqueMaterials: perf?.uniqueMaterials ?? matIds.size,
      calls: perf?.calls ?? null,
      triangles: (perf?.triangles && perf.triangles > 0) ? perf.triangles : Math.round(geoTris),
      totalGeoTris: Math.round(totalGeoTris),
      sceneGeoTris: Math.round(geoTris),
      instanced,
      avgMs, p50Ms, p95Ms, fps,
      perfAvgMs: perf?.avgMs ?? null,
      perfP95Ms: perf?.p95Ms ?? null,
      geometries: gpuMem.geometries,
      textures: gpuMem.textures,
      glErr,
    };
  })()`);

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });

  console.log(`\n=== HoMM3 3D Town & Perf Gate (${BASELINE ? 'BASELINE' : 'STRICT GATE'}) @ ${BASE_URL} ===`);
  await send('Page.navigate', { url: `${BASE_URL}/` });
  const bootOk = await waitFor(`window.__game && __game.isBootDone && __game.isBootDone()`, 35000);
  check('引擎启动完成 (isBootDone)', bootOk);
  if (!bootOk) throw new Error('游戏未能在 35s 内完成启动');

  await evl(`localStorage.clear(); __game.setLang('zh'); __game.setColorblind(false);`);

  const summary = {
    mode: BASELINE ? 'baseline' : 'strict',
    overworld: {},
    town: {},
    battles: {},
  };

  // =========================================================================
  // 1. 大地图性能审计：Classic + Ashen
  // =========================================================================
  console.log('\n[1/3] Overworld Performance (Classic + Ashen)');
  await evl(`__game.startNewGame({ scenario: 'classic', heroClass: 'paladin', mapSeed: 'PERFTOWNCLASSIC' });`);
  await waitFor(`__game.state?.mode === 'map' && !!__game.world?.hero`, 25000);
  await waitFrames(8);

  const classicStats = await sampleSceneMetrics('map', SAMPLE_FRAMES);
  summary.overworld.classic = classicStats;
  console.log('  Classic:', JSON.stringify(classicStats));
  check('Classic WebGL glErr === 0', classicStats.glErr === 0, `glErr=${classicStats.glErr}`);
  check('Classic totalMeshes < 1200', classicStats.meshes < BUDGET.overworldTotalMeshes, `${classicStats.meshes}`, { baselineInfo: true });
  check('Classic visibleMeshes < 260', classicStats.visibleMeshes < BUDGET.overworldVisibleMeshes, `${classicStats.visibleMeshes}`, { baselineInfo: true });
  check('Classic totalGeoTris < 450K', classicStats.totalGeoTris < BUDGET.overworldTriangles, `total=${classicStats.totalGeoTris}, vis=${classicStats.triangles}`, { baselineInfo: true });
  check('Classic castShadows < 140', classicStats.castShadows < BUDGET.overworldCastShadows, `vis=${classicStats.castShadows}, total=${classicStats.totalCastShadows}`, { baselineInfo: true });
  await snap('overworld_perf.png', 'Classic overworld performance gate 1280x720 view');

  await evl(`__game.startNewGame({ scenario: 'ashen', heroClass: 'warlord', mapSeed: 'PERFTOWNASHEN' });`);
  await waitFor(`__game.state?.mode === 'map' && __game.world?.scenario === 'ashen'`, 25000);
  await waitFrames(5);

  const ashenStats = await sampleSceneMetrics('map', SAMPLE_FRAMES);
  summary.overworld.ashen = ashenStats;
  console.log('  Ashen:  ', JSON.stringify(ashenStats));
  check('Ashen WebGL glErr === 0', ashenStats.glErr === 0, `glErr=${ashenStats.glErr}`);
  check('Ashen totalMeshes < 1200', ashenStats.meshes < BUDGET.overworldTotalMeshes, `${ashenStats.meshes}`, { baselineInfo: true });
  check('Ashen totalGeoTris < 450K', ashenStats.totalGeoTris < BUDGET.overworldTriangles, `total=${ashenStats.totalGeoTris}, vis=${ashenStats.triangles}`, { baselineInfo: true });
  check('Ashen castShadows < 140', ashenStats.castShadows < BUDGET.overworldCastShadows, `vis=${ashenStats.castShadows}, total=${ashenStats.totalCastShadows}`, { baselineInfo: true });

  // =========================================================================
  // 2. 全屏 3D 主城交互与零泄漏审计（#town-screen + TownScene3D）
  // =========================================================================
  console.log('\n[2/3] Full-Screen 3D Town Screen & Zero-Leak Soak');
  await evl(`__game.startNewGame({ scenario: 'classic', heroClass: 'paladin', mapSeed: 'PERFTOWNCLASSIC' });`);
  await waitFor(`__game.state?.mode === 'map' && __game.world?.scenario === 'classic'`, 25000);
  await waitFrames(6);

  // 预置充足资源、驻军与英雄编队，确保建造、驻军换兵、进阶测试稳定
  await evl(`(() => {
    const s = __game.state;
    s.res.gold = 60000; s.res.wood = 80; s.res.ore = 80;
    s.garrison = [{ type: 'pikeman', count: 14 }];
    s.hero.army = [{ type: 'archer', count: 12 }, { type: 'griffin', count: 5 }];
    __game.refreshUI();
  })()`);

  // 点击 #btn-castle-quick 进入主城
  const openedClick = await evl(`(() => {
    const btn = document.getElementById('btn-castle-quick');
    if (!btn) return false;
    btn.click();
    return true;
  })()`);
  check('点击 #btn-castle-quick 打开主城', openedClick);
  await waitFrames(8);

  const townOpenState = await evl(`(() => {
    const tsEl = document.getElementById('town-screen');
    const modalEl = document.getElementById('modal');
    const rect = tsEl ? tsEl.getBoundingClientRect() : null;
    const perf = typeof __game.getPerfStats === 'function' ? __game.getPerfStats() : null;
    const tsObj = typeof __game.getTownScene === 'function' ? __game.getTownScene() : (__game.townScene || null);
    const tsStats = tsObj && typeof tsObj.getStats === 'function' ? tsObj.getStats() : null;
    return {
      mode: __game.state?.mode,
      isModalOpen: __game.ui?.isModalOpen?.() ?? false,
      hasTownScreen: !!tsEl,
      townScreenVisible: !!(tsEl && !tsEl.classList.contains('hidden') && rect && rect.width >= 1200 && rect.height >= 680),
      townRect: rect ? { w: Math.round(rect.width), h: Math.round(rect.height) } : null,
      legacyModalVisible: !!(modalEl && !modalEl.classList.contains('hidden')),
      perf,
      tsStats,
    };
  })()`);
  const townSample = await sampleSceneMetrics('town', SAMPLE_FRAMES);
  summary.town.early = { ...townOpenState, sample: townSample };
  console.log('  Town Early:', JSON.stringify({
    mode: townOpenState.mode,
    townScreenVisible: townOpenState.townScreenVisible,
    tsStats: townOpenState.tsStats,
    perfMeshes: townOpenState.perf?.meshes ?? null,
    avgMs: townSample.avgMs,
    glErr: townSample.glErr,
  }));

  check('Town WebGL glErr === 0', townSample.glErr === 0, `glErr=${townSample.glErr}`);
  check('进入主城后 ui.isModalOpen() === true', townOpenState.isModalOpen === true);
  check('#town-screen 全屏可见 (>=1200×680)', townOpenState.townScreenVisible, JSON.stringify(townOpenState.townRect), { baselineInfo: true });
  check('state.mode === "town" (切离大地图渲染)', townOpenState.mode === 'town', `mode=${townOpenState.mode}`, { baselineInfo: true });

  const townMeshes = townOpenState.tsStats?.meshes ?? townOpenState.perf?.meshes ?? 0;
  const townShadows = townOpenState.tsStats?.shadows ?? townOpenState.perf?.castShadows ?? 0;
  check('TownScene3D 激活且 meshes < 100 (未在背后渲染大地图)', townMeshes > 0 && townMeshes < BUDGET.townMeshesMax, `meshes=${townMeshes}`, { baselineInfo: true });
  check('TownScene3D 阴影预算 < 35', townMeshes > 0 && townShadows < BUDGET.townShadowsMax, `shadows=${townShadows}`, { baselineInfo: true });
  await snap('town_royal_early.png', 'Royal 3D town screen early stage with open plots');

  // 相机预设切换测试
  const camTest = await evl(`(() => {
    const presets = ['citadel', 'barracks', 'arcane', 'market', 'orbit', 'overview'];
    const btns = [...document.querySelectorAll('#town-screen [data-cam-preset], #town-screen [data-preset]')];
    const tsObj = typeof __game.getTownScene === 'function' ? __game.getTownScene() : (__game.townScene || null);
    let switched = 0;
    if (btns.length) {
      for (const b of btns.slice(0, 6)) { b.click(); switched++; }
    } else if (tsObj && typeof tsObj.setCameraPreset === 'function') {
      for (const p of presets) { tsObj.setCameraPreset(p); switched++; }
    }
    return { buttonCount: btns.length, switched, finalPreset: tsObj?.camPreset ?? null };
  })()`);
  await waitFrames(4);
  check('Town 相机预设切换响应', camTest.switched >= 4, JSON.stringify(camTest), { baselineInfo: true });

  // 3D 建筑悬停射线检测测试（扫描多个屏幕采样点）
  const hoverTest = await evl(`(() => {
    const cv = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
    const tsObj = typeof __game.getTownScene === 'function' ? __game.getTownScene() : (__game.townScene || null);
    let hit = null;
    const pts = [
      [0, 0.05], [0, -0.05], [-0.25, 0], [0.25, 0], [-0.35, -0.15], [0.35, -0.15],
      [-0.18, 0.15], [0.18, 0.15], [0, 0.2], [-0.4, 0.05], [0.4, 0.05], [0, -0.2],
    ];
    for (const [nx, ny] of pts) {
      if (tsObj && typeof tsObj.onPointerMove === 'function') {
        const res = tsObj.onPointerMove(nx, ny);
        if (res && res.id) { hit = res; break; }
      }
      if (cv) {
        const r = cv.getBoundingClientRect();
        const cx = r.left + (nx * 0.5 + 0.5) * r.width;
        const cy = r.top + (0.5 - ny * 0.5) * r.height;
        cv.dispatchEvent(new PointerEvent('pointermove', { clientX: cx, clientY: cy, bubbles: true }));
        cv.dispatchEvent(new MouseEvent('mousemove', { clientX: cx, clientY: cy, bubbles: true }));
      }
      const pin = document.getElementById('town-hover-pin');
      if (pin && !pin.classList.contains('hidden') && pin.textContent.trim()) {
        hit = { pinText: pin.textContent.trim().slice(0, 40) };
        break;
      }
    }
    return { hit, hasPinEl: !!document.getElementById('town-hover-pin') };
  })()`);
  check('Town 3D 建筑悬停拾取与名牌', !!(hoverTest.hit && hoverTest.hasPinEl), JSON.stringify(hoverTest), { baselineInfo: true });

  // 打开建造标签页（市政厅）+ 推荐标记 + 实时建造 1 座建筑
  const buildCheck = await evl(`(() => {
    const tab = document.querySelector('.tab-btn[data-tab="build"]');
    if (tab) tab.click();
    return {
      tabClicked: !!tab,
      hasRecBld: !!document.querySelector('[data-rec-bld="1"]'),
    };
  })()`);
  await waitFrames(6);
  check('Build 标签页与顾问推荐 [data-rec-bld="1"]', buildCheck.tabClicked && buildCheck.hasRecBld, JSON.stringify(buildCheck));
  await snap('town_drawer_build.png', 'Town build drawer with advisor pick over 3D citadel');

  const liveBuild = await evl(`(() => {
    const beforeCount = Object.values(__game.state.buildings || {}).filter(Boolean).length;
    const btn = document.querySelector('#town-screen button[data-build]:not([disabled]), #modal-box button[data-build]:not([disabled])')
      || [...document.querySelectorAll('#town-screen button, #modal-box button')]
        .find(b => !b.disabled && (b.dataset.buildId || b.dataset.build || /建造|Build/i.test(b.textContent || '')));
    if (btn) btn.click();
    const afterCount = Object.values(__game.state.buildings || {}).filter(Boolean).length;
    return { clicked: !!btn, buildId: btn?.dataset?.build || btn?.dataset?.buildId || null, beforeCount, afterCount };
  })()`);
  await waitFrames(10);
  check('主城实时建造建筑 (+1)', liveBuild.afterCount > liveBuild.beforeCount, JSON.stringify(liveBuild));

  // 全满级王城（国会 + 圣杯神殿 + 3级魔法塔 + 精锐兵营）视觉截图
  await evl(`(() => {
    const s = __game.state;
    const all = ['citadel', 'castle_keep', 'city_hall', 'capitol', 'barracks', 'tavern', 'mage_guild_2', 'mage_guild_3', 'marketplace', 'blacksmith', 'stables_town', 'grail_shrine'];
    for (const id of all) s.buildings[id] = true;
    s.barracksUpgraded = true;
    const tsObj = typeof __game.getTownScene === 'function' ? __game.getTownScene() : (__game.townScene || null);
    if (tsObj && typeof tsObj.syncState === 'function') tsObj.syncState(s, { justBuiltId: 'grail_shrine' });
    // 重绘抽屉与顶栏计数（12/12）并收起抽屉以展示无遮挡全景
    const activeTab = document.querySelector('.tab-btn.active');
    if (activeTab) activeTab.click();
    const drawer = document.getElementById('town-drawer');
    const collapse = document.querySelector('#btn-town-drawer-toggle, #town-drawer-toggle, [data-town-collapse], .town-drawer-collapse');
    if (collapse && drawer && !drawer.classList.contains('is-collapsed') && !drawer.classList.contains('collapsed')) collapse.click();
    if (tsObj && typeof tsObj.setCameraPreset === 'function') tsObj.setCameraPreset('overview');
  })()`);
  await waitFrames(12);
  await snap('town_royal_capitol.png', 'Royal 3D town maxed capitol, grail shrine and mage tower');

  // 驻军 <-> 英雄 双向调兵测试
  const garrisonSwap = await evl(`(() => {
    const s = __game.state;
    const beforeG = (s.garrison || []).reduce((sum, x) => sum + (x?.count || 0), 0);
    const beforeH = (s.hero?.army || []).reduce((sum, x) => sum + (x?.count || 0), 0);
    const gSlots = [...document.querySelectorAll('#town-dock .town-army-slot[data-army-row="garrison"], #town-dock [data-slot-side="garrison"], #town-screen [data-garrison-slot]')];
    const hSlots = [...document.querySelectorAll('#town-dock .town-army-slot[data-army-row="hero"], #town-dock [data-slot-side="hero"], #town-screen [data-hero-slot]')];
    let swapped = false;
    if (gSlots.length && hSlots.length) {
      const filledG = gSlots.find(el => el.classList.contains('is-filled') || el.dataset.unitType || el.dataset.filled === '1' || /\\d+/.test(el.textContent || '')) || gSlots[0];
      const emptyOrOtherH = hSlots.find(el => el.classList.contains('is-empty') || (!el.dataset.unitType && el.dataset.filled !== '1')) || hSlots[hSlots.length - 1];
      filledG.click();
      emptyOrOtherH.click();
      const afterG = (s.garrison || []).reduce((sum, x) => sum + (x?.count || 0), 0);
      const afterH = (s.hero?.army || []).reduce((sum, x) => sum + (x?.count || 0), 0);
      swapped = (afterG !== beforeG || afterH !== beforeH);
    } else {
      // 回退：检查是否存在一键移入英雄按钮
      const moveAll = [...document.querySelectorAll('#town-screen button, #modal-box button')]
        .find(b => !b.disabled && /移入英雄|全部带走|Transfer/i.test(b.textContent || ''));
      if (moveAll) {
        moveAll.click();
        const afterG = (s.garrison || []).reduce((sum, x) => sum + (x?.count || 0), 0);
        swapped = afterG !== beforeG;
      }
    }
    return { gSlots: gSlots.length, hSlots: hSlots.length, beforeG, beforeH, swapped };
  })()`);
  check('Town 驻军 <-> 英雄 调兵/换槽交互', garrisonSwap.swapped, JSON.stringify(garrisonSwap), { baselineInfo: true });

  // 2D 蓝图切换与 .town-pano-svg / .pano-node 可点击性
  const panoCheck = await evl(`(() => {
    const toggle = document.querySelector('[data-town-view-toggle], #btn-town-blueprint, .town-view-toggle');
    if (toggle && !document.querySelector('.town-pano-svg')) toggle.click();
    const svg = document.querySelector('.town-pano-svg');
    const nodes = [...document.querySelectorAll('.pano-node[data-pano-id]')];
    let clickedNode = false;
    if (nodes.length) {
      nodes[0].dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      clickedNode = true;
    }
    if (toggle) toggle.click(); // 切回 3D 全景
    return { hasSvg: !!svg, nodeCount: nodes.length, clickedNode };
  })()`);
  check('2D 蓝图兼容 (.town-pano-svg & .pano-node 可点击)', panoCheck.hasSvg && panoCheck.nodeCount > 0 && panoCheck.clickedNode, JSON.stringify(panoCheck));

  // ZH + EN 双语无中文泄漏审计
  const i18nCheck = await evl(`(() => {
    __game.setLang('en');
    // 切换当前标签确保动态弹窗内容按 EN 重绘
    const activeTab = document.querySelector('.tab-btn.active') || document.querySelector('.tab-btn[data-tab="build"]');
    if (activeTab) activeTab.click();
    const host = document.getElementById('town-screen') && !document.getElementById('town-screen').classList.contains('hidden')
      ? document.getElementById('town-screen')
      : document.getElementById('modal-box');
    const text = host ? (host.innerText || '') : '';
    const cjkMatches = text.match(/[\\u4e00-\\u9fff]+/g) || [];
    __game.setLang('zh');
    if (activeTab) activeTab.click();
    return { cjkCount: cjkMatches.length, sampleLeaks: cjkMatches.slice(0, 6), textLen: text.length };
  })()`);
  check('主城 EN 英文模式零 CJK 中文泄漏', i18nCheck.cjkCount === 0 && i18nCheck.textLen > 20, JSON.stringify(i18nCheck), { baselineInfo: true });

  // 多城切换：光复暗影要塞并切至 Dread Keep 魔城 3D 主题
  const dreadCheck = await evl(`(() => {
    const w = __game.world;
    let ec = [...w.objects.values()].find(o => o.kind === 'enemyCastle');
    if (ec) {
      ec.kind = 'castle';
      ec.data = { ...(ec.data || {}), captured: true, name: '暗影要塞' };
    }
    // 关掉再打开让多城列表生效
    const closeBtn = document.getElementById('btn-close-modal');
    if (closeBtn) closeBtn.click();
    return { castles: w.getPlayerCastles().length };
  })()`);
  await waitFrames(5);
  await evl(`document.getElementById('btn-castle-quick')?.click();`);
  await waitFrames(6);
  const dreadSwitch = await evl(`(() => {
    const pills = [...document.querySelectorAll('#town-screen [data-castle-idx], #town-screen .castle-switch-btn, #town-screen [data-castle-theme="dread"]')];
    const tsObj = typeof __game.getTownScene === 'function' ? __game.getTownScene() : (__game.townScene || null);
    let switched = false;
    if (pills.length >= 2) {
      pills[1].click();
      switched = true;
    } else if (pills.length === 1 && pills[0].dataset.castleTheme === 'dread') {
      pills[0].click();
      switched = true;
    } else if (tsObj && typeof tsObj.open === 'function') {
      tsObj.open(__game.state, { castleTheme: 'dread' });
      switched = tsObj.theme === 'dread';
    }
    const drawer = document.getElementById('town-drawer');
    const collapse = document.querySelector('#btn-town-drawer-toggle, #town-drawer-toggle, [data-town-collapse], .town-drawer-collapse');
    if (collapse && drawer && !drawer.classList.contains('is-collapsed') && !drawer.classList.contains('collapsed')) collapse.click();
    return { castles: ${dreadCheck.castles}, pillCount: pills.length, switched, theme: tsObj?.theme ?? null };
  })()`);
  await waitFrames(10);
  check('多城切换至暗影魔城 Dread 主题', dreadSwitch.theme === 'dread', JSON.stringify(dreadSwitch), { baselineInfo: true });
  await snap('town_dread.png', 'Dread fortress volcanic 3D town screen theme');

  // 点击 #btn-close-modal 离开主城，确认恢复 mode === 'map'
  const closedState = await evl(`(() => {
    const btn = document.getElementById('btn-close-modal');
    if (btn) btn.click();
    const tsEl = document.getElementById('town-screen');
    return {
      clicked: !!btn,
      mode: __game.state?.mode,
      isModalOpen: __game.ui?.isModalOpen?.() ?? false,
      townHidden: !tsEl || tsEl.classList.contains('hidden'),
    };
  })()`);
  await waitFrames(6);
  check('离开主城恢复 state.mode === "map" & isModalOpen === false', closedState.clicked && closedState.mode === 'map' && !closedState.isModalOpen && closedState.townHidden, JSON.stringify(closedState));

  // 5× 连续开关主城 GPU 显存零泄漏压力测试（第 2 次 -> 第 5 次必须 +0/+0）
  const soakSnaps = [];
  for (let i = 1; i <= 5; i++) {
    await evl(`document.getElementById('btn-castle-quick')?.click();`);
    await waitFrames(3);
    await evl(`document.getElementById('btn-close-modal')?.click();`);
    await waitFrames(3);
    soakSnaps.push(await evl(`__game.getGpuMemory()`));
  }
  const dTownGeo = soakSnaps[4].geometries - soakSnaps[1].geometries;
  const dTownTex = soakSnaps[4].textures - soakSnaps[1].textures;
  summary.town.soak5x = { snaps: soakSnaps, deltaGeo: dTownGeo, deltaTex: dTownTex };
  check('5× 连续开关主城 GPU 零泄漏 (+0/+0)', dTownGeo === 0 && dTownTex === 0, `deltaGeo=${dTownGeo}, deltaTex=${dTownTex} (2nd=${JSON.stringify(soakSnaps[1])} -> 5th=${JSON.stringify(soakSnaps[4])})`);

  // 城内快捷直达英雄面板 (#btn-town-hero-sheet -> onOpenHeroSheet) 与 Highland 剧本 3D 主城地貌联动
  const heroSheetFromTown = await evl(`(() => {
    document.getElementById('btn-castle-quick')?.click();
    const hsBtn = document.getElementById('btn-town-hero-sheet');
    if (!hsBtn) {
      document.getElementById('btn-close-modal')?.click();
      return { hasBtn: false };
    }
    hsBtn.click();
    const out = {
      hasBtn: true,
      mode: __game.state?.mode,
      modalOpen: __game.ui?.isModalOpen?.() ?? false,
      townHidden: !!document.getElementById('town-screen')?.classList.contains('hidden'),
      hasHeroGrid: !!document.querySelector('#modal-box .hero-sheet-grid'),
    };
    __game.ui?.closeModal?.();
    return out;
  })()`);
  await waitFrames(4);
  check('城内 #btn-town-hero-sheet 直达英雄神器面板', !!(heroSheetFromTown.hasBtn && heroSheetFromTown.mode === 'map' && heroSheetFromTown.modalOpen && heroSheetFromTown.townHidden && heroSheetFromTown.hasHeroGrid), JSON.stringify(heroSheetFromTown), { baselineInfo: true });

  await evl(`__game.startNewGame({ scenario: 'twin_crowns', heroClass: 'ranger', mapSeed: 'PERFTOWNHIGHLAND' });`);
  await waitFor(`__game.state?.mode === 'map' && __game.world?.scenario === 'twin_crowns'`, 25000);
  await waitFrames(4);
  await evl(`document.getElementById('btn-castle-quick')?.click();`);
  await waitFrames(6);
  const highlandTown = await evl(`(() => {
    const tsObj = typeof __game.getTownScene === 'function' ? __game.getTownScene() : (__game.townScene || null);
    const drawer = document.getElementById('town-drawer');
    const collapse = document.querySelector('#btn-town-drawer-toggle, #town-drawer-toggle');
    if (collapse && drawer && !drawer.classList.contains('is-collapsed') && !drawer.classList.contains('collapsed')) collapse.click();
    return { scenario: tsObj?.getStats?.()?.scenario ?? null, mode: __game.state?.mode };
  })()`);
  await waitFrames(6);
  check('Highland 剧本 3D 主城地貌同步 (twin_crowns -> highland)', highlandTown.scenario === 'highland' && highlandTown.mode === 'town', JSON.stringify(highlandTown), { baselineInfo: true });
  await snap('town_highland.png', 'Highland frost-pine glacier 3D town valley showcase');
  await evl(`document.getElementById('btn-close-modal')?.click();`);
  await waitFrames(4);

  // =========================================================================
  // 3. 三大战场性能审计（Grass + Dragon + Siege）
  // =========================================================================
  console.log('\n[3/3] Battle Arena Performance (Grass, Dragon, Siege)');
  const mapBaseGeo = (await evl(`__game.getGpuMemory()`)).geometries;

  const runBattleBench = async (theme, opts = {}) => {
    const loadMs = await evl(`(async () => {
      const t0 = performance.now();
      __game.startSkirmishBattle({
        theme: ${JSON.stringify(theme)},
        classId: ${JSON.stringify(opts.classId || 'paladin')},
        playerArmy: [
          { type: 'pikeman2', count: 32 },
          { type: 'archer2', count: 20 },
          { type: 'griffin2', count: 10 },
          { type: 'champion2', count: 6 },
          { type: 'angel', count: 3 },
        ],
        enemyArmy: [
          { type: 'skeleton', count: 36 },
          { type: 'archer', count: 18 },
          { type: 'swordsman', count: 14 },
          { type: 'champion', count: 6 },
          { type: 'dragon', count: 2 },
        ],
        warMachines: ${JSON.stringify(opts.warMachines || { ballista: true, tent: true, ammo: true })},
      });
      // 等待首两帧实际渲染完成（包含 shader 首次编译）
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      return +(performance.now() - t0).toFixed(1);
    })()`);
    await waitFor(`__game.state?.mode === 'battle' && !!__game.getBattle()?.active`, 15000);
    await waitFrames(4);
    const stats = await sampleSceneMetrics('battle', SAMPLE_FRAMES);
    const loadMetrics = await evl(`__game.getBattleLoadMetrics?.() || null`);
    const deltaGeos = stats.geometries - mapBaseGeo;
    return { theme, battleLoadMs: loadMs, battleSyncMs: loadMetrics?.lastMs ?? null, deltaGeos, ...stats };
  };

  const grassBench = await runBattleBench('grass', { classId: 'paladin' });
  summary.battles.grass = grassBench;
  console.log('  Grass: ', JSON.stringify(grassBench));
  check('Grass Battle WebGL glErr === 0', grassBench.glErr === 0, `glErr=${grassBench.glErr}`);

  const dragonBench = await runBattleBench('dragon', { classId: 'archmage' });
  summary.battles.dragon = dragonBench;
  console.log('  Dragon:', JSON.stringify(dragonBench));
  check('Dragon Battle WebGL glErr === 0', dragonBench.glErr === 0, `glErr=${dragonBench.glErr}`);

  const siegeBench = await runBattleBench('siege', {
    classId: 'paladin',
    warMachines: { ballista: true, tent: true, ammo: true, catapult: true },
  });
  summary.battles.siege = siegeBench;
  console.log('  Siege: ', JSON.stringify(siegeBench));
  check('Siege Battle WebGL glErr === 0', siegeBench.glErr === 0, `glErr=${siegeBench.glErr}`);
  check('Siege visibleMeshes < 380', siegeBench.visibleMeshes < BUDGET.siegeVisibleMeshes, `${siegeBench.visibleMeshes}`, { baselineInfo: true });
  check('Siege castShadows < 85', siegeBench.castShadows < BUDGET.siegeCastShadows, `${siegeBench.castShadows}`, { baselineInfo: true });
  check('Siege uniqueMaterials < 65', siegeBench.uniqueMaterials < BUDGET.siegeUniqueMaterials, `${siegeBench.uniqueMaterials}`, { baselineInfo: true });
  const siegeSyncOk = siegeBench.battleSyncMs !== null ? (siegeBench.battleSyncMs < BUDGET.siegeSyncMs) : (siegeBench.battleLoadMs < BUDGET.siegeSyncMs);
  check('Siege battleSyncMs < 900ms (CPU/Scene build)', siegeSyncOk, `syncMs=${siegeBench.battleSyncMs ?? 'n/a'}ms, totalWith2Frames=${siegeBench.battleLoadMs}ms`, { baselineInfo: true });
  check('Siege deltaGeometries < 750', siegeBench.deltaGeos < BUDGET.siegeDeltaGeometries, `deltaGeo=${siegeBench.deltaGeos} (total=${siegeBench.geometries})`, { baselineInfo: true });
  await snap('siege_perf.png', 'Siege battle arena performance gate 1280x720 view');

  // 统一商业级性能快照 API 检查 (window.__game.getPerfReport)
  const perfReportCheck = await evl(`(() => {
    if (typeof __game.getPerfReport !== 'function') return { available: false };
    const r = __game.getPerfReport();
    return {
      available: true,
      mode: r?.mode ?? null,
      hasPerf: !!r?.perf,
      hasHealth: !!r?.health,
      hasTextures: !!r?.textures,
      hasBattleLoads: !!r?.battleLoads,
      hasDomPerf: !!r?.domPerf,
      hasAudio: !!r?.audio,
      vramMB: r?.textures?.approxVramMB ?? null,
      jsHeapMB: r?.jsHeapMB ?? null,
    };
  })()`);
  summary.perfReport = perfReportCheck;
  check('window.__game.getPerfReport() 完整健康快照', !!(perfReportCheck.available && perfReportCheck.hasPerf && perfReportCheck.hasHealth && perfReportCheck.hasTextures && perfReportCheck.hasBattleLoads && perfReportCheck.hasDomPerf && perfReportCheck.hasAudio), JSON.stringify(perfReportCheck), { baselineInfo: true });

  // 零运行时 JS/Console 错误断言
  check('全局零 JS 运行时错误与控制台报错', pageErrors.length === 0, pageErrors.length ? pageErrors.slice(0, 3).join(' | ') : '0 errors');

  console.log('\n=== SUMMARY ===');
  console.log('PERF_TOWN_GATE_SUMMARY:', JSON.stringify(summary));
  for (const s of savedShots) {
    console.log(`Screenshot: ${s.abs} | ${s.caption}`);
  }
  console.log(`\nResult: ${passed} passed, ${failed} failed${BASELINE ? `, ${baselineNotes} baseline metrics logged` : ''}`);
  if (failed > 0) {
    console.error('FAILED CHECKS:\n  - ' + failures.join('\n  - '));
    process.exitCode = 1;
  }
} finally {
  try { ws?.close(); } catch {}
  try { chrome.kill(); } catch {}
  await sleep(300);
  try { fs.rmSync(PROFILE_DIR, { recursive: true, force: true }); } catch {}
}
