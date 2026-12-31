// 第 11 轮：GPU 骨骼绑定（SkinnedMesh + AnimationMixer）、雕塑级圣殿天使、
// 大地图警戒圈/方向箭头/奇观信标/跨日目标信标、战前布阵/夹击包抄/攻城护城河/地痕/受击闪红安全回归测试
// 零第三方依赖，复用 Chrome CDP 模式（独立端口 9348）
import { spawn } from 'node:child_process';
import { CHROME } from './_chrome.mjs';

const PORT = 9348;
const URL_GAME = 'http://localhost:8000/?smoke=map';

const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--enable-unsafe-swiftshader',
  `--remote-debugging-port=${PORT}`, '--window-size=1280,720', 'about:blank',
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
  if (r.result?.exceptionDetails) {
    throw new Error('eval失败: ' + JSON.stringify(r.result.exceptionDetails).slice(0, 400));
  }
  return r.result?.result?.value;
}

let passCount = 0, failCount = 0;
function check(name, cond, extra = '') {
  if (cond) { passCount++; console.log(`  ✔ ${name}`); }
  else { failCount++; console.log(`  ✘ ${name} ${extra}`); }
}

async function waitFor(expr, timeoutMs = 35000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try { if (await evl(`!!(${expr})`)) return true; } catch (e) {}
    await sleep(250);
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
    if (!wsUrl) await sleep(500);
  }
  if (!wsUrl) throw new Error('无法连接 Chrome CDP');

  ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = ev => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    if (msg.method === 'Runtime.exceptionThrown') {
      errors.push(JSON.stringify(
        msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text
      ).slice(0, 350));
    }
  };
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.navigate', { url: URL_GAME });

  const mapReady = await waitFor(`window.__game && __game.world && __game.world.built && __game.state.mode === 'map'`, 40000);
  check('大地图初始化完成', mapReady);

  // 等待后台 GLB 资产全部加载完毕并刷新地图野怪/敌将网格
  const bgReady = await waitFor(`(() => {
    const w = __game.world;
    if (!w || !w.heroMesh?.userData?.hasSkeleton) return false;
    const mobs = [...w.objects.values()].filter(o => o.kind === 'monster');
    return mobs.length > 0 && mobs.every(o => o.mesh?.userData?.hasSkeleton === true);
  })()`, 30000);
  check('后台 GLB 资产加载完成并全部完成 GPU 骨骼绑定刷新', bgReady);
  await sleep(300);

  console.log('\n== 1. 大地图英雄与野怪 GPU SkinnedMesh 骨骼审计 ==');
  const heroRig = await evl(`(() => {
    const m = __game.world.heroMesh;
    if (!m) return null;
    let skinnedCount = 0, maxSkelBones = 0, hasSkinAttrs = false;
    m.traverse(o => {
      if (o.isSkinnedMesh) {
        skinnedCount++;
        const bl = o.skeleton?.bones?.length || 0;
        if (bl > maxSkelBones) maxSkelBones = bl;
        if (o.geometry?.attributes?.skinIndex && o.geometry?.attributes?.skinWeight) hasSkinAttrs = true;
      }
    });
    return {
      hasSkeleton: m.userData?.hasSkeleton === true,
      boneCount: m.userData?.boneCount || 0,
      skinnedCount, maxSkelBones, hasSkinAttrs,
      hasRig: !!m.userData?.rig,
    };
  })()`);
  check(
    `大地图玩家英雄为 GPU SkinnedMesh（boneCount=${heroRig?.boneCount}, skinned=${heroRig?.skinnedCount}）`,
    !!heroRig && heroRig.hasSkeleton && heroRig.boneCount >= 7 && heroRig.skinnedCount >= 1 && heroRig.maxSkelBones >= 7 && heroRig.hasSkinAttrs && heroRig.hasRig,
    JSON.stringify(heroRig)
  );

  const mobAudit = await evl(`(() => {
    const mobs = [...__game.world.objects.values()].filter(o => o.kind === 'monster');
    const bad = [];
    let ok = 0;
    for (const m of mobs) {
      let hasSkinned = false;
      m.mesh?.traverse(o => { if (o.isSkinnedMesh) hasSkinned = true; });
      const good = m.mesh?.userData?.hasSkeleton === true && (m.mesh?.userData?.boneCount || 0) >= 7 && hasSkinned;
      if (good) ok++;
      else bad.push({
        type: m.data?.stacks?.[0]?.type,
        hasSkeleton: m.mesh?.userData?.hasSkeleton,
        boneCount: m.mesh?.userData?.boneCount,
        hasSkinned,
      });
    }
    const enemyHeroes = (__game.world.enemyHeroes || []).map(eh => {
      let hasSkinned = false;
      eh.mesh?.traverse(o => { if (o.isSkinnedMesh) hasSkinned = true; });
      return {
        hasSkeleton: eh.mesh?.userData?.hasSkeleton === true,
        boneCount: eh.mesh?.userData?.boneCount || 0,
        hasSkinned,
      };
    });
    return { total: mobs.length, ok, bad, enemyHeroes };
  })()`);
  check(
    `大地图全部野怪均为 GPU SkinnedMesh (${mobAudit.ok}/${mobAudit.total}, boneCount>=7)`,
    mobAudit.total > 0 && mobAudit.ok === mobAudit.total,
    JSON.stringify(mobAudit.bad.slice(0, 5))
  );
  if (mobAudit.enemyHeroes.length > 0) {
    check(
      `大地图敌方英雄均为 GPU SkinnedMesh (${mobAudit.enemyHeroes.length}名)`,
      mobAudit.enemyHeroes.every(e => e.hasSkeleton && e.boneCount >= 7 && e.hasSkinned),
      JSON.stringify(mobAudit.enemyHeroes)
    );
  }

  console.log('\n== 2. 大地图 Wave-1/2 硬性验收（3x3警戒圈/3D方向箭头/采集星辉/跨日信标/奇观就绪环） ==');
  const mapWaveAudit = await evl(`(() => {
    const w = __game.world;
    // 先开全图探索以确保任何野怪与伏击格均可悬停测试
    w.revealRadius(w.hero.x, w.hero.y, 45);
    w.hidePath();

    // 1) 3D 方向箭头路径点（ExtrudeGeometry）
    const chevronGeoType = w.pathDots?.[0]?.geometry?.type || '';
    const isExtrudeChevron = chevronGeoType === 'ExtrudeGeometry';

    // 2) _guardZoneMesh 在悬停野怪与悬停伏击路径时亮起，hidePath 后熄灭
    const hasGuardMesh = !!w._guardZoneMesh;
    const initiallyHidden = w._guardZoneMesh?.visible === false;
    const mobs = [...w.objects.values()].filter(o => o.kind === 'monster' && !o.data.boss);
    mobs.sort((a, b) => Math.hypot(a.x - w.hero.x, a.y - w.hero.y) - Math.hypot(b.x - w.hero.x, b.y - w.hero.y));
    const mob = mobs[0];

    let monsterHoverVisible = false, chevronsShown = 0;
    if (mob) {
      w.hoverTile(mob.x, mob.y);
      monsterHoverVisible = w._guardZoneMesh?.visible === true;
      chevronsShown = w.pathDots.filter(d => d.visible).length;
    }

    // 找一个位于某野怪 3x3 警戒圈内的可通行空地以验证伏击检测与红框显示
    let ambushDetected = false, ambushGuardName = null, ambushZoneVisible = false;
    for (const m of mobs) {
      for (let dx = -1; dx <= 1 && !ambushDetected; dx++) {
        for (let dy = -1; dy <= 1 && !ambushDetected; dy++) {
          if (dx === 0 && dy === 0) continue;
          const tx = m.x + dx, ty = m.y + dy;
          if (!w.inBounds(tx, ty) || !w.passable(tx, ty)) continue;
          if (w.objects.has(tx + ',' + ty) || (tx === w.hero.x && ty === w.hero.y)) continue;
          w.hoverTile(tx, ty);
          if (w.lastHoverPath?.ambush && w._guardZoneMesh?.visible === true) {
            ambushDetected = true;
            ambushGuardName = w.lastHoverPath.ambush;
            ambushZoneVisible = w._guardZoneMesh.visible === true;
          }
        }
      }
      if (ambushDetected) break;
    }
    w.hidePath();
    const hiddenAfterClear = w._guardZoneMesh?.visible === false && w.pathDots.every(d => !d.visible);

    // 3) spawnTileSparkle 存在且可安全调用
    const hasSparkle = typeof w.spawnTileSparkle === 'function';
    if (hasSparkle) w.spawnTileSparkle(w.hero.x, w.hero.y, 0xffd76b);

    // 4) _queuedGoalMesh 在设置 hero.queuedGoal 后精确定位并显示，清空后隐藏
    const hasQueuedMesh = !!w._queuedGoalMesh;
    let queuedPosOk = false, queuedHiddenOk = false;
    if (hasQueuedMesh) {
      let qx = w.hero.x, qy = w.hero.y;
      for (let r = 2; r <= 6; r++) {
        if (w.inBounds(w.hero.x + r, w.hero.y) && w.passable(w.hero.x + r, w.hero.y)) {
          qx = w.hero.x + r; qy = w.hero.y; break;
        }
      }
      const prevGoal = w.hero.queuedGoal;
      w.hero.queuedGoal = { x: qx, y: qy, targetX: qx, targetY: qy };
      w.update(0.05);
      const qw = w.tileWorld(qx, qy);
      const dist = Math.hypot(w._queuedGoalMesh.position.x - qw.x, w._queuedGoalMesh.position.z - qw.z);
      queuedPosOk = w._queuedGoalMesh.visible === true && dist < 0.05;
      w.hero.queuedGoal = prevGoal || null;
      w.update(0.05);
      queuedHiddenOk = w._queuedGoalMesh.visible === false;
    }

    // 5) 奇观就绪环 readyRing 挂载、markLandmarkVisited 隐藏、onNewWeek 周刷新恢复
    const allLmWithRing = [...w.objects.values()].filter(o => o.kind === 'landmark' && o.mesh?.userData?.readyRing);
    const weeklyLm = allLmWithRing.find(o =>
      ['windmill', 'mercenary_camp', 'mana_vortex', 'dwelling_archer', 'dwelling_griffin', 'dwelling_swordsman'].includes(o.data?.landmark)
    );
    let readyRingCycleOk = false, lmKind = null;
    if (weeklyLm) {
      lmKind = weeklyLm.data.landmark;
      const rr = weeklyLm.mesh.userData.readyRing;
      const beforeVis = rr.visible === true;
      w.markLandmarkVisited(weeklyLm);
      const afterVisitChanged = rr.visible === false || rr.userData?.state === 'visited';
      w.onNewWeek(1);
      const afterWeekRestored = rr.visible === true && rr.userData?.state !== 'visited';
      readyRingCycleOk = beforeVis && afterVisitChanged && afterWeekRestored;
    }

    return {
      chevronGeoType, isExtrudeChevron, chevronsShown,
      hasGuardMesh, initiallyHidden, monsterHoverVisible,
      ambushDetected, ambushGuardName, ambushZoneVisible, hiddenAfterClear,
      hasSparkle,
      hasQueuedMesh, queuedPosOk, queuedHiddenOk,
      lmRingCount: allLmWithRing.length, lmKind, readyRingCycleOk,
    };
  })()`);

  check(
    `大地图 3D 路径点升级为 ExtrudeGeometry 方向箭头 (${mapWaveAudit.chevronGeoType}, 悬停显示 ${mapWaveAudit.chevronsShown} 枚)`,
    mapWaveAudit.isExtrudeChevron && mapWaveAudit.chevronsShown >= 1,
    JSON.stringify(mapWaveAudit)
  );
  check(
    `3×3 野怪警戒圈 (_guardZoneMesh) 悬停野怪与伏击路径 [${mapWaveAudit.ambushGuardName}] 时亮起且 hidePath 熄灭`,
    mapWaveAudit.hasGuardMesh && mapWaveAudit.initiallyHidden && mapWaveAudit.monsterHoverVisible && mapWaveAudit.ambushDetected && mapWaveAudit.ambushZoneVisible && mapWaveAudit.hiddenAfterClear,
    JSON.stringify(mapWaveAudit)
  );
  check(
    `大地图采集星辉函数 (spawnTileSparkle) 存在且无异常`,
    mapWaveAudit.hasSparkle
  );
  check(
    `跨日远征目的地信标 (_queuedGoalMesh) 随 hero.queuedGoal 精准定位显示与清除`,
    mapWaveAudit.hasQueuedMesh && mapWaveAudit.queuedPosOk && mapWaveAudit.queuedHiddenOk,
    JSON.stringify({ hasQueuedMesh: mapWaveAudit.hasQueuedMesh, queuedPosOk: mapWaveAudit.queuedPosOk, queuedHiddenOk: mapWaveAudit.queuedHiddenOk })
  );
  check(
    `奇观就绪环 (readyRing, 共 ${mapWaveAudit.lmRingCount} 座) 在 [${mapWaveAudit.lmKind}] 参悟后熄灭且跨周 onNewWeek 恢复`,
    mapWaveAudit.lmRingCount >= 5 && mapWaveAudit.readyRingCycleOk,
    JSON.stringify({ lmRingCount: mapWaveAudit.lmRingCount, lmKind: mapWaveAudit.lmKind, readyRingCycleOk: mapWaveAudit.readyRingCycleOk })
  );

  console.log('\n== 2b. Phase-2 商业化验收（35枚鎏金图标 / 城堡标牌抬升与暗像素 / 盘旋雄鹰与预热零分配 / 飘字・红点・图鉴筛选・套装共鸣）==');
  const p2MapAudit = await evl(`(async () => {
    const THREE = await import('three');
    const { icon } = await import('/js/icons.js');
    const g = __game, w = g.world, st = g.state;

    // 1) 35-icon metallic SVG library: unique gradient IDs across repeated renders, zero broken/duplicate/external URLs
    const ICON_NAMES = [
      'gold','wood','ore','crystal','sword','shield','mp','move','castle','hero',
      'book','skull','crown','trophy','gear','star','fire','water','air','earth',
      'speed','wait','retreat','auto','grail','map','compass','calendar','undo','fly',
      'bow','quest','dragon','magic','eye',
    ];
    const ids = new Set();
    let dupIds = 0, brokenRefs = 0, extUrls = 0, renderedIcons = 0;
    for (let pass = 0; pass < 2; pass++) {
      for (const name of ICON_NAMES) {
        const html = icon(name, 18);
        if (!html.includes('<svg')) continue;
        renderedIcons++;
        if (/https?:|data:/i.test(html)) extUrls++;
        const localIds = new Set();
        for (const m of html.matchAll(/\\bid="(ic-[a-z0-9-]+)"/g)) {
          if (ids.has(m[1])) dupIds++;
          ids.add(m[1]);
          localIds.add(m[1]);
        }
        for (const m of html.matchAll(/url\\(#(ic-[a-z0-9-]+)\\)/g)) {
          if (!localIds.has(m[1])) brokenRefs++;
        }
      }
    }

    // 2) Dynamic castle label elevation when upgraded + full-upgraded castle dark-pixel < 25%
    const castleObj = [...w.objects.values()].find(o => o.kind === 'castle');
    const baseLabelY = castleObj?.label?.position?.y ?? 0;
    const prevBuildings = { ...st.buildings };
    const fullUpgrades = {
      citadel: true, castle_keep: true, capitol: true,
      mage_guild_2: true, mage_guild_3: true, grail_shrine: true,
    };
    w.rebuildCastleVisual(fullUpgrades);
    const upgradedLabelY = castleObj?.label?.position?.y ?? 0;
    // Offscreen e2e9-style castle dark-pixel check on FULL UPGRADED castle
    let fullDarkPct = 100;
    if (castleObj) {
      const p = castleObj.mesh.position, W = 400, H = 300;
      const rr = new THREE.WebGLRenderer({ antialias: false });
      rr.setSize(W, H); rr.outputColorSpace = THREE.SRGBColorSpace;
      rr.toneMapping = THREE.ACESFilmicToneMapping; rr.toneMappingExposure = 1.15;
      const cam = new THREE.PerspectiveCamera(50, W / H, 0.1, 500);
      cam.position.set(p.x + 2, p.y + 3.2, p.z + 11);
      cam.lookAt(p.x, p.y + 1.3, p.z);
      const rt = new THREE.WebGLRenderTarget(W, H);
      rr.setRenderTarget(rt); rr.render(w.scene, cam); rr.setRenderTarget(null);
      const b = new Uint8Array(W * H * 4);
      rr.readRenderTargetPixels(rt, 0, 0, W, H, b);
      let blk = 0, n = 0;
      for (let y = Math.floor(H * 0.30); y < H * 0.72; y++)
        for (let x = Math.floor(W * 0.30); x < W * 0.70; x++) {
          const i = (y * W + x) * 4; n++;
          if (b[i] < 25 && b[i + 1] < 25 && b[i + 2] < 25) blk++;
        }
      rt.dispose(); rr.dispose();
      fullDarkPct = +(blk / n * 100).toFixed(1);
    }
    w.rebuildCastleVisual(prevBuildings);

    // 3) Soaring hawks & pre-warmed FX pool (0 GPU delta on spawnHeroBurst)
    const hawksCount = Array.isArray(w.hawks) ? w.hawks.length : 0;
    const hawksAliasOk = w.hawks === w.birds && hawksCount >= 4;
    const hasPrewarmFn = typeof w._prewarmSharedEffectGeos === 'function';
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r())));
    w.spawnHeroBurst(0xffd76b);
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
    const memBefore = g.getGpuMemory();
    w.spawnHeroBurst(0xffd76b);
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
    const memAfter = g.getGpuMemory();
    const burstGeoDelta = memAfter.geometries - memBefore.geometries;
    const burstTexDelta = memAfter.textures - memBefore.textures;

    // 4) 3D-projected world floater (ui.worldFloaterAt) & castle ready-dot (#btn-castle-quick .btn-dot)
    const wfEl = g.worldFloater('+500 金币', 'gold');
    const wfOk = !!wfEl && wfEl.classList.contains('world-floater') && Number.isFinite(parseFloat(wfEl.style.left));
    if (wfEl) wfEl.remove();

    const prevGold = st.res.gold, prevWood = st.res.wood, prevOre = st.res.ore;
    st.res.gold = 9500; st.res.wood = 20; st.res.ore = 20;
    g.ui.updateTopbar(st);
    const cDot = document.querySelector('#btn-castle-quick .btn-dot');
    const castleDotOk = !!cDot && !cDot.classList.contains('hidden');
    st.res.gold = prevGold; st.res.wood = prevWood; st.res.ore = prevOre;
    g.ui.updateTopbar(st);

    // 5) Bestiary #cdx-unit-filters (4 filter pills)
    g.ui.openCodex();
    const unitTab = document.querySelector('[data-ct="units"]');
    if (unitTab) unitTab.click();
    const modalRoot = g.ui.els?.modalBox || document.getElementById('modal-box') || document;
    const filterPills = [...modalRoot.querySelectorAll('#cdx-unit-filters button')];
    const filterCount = filterPills.length;
    const allCards = modalRoot.querySelectorAll('.cdx-card-click').length;
    if (filterPills[1]) filterPills[1].click();
    const filteredCards = modalRoot.querySelectorAll('.cdx-card-click').length;
    g.ui.closeModal();

    // 6) Hero Paper-Doll Legendary Set Resonance Glow (2/2 active + 1/2 partial)
    const prevArts = [...(st.hero.artifacts || [])];
    st.hero.artifacts = ['dragon_blade', 'dragon_scale', 'boots'];
    g.ui.openHeroSheet(st, () => {});
    const activeSetSlots = modalRoot.querySelectorAll('.pd-slot.pd-set-active').length;
    const partialSetSlots = modalRoot.querySelectorAll('.pd-slot.pd-set-partial').length;
    const activeSetPills = modalRoot.querySelectorAll('.pd-set-pill.active').length;
    g.ui.closeModal();
    st.hero.artifacts = prevArts;

    // 7) Wave-8 Living World: pooled smoke (_smokePoints), coastal wooden piers (_veg 100% fog-aligned),
    //    Enemy Dread Citadel gothic lancet lamps (recvShadow=0, dark-pixel < 22%), modal tooltip auto-clear & #region-banner
    const smokeOk = !!(w._smokePoints && w._smokePoints.isPoints && w._smokeEmitters && w._smokeEmitters.length >= 2);
    const pierCount = Array.isArray(w._coastalPierTiles) ? w._coastalPierTiles.length : 0;
    let vegMis = 0, vegTot = 0;
    for (const grp of (w._veg || [])) {
      const n = grp.tileOf.length / 2; vegTot += n;
      for (let i = 0; i < n; i++) {
        const tx = grp.tileOf[i * 2], ty = grp.tileOf[i * 2 + 1];
        const expl = !!(w.explored?.[tx]?.[ty]);
        const hid = !!(grp.hidden && grp.hidden[i] === 1);
        if (hid !== !expl) vegMis++;
      }
    }

    // Enemy Dread Citadel audit (recvShadow=0, gothic crimson lancet lamps, offscreen dark-pixel < 22%)
    const ecObj = [...w.objects.values()].find(o => o.kind === 'enemyCastle');
    let ecRecvShadow = -1, ecLampCount = 0, ecDarkPct = 100;
    if (ecObj?.mesh) {
      w.revealRadius(ecObj.x, ecObj.y, 5);
      w.updateFog();
      ecRecvShadow = 0;
      ecObj.mesh.traverse(o => {
        if (o.isMesh) {
          if (o.receiveShadow) ecRecvShadow++;
          if (o.userData?.lamp) ecLampCount++;
        }
      });
      const ep = ecObj.mesh.position, W = 400, H = 300;
      const rr = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
      rr.setSize(W, H); rr.outputColorSpace = THREE.SRGBColorSpace;
      rr.toneMapping = THREE.ACESFilmicToneMapping; rr.toneMappingExposure = 1.15;
      const cam = new THREE.PerspectiveCamera(50, W / H, 0.1, 500);
      cam.position.set(ep.x + 2, ep.y + 3.2, ep.z + 11);
      cam.lookAt(ep.x, ep.y + 1.3, ep.z);
      rr.render(w.scene, cam);
      const c2 = document.createElement('canvas');
      c2.width = W; c2.height = H;
      const ctx2 = c2.getContext('2d');
      ctx2.drawImage(rr.domElement, 0, 0);
      const b = ctx2.getImageData(0, 0, W, H).data;
      let blk = 0, n = 0;
      for (let y = Math.floor(H * 0.25); y < H * 0.72; y++)
        for (let x = Math.floor(W * 0.30); x < W * 0.70; x++) {
          const i = (y * W + x) * 4; n++;
          if (b[i] < 25 && b[i + 1] < 25 && b[i + 2] < 25) blk++;
        }
      rr.dispose();
      ecDarkPct = +(blk / n * 100).toFixed(1);
    }

    // Modal tooltip auto-clear
    g.ui.showTooltip(120, 120, '<b>Hover Test</b>');
    const ttVisibleBefore = !document.getElementById('tooltip')?.classList.contains('hidden');
    g.ui.openModal('<div>Tooltip Clear Check</div>');
    const ttHiddenOnOpen = !!document.getElementById('tooltip')?.classList.contains('hidden');
    g.ui.closeModal();

    // Cinematic #region-banner display & Photo Mode suppression
    const rbEl = g.ui.showRegionDiscovery({ name: '王室翡翠河谷', color: '#fbbf24' }, { xp: 60 });
    const rbShown = !!rbEl && !!document.getElementById('region-banner');
    g.ui.hideRegionDiscovery();
    g.togglePhotoMode(true);
    const rbBlockedInPhoto = g.ui.showRegionDiscovery({ name: '王室翡翠河谷', color: '#fbbf24' }, { xp: 60 }) === null
      && !document.getElementById('region-banner');
    g.togglePhotoMode(false);
    g.ui.hideRegionDiscovery();

    return {
      renderedIcons, dupIds, brokenRefs, extUrls,
      baseLabelY: +baseLabelY.toFixed(2),
      upgradedLabelY: +upgradedLabelY.toFixed(2),
      labelLift: +(upgradedLabelY - baseLabelY).toFixed(2),
      fullDarkPct,
      hawksCount, hawksAliasOk, hasPrewarmFn, burstGeoDelta, burstTexDelta,
      wfOk, castleDotOk,
      filterCount, allCards, filteredCards,
      activeSetSlots, partialSetSlots, activeSetPills,
      smokeOk, smokeEmitters: w._smokeEmitters?.length || 0, pierCount, vegTot, vegMis,
      ecRecvShadow, ecLampCount, ecDarkPct,
      ttVisibleBefore, ttHiddenOnOpen, rbShown, rbBlockedInPhoto,
    };
  })()`);

  check(
    `35 枚鎏金 SVG 图标库双轮渲染零重复/零断链/零外链 (${p2MapAudit.renderedIcons}/70, dup=${p2MapAudit.dupIds}, broken=${p2MapAudit.brokenRefs})`,
    p2MapAudit.renderedIcons === 70 && p2MapAudit.dupIds === 0 && p2MapAudit.brokenRefs === 0 && p2MapAudit.extUrls === 0,
    JSON.stringify(p2MapAudit)
  );
  check(
    `满级城堡标牌自动抬升 (+${p2MapAudit.labelLift}m) 且离屏暗像素占比 < 25% (${p2MapAudit.fullDarkPct}%)`,
    p2MapAudit.labelLift >= 1.0 && p2MapAudit.fullDarkPct < 25,
    JSON.stringify({ base: p2MapAudit.baseLabelY, up: p2MapAudit.upgradedLabelY, fullDarkPct: p2MapAudit.fullDarkPct })
  );
  check(
    `盘旋雄鹰 (${p2MapAudit.hawksCount} 只) 与预热特效几何池就绪且 spawnHeroBurst 零新增显存 (geoΔ=${p2MapAudit.burstGeoDelta}, texΔ=${p2MapAudit.burstTexDelta})`,
    p2MapAudit.hawksAliasOk && p2MapAudit.hasPrewarmFn && p2MapAudit.burstGeoDelta === 0 && p2MapAudit.burstTexDelta === 0,
    JSON.stringify({ hawksCount: p2MapAudit.hawksCount, hasPrewarmFn: p2MapAudit.hasPrewarmFn, burstGeoDelta: p2MapAudit.burstGeoDelta, burstTexDelta: p2MapAudit.burstTexDelta })
  );
  check(
    `3D 投影大地图飘字 (worldFloaterAt) 与城堡可建红点 (#btn-castle-quick .btn-dot) 正常激活`,
    p2MapAudit.wfOk && p2MapAudit.castleDotOk,
    JSON.stringify({ wfOk: p2MapAudit.wfOk, castleDotOk: p2MapAudit.castleDotOk })
  );
  check(
    `图鉴百科 4 档快速筛选胶囊 (#cdx-unit-filters=${p2MapAudit.filterCount}, 筛选 ${p2MapAudit.allCards}->${p2MapAudit.filteredCards}) 正常响应`,
    p2MapAudit.filterCount === 4 && p2MapAudit.allCards > p2MapAudit.filteredCards && p2MapAudit.filteredCards >= 3,
    JSON.stringify({ filterCount: p2MapAudit.filterCount, allCards: p2MapAudit.allCards, filteredCards: p2MapAudit.filteredCards })
  );
  check(
    `英雄装备纸娃娃传奇套装共鸣微光生效 (2/2 激活槽=${p2MapAudit.activeSetSlots}, 1/2 部件槽=${p2MapAudit.partialSetSlots})`,
    p2MapAudit.activeSetSlots >= 2 && p2MapAudit.activeSetPills >= 2 && p2MapAudit.partialSetSlots >= 1,
    JSON.stringify({ activeSetSlots: p2MapAudit.activeSetSlots, partialSetSlots: p2MapAudit.partialSetSlots, activeSetPills: p2MapAudit.activeSetPills })
  );
  check(
    `Wave-8 池化炊烟 (_smokePoints, ${p2MapAudit.smokeEmitters} 烟源) 与临海木码头 (${p2MapAudit.pierCount} 座) 及 _veg 迷雾 100% 对齐 (${p2MapAudit.vegTot} 实例, mis=${p2MapAudit.vegMis})`,
    p2MapAudit.smokeOk && p2MapAudit.pierCount >= 2 && p2MapAudit.vegMis === 0,
    JSON.stringify({ smokeOk: p2MapAudit.smokeOk, pierCount: p2MapAudit.pierCount, vegTot: p2MapAudit.vegTot, vegMis: p2MapAudit.vegMis })
  );
  check(
    `敌方暗黑哥特要塞 (enemyCastle) 零阴影穿帮、猩红尖拱窗灯 (${p2MapAudit.ecLampCount} 盏) 且暗像素 < 22% (${p2MapAudit.ecDarkPct}%)`,
    p2MapAudit.ecRecvShadow === 0 && p2MapAudit.ecLampCount >= 4 && p2MapAudit.ecDarkPct < 22,
    JSON.stringify({ ecRecvShadow: p2MapAudit.ecRecvShadow, ecLampCount: p2MapAudit.ecLampCount, ecDarkPct: p2MapAudit.ecDarkPct })
  );
  check(
    `弹窗开启自动清除悬浮提示 (openModal->hideTooltip) 且疆域发现丝带 (#region-banner) 摄影模式自动隐匿`,
    p2MapAudit.ttVisibleBefore && p2MapAudit.ttHiddenOnOpen && p2MapAudit.rbShown && p2MapAudit.rbBlockedInPhoto,
    JSON.stringify({ ttVisibleBefore: p2MapAudit.ttVisibleBefore, ttHiddenOnOpen: p2MapAudit.ttHiddenOnOpen, rbShown: p2MapAudit.rbShown, rbBlockedInPhoto: p2MapAudit.rbBlockedInPhoto })
  );

  console.log('\n== 3. 攻城战护城河着色器 + 持久地痕 + 英雄奥术弹道 + 地形悬停提示 + 精锐鎏金环验证 ==');
  await evl(`(() => {
    __game.state.hero.army = [
      { type: 'angel', count: 3 },
      { type: 'champion2', count: 6 },
      { type: 'pikeman', count: 16 },
    ];
    __game.state.hero.mp = 30;
    const ec = [...__game.world.objects.values()].find(o => o.kind === 'enemyCastle');
    __game.startBattle(ec);
  })()`);
  const siegeReady = await waitFor(
    `__game.state.mode === 'battle' && !!__game.getBattle()?.active && __game.getBattle().isSiege === true && !__game.getBattle().busy`,
    15000
  );
  check('进入攻城战场且处于可操作状态', siegeReady);
  await sleep(250);

  const siegeVfxAudit = await evl(`(() => {
    const b = __game.getBattle();
    const hasMoatMat = !!(b.moatWaterMat && b.moatWaterMat.isShaderMaterial && b.moatWaterMat.uniforms?.uTime);
    const moatHexCount = b.moatHexes?.size || 0;
    const rootChildrenBefore = b.root?.children?.length || 0;
    const hasDecalFn = typeof b._spawnGroundDecal === 'function';
    const hasBoltFn = typeof b._spawnHeroSpellBolt === 'function';
    const foe = b.aliveStacks(1)[0];
    if (hasDecalFn) {
      b._spawnGroundDecal(4, 4, 'scorch', 1.2);
      b._spawnGroundDecal(5, 4, 'frost', 1.35);
    }
    const rootChildrenAfterDecal = b.root?.children?.length || 0;
    if (hasBoltFn && foe) b._spawnHeroSpellBolt(0, foe, 0x38bdf8);
    const rootChildrenAfterBolt = b.root?.children?.length || 0;

    // Wave-8: battle.describeHexFeature(col, row) on Rune, Siege Moat, and Siege Wall
    const firstMoatKey = [...(b.moatHexes || [])][0];
    const [mc, mr] = firstMoatKey ? firstMoatKey.split(',').map(Number) : [-1, -1];
    const moatFeat = firstMoatKey ? b.describeHexFeature?.(mc, mr) : null;
    const firstWall = (b.siegeWalls || [])[0];
    const wallFeat = firstWall ? b.describeHexFeature?.(firstWall.col, firstWall.row) : null;
    const firstRuneKey = [...(b.runeHexes?.keys?.() || [])][0];
    const [rc, rr] = firstRuneKey ? firstRuneKey.split(',').map(Number) : [-1, -1];
    const runeFeat = firstRuneKey ? b.describeHexFeature?.(rc, rr) : null;
    const validFeat = f => !!(f && typeof f.title === 'string' && f.title.length > 0 && typeof f.desc === 'string' && f.desc.length > 0 && typeof f.tone === 'string');

    // Wave-8: Tier-2 / Mythic golden FactionRing elite trim (champion2/angel have gold rim, basic pikeman does not)
    const hasGoldRim = (st) => {
      const fr = st?.mesh?.getObjectByName?.('FactionRing');
      if (!fr) return false;
      return fr.children.some(ch => ch.isMesh && ch.material?.color?.getHex?.() === 0xfde047);
    };
    const champ2St = b.stacks.find(s => s.type === 'champion2');
    const angelSt = b.stacks.find(s => s.type === 'angel');
    const pikeSt = b.stacks.find(s => s.type === 'pikeman');

    return {
      hasMoatMat, moatHexCount, hasDecalFn, hasBoltFn,
      decalAdded: rootChildrenAfterDecal >= rootChildrenBefore + 2,
      boltAdded: rootChildrenAfterBolt >= rootChildrenAfterDecal + 1,
      moatFeatOk: validFeat(moatFeat), wallFeatOk: validFeat(wallFeat), runeFeatOk: validFeat(runeFeat),
      moatTitle: moatFeat?.title, wallTitle: wallFeat?.title, runeTitle: runeFeat?.title,
      champ2Gold: hasGoldRim(champ2St), angelGold: hasGoldRim(angelSt), pikeGold: hasGoldRim(pikeSt),
    };
  })()`);
  check(
    `攻城战动态护城河着色器 (moatWaterMat, ${siegeVfxAudit.moatHexCount} 格) 正常激活`,
    siegeVfxAudit.hasMoatMat && siegeVfxAudit.moatHexCount >= 4,
    JSON.stringify(siegeVfxAudit)
  );
  check(
    `战场持久地痕 (_spawnGroundDecal) 与英雄施法奥术弹道 (_spawnHeroSpellBolt) 正确生成`,
    siegeVfxAudit.hasDecalFn && siegeVfxAudit.hasBoltFn && siegeVfxAudit.decalAdded && siegeVfxAudit.boltAdded,
    JSON.stringify(siegeVfxAudit)
  );
  check(
    `战场地形要素悬停接口 (describeHexFeature) 完整覆盖护城河[${siegeVfxAudit.moatTitle}] / 城墙[${siegeVfxAudit.wallTitle}] / 符文[${siegeVfxAudit.runeTitle}]`,
    siegeVfxAudit.moatFeatOk && siegeVfxAudit.wallFeatOk && siegeVfxAudit.runeFeatOk,
    JSON.stringify({ moatFeatOk: siegeVfxAudit.moatFeatOk, wallFeatOk: siegeVfxAudit.wallFeatOk, runeFeatOk: siegeVfxAudit.runeFeatOk })
  );
  check(
    `精锐/传奇鎏金阵营外环精准区分 (champion2=${siegeVfxAudit.champ2Gold}, angel=${siegeVfxAudit.angelGold}, pikeman=${siegeVfxAudit.pikeGold})`,
    siegeVfxAudit.champ2Gold === true && siegeVfxAudit.angelGold === true && siegeVfxAudit.pikeGold === false,
    JSON.stringify({ champ2Gold: siegeVfxAudit.champ2Gold, angelGold: siegeVfxAudit.angelGold, pikeGold: siegeVfxAudit.pikeGold })
  );

  console.log('\n== 4. 黑龙巢穴战场单位（GLB + 雕塑级圣殿天使）骨骼、材质与镜头微震 ==');
  await evl(`(() => {
    const old = __game.getBattle(); if (old) old.dispose();
    __game.state.hero.army = [
      { type: 'pikeman', count: 16 },
      { type: 'archer', count: 14 },
      { type: 'griffin', count: 8 },
      { type: 'champion', count: 6 },
      { type: 'angel', count: 3 },
    ];
    __game.state.hero.mp = 30;
    const boss = [...__game.world.objects.values()].find(o => o.kind === 'monster' && o.data.boss);
    __game.startBattle(boss);
  })()`);

  const battleReady = await waitFor(
    `__game.state.mode === 'battle' && !!__game.getBattle()?.active && !__game.getBattle().busy && __game.getBattle().active.side === 0`,
    15000
  );
  check('进入黑龙巢穴战场且首回合轮到玩家（圣殿天使先手）', battleReady);
  await sleep(300);

  const stackAudit = await evl(`(() => {
    const b = __game.getBattle();
    const out = [];
    for (const st of b.stacks) {
      let skinnedCount = 0, boneNodes = 0;
      st.mesh?.traverse(o => {
        if (o.isSkinnedMesh) skinnedCount++;
        if (o.isBone) boneNodes++;
      });
      out.push({
        type: st.type, side: st.side,
        hasSkeleton: st.mesh?.userData?.hasSkeleton === true,
        boneCount: st.mesh?.userData?.boneCount || 0,
        skinnedCount, boneNodes,
        hasRig: !!st.mesh?.userData?.rig,
      });
    }
    const hasCameraPunch = typeof b.onCameraPunch === 'function';
    if (hasCameraPunch) b.onCameraPunch(b.playerHeroVisual?.dais?.position, 0.3);
    return {
      stacks: out,
      hasCameraPunch,
      particleTex: !!b.particles?.points?.material?.map?.isTexture,
      hexTex: !!b.hexInst?.material?.map?.isTexture,
    };
  })()`);

  for (const t of ['pikeman', 'archer', 'griffin', 'champion', 'dragon']) {
    const entry = stackAudit.stacks.find(s => s.type === t);
    check(
      `战场 GLB 兵种 [${t}] 为 GPU SkinnedMesh (boneCount=${entry?.boneCount}, skinned=${entry?.skinnedCount})`,
      !!entry && entry.hasSkeleton && entry.boneCount >= 7 && entry.skinnedCount >= 1 && entry.hasRig,
      JSON.stringify(entry)
    );
  }
  const angelEntry = stackAudit.stacks.find(s => s.type === 'angel');
  check(
    `雕塑级 6 阶 [angel] 圣殿天使骨骼完整 (boneCount=${angelEntry?.boneCount}, boneNodes=${angelEntry?.boneNodes})`,
    !!angelEntry && angelEntry.hasSkeleton && angelEntry.boneCount >= 12 && angelEntry.boneNodes >= 12 && angelEntry.hasRig,
    JSON.stringify(angelEntry)
  );
  check(
    `全场全部战斗单位 (${stackAudit.stacks.length}支) 均具备有效骨骼 (hasSkeleton && boneCount>=7)`,
    stackAudit.stacks.length >= 6 && stackAudit.stacks.every(s => s.hasSkeleton && s.boneCount >= 7 && s.hasRig),
    JSON.stringify(stackAudit.stacks.filter(s => !s.hasSkeleton || s.boneCount < 7))
  );
  check(
    `战场软粒子贴图、六角格微浮雕贴图与镜头微震回调 (onCameraPunch) 均已绑定`,
    stackAudit.particleTex && stackAudit.hexTex && stackAudit.hasCameraPunch,
    `particleTex=${stackAudit.particleTex}, hexTex=${stackAudit.hexTex}, onCameraPunch=${stackAudit.hasCameraPunch}`
  );

  console.log('\n== 5. Wave-2 战场 UX（头顶预估条 / 已反击徽章 / 高体型标签高度 / 重叠 flashHit 安全恢复） ==');
  const uxAudit = await evl(`(() => {
    const b = __game.getBattle();
    const ui = __game.ui;
    const foe = b.aliveStacks(1)[0];
    if (!foe) return { ok: false, reason: 'no_enemy' };

    // 1) ui.setStackHoverPreview / clearStackHoverPreview
    ui.setStackHoverPreview(foe, { min: 120, max: 180, killsMin: 1, killsMax: 2, notes: ['夹击包抄+12%'] });
    const pvEl = foe.label?.querySelector('.stk-preview');
    const previewRendered = !!pvEl && pvEl.textContent.includes('120-180') && !!pvEl.querySelector('.stk-pv-flank') && foe.label.classList.contains('stk-targeted');
    ui.clearStackHoverPreview();
    const previewCleared = !foe.label?.querySelector('.stk-preview') && !foe.label?.classList.contains('stk-targeted');

    // 2) 已反击徽章（无反 / NoRet）
    const origRet = foe.retaliationsLeft, origRetBool = foe.retaliated;
    foe.retaliationsLeft = 0;
    foe.retaliated = true;
    ui.updateStackLabel(foe);
    const pillTxt = foe.label?.textContent || '';
    const retalPillShown = (pillTxt.includes('无反') || pillTxt.includes('NoRet')) && !!foe.label?.querySelector('.sb-pill.sb-gray');
    foe.retaliationsLeft = origRet;
    foe.retaliated = origRetBool;
    ui.updateStackLabel(foe);
    const retalPillCleared = !(foe.label?.textContent || '').includes('无反') && !(foe.label?.textContent || '').includes('NoRet');

    // 3) 高体型单位标签高度分级（dragon > angel > champion > pikeman -> 同世界坐标投影后屏幕 Y 递增）
    const cam = ui.h.getCamera();
    const refPos = b.stacks[0].mesh.position.clone();
    const sampleY = (type) => {
      const div = document.createElement('div');
      const fake = { alive: true, retaliated: false, retaliationsLeft: 1, _lblRetalSpent: false, type, mesh: { position: refPos }, label: div };
      ui.positionStackLabel(fake, cam);
      const part = (div.style.transform || '').split('translate(').pop() || '';
      const yStr = (part.split(',')[1] || '').trim();
      return parseFloat(yStr);
    };
    const yDragon = sampleY('dragon');
    const yAngel = sampleY('angel');
    const yChamp = sampleY('champion');
    const yPike = sampleY('pikeman');
    const tallLabelOrderOk = Number.isFinite(yDragon) && yDragon < yAngel && yAngel < yChamp && yChamp < yPike;

    return {
      previewRendered, previewCleared,
      retalPillShown, retalPillCleared,
      tallLabelOrderOk, yDragon, yAngel, yChamp, yPike,
    };
  })()`);
  check(
    `头顶战术预估丝带 (setStackHoverPreview / clearStackHoverPreview) 渲染与清除正常`,
    uxAudit.previewRendered && uxAudit.previewCleared,
    JSON.stringify(uxAudit)
  );
  check(
    `已反击状态徽章 (无反 / NoRet) 随 retaliationsLeft<=0 自动显现并还原`,
    uxAudit.retalPillShown && uxAudit.retalPillCleared,
    JSON.stringify(uxAudit)
  );
  check(
    `高体型单位头顶标签分级防遮挡 (screenY: dragon=${uxAudit.yDragon} < angel=${uxAudit.yAngel} < champ=${uxAudit.yChamp} < pike=${uxAudit.yPike})`,
    uxAudit.tallLabelOrderOk,
    JSON.stringify(uxAudit)
  );

  // 4) 重叠 flashHit 安全性：50ms 内连调两次 flashHit，结束后原自发光 hex 100% 精确还原
  const flashAudit = await evl(`(async () => {
    const b = __game.getBattle();
    const ang = b.aliveStacks(0).find(s => s.type === 'angel');
    const drg = b.aliveStacks(1).find(s => s.type === 'dragon');
    const collectMats = (st) => {
      const list = [];
      st.mesh.traverse(o => {
        if (!o.isMesh || !o.material || !o.material.emissive) return;
        let p = o;
        while (p) { if (p.name === 'FactionRing') return; p = p.parent; }
        list.push(o.material);
      });
      return list;
    };
    const targets = [ang, drg].filter(Boolean);
    const origMap = targets.map(st => ({ st, mats: collectMats(st).map(m => ({ m, hex: m.emissive.getHex() })) }));
    for (const st of targets) b.flashHit(st);
    await new Promise(r => setTimeout(r, 50));
    const t2 = b.time;
    for (const st of targets) b.flashHit(st);
    // 等待游戏仿真时间至少推进 0.45s（超过 dur=0.28s，防止软件渲染低帧率下按墙钟误判）
    const w0 = Date.now();
    while (b.time < t2 + 0.45 && Date.now() - w0 < 15000) {
      await new Promise(r => setTimeout(r, 60));
    }
    const mismatches = [];
    for (const { st, mats } of origMap) {
      for (const { m, hex } of mats) {
        const cur = m.emissive.getHex();
        if (cur !== hex) mismatches.push({ type: st.type, want: hex.toString(16), got: cur.toString(16) });
      }
    }
    return { checked: origMap.reduce((s, x) => s + x.mats.length, 0), mismatches };
  })()`);
  check(
    `50ms 重叠调用两次 flashHit 后原自发光材质 100% 精确还原 (检核 ${flashAudit.checked} 份材质)`,
    flashAudit.checked > 0 && flashAudit.mismatches.length === 0,
    JSON.stringify(flashAudit.mismatches.slice(0, 5))
  );

  console.log('\n== 6. 英雄指挥高台施法动画 (_heroCastAura) ==');
  const castAudit = await evl(`(() => {
    const b = __game.getBattle();
    const hm = b.playerHeroVisual?.mesh;
    const rig = hm?.userData?.rig;
    if (!hm || !rig) return { ok: false, reason: 'no_hero_rig' };
    const bones = [];
    hm.traverse(o => { if (o.isBone) bones.push(o); });
    b._heroCastAura(0, 0x38bdf8);
    const stateAfter = rig.state;
    rig.update(0.01);
    const q0 = bones.map(bn => bn.quaternion.toArray());
    let maxDelta = 0, hasNaN = false;
    for (let step = 0; step < 6; step++) {
      rig.update(0.06);
      for (let i = 0; i < bones.length; i++) {
        const q = bones[i].quaternion;
        if (!Number.isFinite(q.x) || !Number.isFinite(q.y) || !Number.isFinite(q.z) || !Number.isFinite(q.w)) hasNaN = true;
        const d = Math.hypot(q.x - q0[i][0], q.y - q0[i][1], q.z - q0[i][2], q.w - q0[i][3]);
        if (d > maxDelta) maxDelta = d;
      }
    }
    return { ok: stateAfter === 'cast' && maxDelta > 1e-3 && !hasNaN, stateAfter, maxDelta: +maxDelta.toFixed(4), hasNaN };
  })()`);
  check(
    `英雄高台 _heroCastAura(0) 触发骨骼 cast 动画且骨骼四元数真实驱动 (Δ=${castAudit.maxDelta})`,
    castAudit.ok,
    JSON.stringify(castAudit)
  );

  console.log('\n== 7. 第 1 回合战前战术布阵（点击互换 + 0-1 列空位调位） ==');
  const tacticsAudit = await evl(`(() => {
    const b = __game.getBattle();
    const allies = b.aliveStacks(0);
    if (allies.length < 2) return { ok: false, reason: 'too_few_allies' };
    const preRound = b.round;
    const preAct = b.anyActionTaken;
    const a = allies[0], c = allies[1];
    const a0 = [a.col, a.row], c0 = [c.col, c.row];

    b.onStackClick(a);
    const selectedOk = b.tacticsSelected === a;
    b.onStackClick(c);
    const swappedOk = a.col === c0[0] && a.row === c0[1] && c.col === a0[0] && c.row === a0[1];
    const noActionAfterSwap = b.anyActionTaken === false && b.tacticsSelected === null;

    let emptyHex = null;
    for (let col = 0; col <= 1 && !emptyHex; col++) {
      for (let row = 0; row < 9 && !emptyHex; row++) {
        if (!b.obstacles.has(col + ',' + row) && !b.stackAt(col, row)) emptyHex = [col, row];
      }
    }
    let moveOk = false, noActionAfterMove = false;
    if (emptyHex) {
      b.onStackClick(a);
      b.onHexClick(emptyHex[0], emptyHex[1]);
      moveOk = a.col === emptyHex[0] && a.row === emptyHex[1];
      noActionAfterMove = b.anyActionTaken === false && b.tacticsSelected === null;
    }
    return {
      ok: preRound === 1 && !preAct && selectedOk && swappedOk && noActionAfterSwap && moveOk && noActionAfterMove,
      preRound, preAct, selectedOk, swappedOk, noActionAfterSwap, moveOk, noActionAfterMove, emptyHex,
    };
  })()`);
  check(
    `第 1 回合点击友军互换站位与 0-1 列空位调位生效且保持 anyActionTaken=false`,
    tacticsAudit.ok,
    JSON.stringify(tacticsAudit)
  );

  console.log('\n== 8. 战术夹击包抄 (+12%) 伤害预览审计 ==');
  const flankAudit = await evl(`(() => {
    const b = __game.getBattle();
    const att = b.aliveStacks(0).find(s => s.type === 'pikeman' || s.type === 'champion');
    const helper = b.aliveStacks(0).find(s => s !== att && !s.t.shots);
    const def = b.aliveStacks(1)[0];
    if (!att || !helper || !def) return { ok: false, reason: 'missing_stacks' };

    const bak = [
      [att, att.col, att.row],
      [helper, helper.col, helper.row],
      [def, def.col, def.row],
    ];
    def.col = 6; def.row = 4;
    helper.col = 7; helper.row = 4;
    att.col = 5; att.row = 3;
    const directPrev = b.previewDamage(att, def);

    att.col = 0; att.row = 4;
    const overridePrev = b.previewDamage(att, def, 2, { c: 5, r: 3 });

    helper.col = 0; helper.row = 0;
    const noFlankPrev = b.previewDamage(att, def, 2, { c: 5, r: 3 });

    for (const [st, c, r] of bak) { st.col = c; st.row = r; }

    return {
      ok: directPrev.notes.includes('夹击包抄+12%')
        && overridePrev.notes.includes('夹击包抄+12%')
        && !noFlankPrev.notes.includes('夹击包抄+12%')
        && overridePrev.max > noFlankPrev.max,
      flankMax: overridePrev.max,
      noFlankMax: noFlankPrev.max,
      directNotes: directPrev.notes,
      overrideNotes: overridePrev.notes,
    };
  })()`);
  check(
    `两侧友军包抄触发【夹击包抄+12%】且 overrideNode 预判增伤生效 (${flankAudit.noFlankMax} -> ${flankAudit.flankMax})`,
    flankAudit.ok,
    JSON.stringify(flankAudit)
  );

  console.log('\n== 9. AnimationMixer 全 8 套骨骼动作（idle/walk/attack/hit/defend/cast/victory/death）实时驱动验证 ==');
  const clipResults = await evl(`(() => {
    const b = __game.getBattle();
    const CLIPS = ['idle', 'walk', 'attack', 'hit', 'defend', 'cast', 'victory', 'death'];
    const targets = ['pikeman', 'champion', 'dragon', 'angel'];
    const report = {};
    for (const unitType of targets) {
      const st = b.stacks.find(s => s.type === unitType);
      const rig = st?.mesh?.userData?.rig;
      if (!st || !rig) { report[unitType] = { ok: false, reason: 'missing' }; continue; }
      const bones = [];
      st.mesh.traverse(o => { if (o.isBone) bones.push(o); });
      const perClip = {};
      let allOk = true;
      for (const clip of CLIPS) {
        rig.play(clip, { fade: 0.01, force: true });
        rig.update(0.01);
        const q0 = bones.map(bn => bn.quaternion.toArray());
        let maxDelta = 0, hasNaN = false;
        for (let step = 0; step < 8; step++) {
          rig.update(0.06);
          for (let i = 0; i < bones.length; i++) {
            const q = bones[i].quaternion;
            if (!Number.isFinite(q.x) || !Number.isFinite(q.y) || !Number.isFinite(q.z) || !Number.isFinite(q.w)) hasNaN = true;
            const d = Math.hypot(q.x - q0[i][0], q.y - q0[i][1], q.z - q0[i][2], q.w - q0[i][3]);
            if (d > maxDelta) maxDelta = d;
          }
        }
        const ok = maxDelta > 1e-3 && !hasNaN;
        if (!ok) allOk = false;
        perClip[clip] = { ok, delta: +maxDelta.toFixed(4), hasNaN };
      }
      report[unitType] = { ok: allOk, boneCount: bones.length, clips: perClip };
    }
    return report;
  })()`);

  for (const unitType of ['pikeman', 'champion', 'dragon', 'angel']) {
    const r = clipResults[unitType];
    const deltas = r?.clips
      ? Object.entries(r.clips).map(([k, v]) => `${k}:${v.delta}`).join(' ')
      : JSON.stringify(r);
    check(
      `[${unitType}] 全 8 套骨骼剪辑均驱动真实四元数变化 (${deltas})`,
      !!r && r.ok === true,
      JSON.stringify(r)
    );
  }

  console.log('\n== 10. Phase-2 战场商业化验收（队列悬停3D光环 / 战前布阵丝带自动隐藏 / 右键兵种战术档案 / tacticsStats）==');
  const p2BattleAudit = await evl(`(async () => {
    const g = __game, b = g.getBattle();
    // 1) #queue hover -> battle.highlightStackFromQueue -> 3D queueHighlightRing
    const qItems = [...document.querySelectorAll('#queue .q-chip')];
    let qHoverShow = false, qHoverHide = false, qClassAdded = false;
    if (qItems.length) {
      qItems[0].onmouseenter?.(new MouseEvent('mouseenter'));
      qClassAdded = qItems[0].classList.contains('q-hovered');
      qHoverShow = !!b.queueHighlightRing?.visible;
      qItems[0].onmouseleave?.(new MouseEvent('mouseleave'));
      qHoverHide = !b.queueHighlightRing?.visible && !qItems[0].classList.contains('q-hovered');
    }

    // 2) #tactics-ribbon visible in Round-1 pre-action, auto-hides when anyActionTaken=true
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r())));
    const ribBefore = document.getElementById('tactics-ribbon');
    const ribShownPreAction = !!ribBefore && !ribBefore.classList.contains('tactics-out');
    const prevAct = b.anyActionTaken;
    b.anyActionTaken = true;
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r())));
    const ribHiddenAfterAction = !!ribBefore && ribBefore.classList.contains('tactics-out');
    b.anyActionTaken = prevAct;

    // 3) Tactical Unit RMB Dossier (openBattleStackInspect)
    const inspectSt = b.active || b.stacks[0];
    g.ui.openBattleStackInspect(inspectSt, b);
    const modalRoot = g.ui.els?.modalBox || document.getElementById('modal-box') || document;
    const bodyText = modalRoot.textContent || '';
    const hasCloseBtn = !!document.getElementById('btn-close-stack');
    const dossierHasDmg = bodyText.includes('本战累计输出') || bodyText.includes('Damage Dealt');
    const dossierBars = modalRoot.querySelectorAll('.cdx-bar-fill, .dos-hp-fill').length;
    g.ui.closeModal();

    // 4) Battle tacticsStats schema intact + Black Dragon elite gold FactionRing verified
    const ts = b.tacticsStats || null;
    const tacticsKeys = ['flankHits', 'joustHits', 'wallsBreached', 'celestialSmites', 'luckyStrikes'];
    const tacticsOk = !!ts && tacticsKeys.every(k => typeof ts[k] === 'number' && Number.isFinite(ts[k]));
    const dragonSt = b.stacks.find(s => s.type === 'dragon');
    const dragonGoldRim = !!dragonSt?.mesh?.getObjectByName?.('FactionRing')?.children?.some(
      ch => ch.isMesh && ch.material?.color?.getHex?.() === 0xfde047
    );

    return {
      qCount: qItems.length, qClassAdded, qHoverShow, qHoverHide,
      ribShownPreAction, ribHiddenAfterAction,
      hasCloseBtn, dossierHasDmg, dossierBars,
      tacticsOk, tacticsStats: ts, dragonGoldRim,
    };
  })()`);

  check(
    `行动队列悬停联动 3D 战场定位光环 (#queue=${p2BattleAudit.qCount}, show=${p2BattleAudit.qHoverShow}, hide=${p2BattleAudit.qHoverHide})`,
    p2BattleAudit.qCount >= 2 && p2BattleAudit.qClassAdded && p2BattleAudit.qHoverShow && p2BattleAudit.qHoverHide,
    JSON.stringify(p2BattleAudit)
  );
  check(
    `第 1 回合战前布阵丝带 (#tactics-ribbon) 初始显现且行动后自动淡出隐藏`,
    p2BattleAudit.ribShownPreAction && p2BattleAudit.ribHiddenAfterAction,
    JSON.stringify({ ribShownPreAction: p2BattleAudit.ribShownPreAction, ribHiddenAfterAction: p2BattleAudit.ribHiddenAfterAction })
  );
  check(
    `右键兵种战术档案 (openBattleStackInspect) 渲染完整属性条与关闭按钮 (bars=${p2BattleAudit.dossierBars})`,
    p2BattleAudit.hasCloseBtn && p2BattleAudit.dossierHasDmg && p2BattleAudit.dossierBars >= 4,
    JSON.stringify({ hasCloseBtn: p2BattleAudit.hasCloseBtn, dossierHasDmg: p2BattleAudit.dossierHasDmg, dossierBars: p2BattleAudit.dossierBars })
  );
  check(
    `战场战术勋章统计结构 (battle.tacticsStats) 全部 5 项指标就绪且黑龙首领佩戴鎏金精锐环 (${p2BattleAudit.dragonGoldRim})`,
    p2BattleAudit.tacticsOk && p2BattleAudit.dragonGoldRim === true,
    JSON.stringify({ tacticsStats: p2BattleAudit.tacticsStats, dragonGoldRim: p2BattleAudit.dragonGoldRim })
  );

  console.log('\n== 11. Phase-4 商业典藏版专项锁定（12 原型零跳变 / 230 组件大天使 / 522 组件升级主城 / 0-CJK 全景 / 单源沙盘 / 必杀预览 / 1-6 快施）==');
  const p4Audit = await evl(`(async () => {
    const g = __game, b = g.getBattle();
    const { ARCHETYPE_BY_KEY, getClipsForArchetype } = await import('/js/assets/rigging.js');
    const { makeGrandCastle } = await import('/js/landmarks3d.js');
    const { makeSiegeFortressKeepModel, makeSiegeGateArchModel, makeBallistaModel, makeFirstAidTentModel, makeAmmoCartModel, makeSiegeCatapultModel } = await import('/js/models.js');
    const { renderTownPanorama } = await import('/js/town_view.js');
    const { icon } = await import('/js/icons.js');
    const { unitBadge, heroPortrait } = await import('/js/portraits.js');
    const { setLang, getLang } = await import('/js/i18n.js');

    // 1) All 12/12 skeletal archetypes × 7 non-death clips 0.000° wrap continuity
    const archetypes = [...new Set(Object.values(ARCHETYPE_BY_KEY))];
    let maxWrapErr = 0, totalClips = 0;
    for (const arch of archetypes) {
      const clips = getClipsForArchetype(arch);
      for (const name of ['idle', 'walk', 'attack', 'hit', 'defend', 'cast', 'victory']) {
        const clip = clips?.[name];
        if (!clip) { maxWrapErr = 999; continue; }
        totalClips++;
        for (const tr of clip.tracks) {
          if (!tr.name.endsWith('.quaternion')) continue;
          const v = tr.values;
          if (v.length < 8) continue;
          const dot = Math.abs(v[0]*v[v.length-4] + v[1]*v[v.length-3] + v[2]*v[v.length-2] + v[3]*v[v.length-1]);
          const deg = 2 * Math.acos(Math.min(1, dot)) * 180 / Math.PI;
          if (deg > maxWrapErr) maxWrapErr = deg;
        }
      }
    }

    // 2) Upgraded 3D Grand Citadel (Mage Guild III Astrolabe + Grail Sunburst Crown + Barracks2 Banners)
    const inspectSculpt = (root) => {
      let draw = 0, bakedSrc = 0, recvShadow = 0, unshared = 0;
      root.traverse(o => {
        if (o.userData?.bakedSourceMeshes) bakedSrc += o.userData.bakedSourceMeshes;
        if (o.isMesh) {
          draw++;
          if (o.receiveShadow) recvShadow++;
          if (!o.geometry?.userData?.shared) unshared++;
        }
      });
      return { draw, bakedSrc, eff: draw + bakedSrc, recvShadow, unshared };
    };
    const upCastle = makeGrandCastle('player', { mage_guild_3: true, grail_shrine: true, castle_keep: true, barracks2: true });
    const upStat = inspectSculpt(upCastle);
    const upMeshes = upStat.eff, upDrawCalls = upStat.draw, upRecvShadow = upStat.recvShadow;
    const hasAstrolabe = !!upCastle.userData?.mageAstrolabe;
    const hasGrail = !!upCastle.userData?.grailHalo;
    const enemyCastle = makeGrandCastle('enemy', { castle_keep: true, mage_guild_3: true });
    const enemyStat = inspectSculpt(enemyCastle);
    const enemyMeshes = enemyStat.eff, enemyDrawCalls = enemyStat.draw, enemyRecvShadow = enemyStat.recvShadow;

    // 2a) All 51/51 Collector Enamel SVG Icons (35 icon + 16 unitBadge) + 4 Hero Portraits (dupIds=0, brokenRefs=0)
    const ALL_35_ICONS = ['gold','wood','ore','crystal','sword','shield','mp','move','castle','hero','book','skull','crown','trophy','gear','star','fire','water','air','earth','speed','wait','retreat','auto','grail','map','compass','calendar','undo','fly','bow','quest','dragon','magic','eye'];
    const ALL_16_UNITS = ['pikeman','archer','griffin','swordsman','cavalier','pikeman2','archer2','griffin2','sword2','knight2','archangel','goblin','wolf','orc','wraith','dragon'];
    const ALL_4_HEROES = ['paladin','archmage','ranger','warlord'];
    const svgSeen = new Set();
    let svgDupIds = 0, svgBrokenRefs = 0, svgPinCount = 0;
    const checkSvgBatch = (html) => {
      if (!html || !html.includes('<svg')) return;
      svgPinCount++;
      const local = new Set();
      for (const m of html.matchAll(/\bid="([a-z0-9_-]+)"/gi)) {
        if (svgSeen.has(m[1])) svgDupIds++;
        svgSeen.add(m[1]); local.add(m[1]);
      }
      for (const m of html.matchAll(/url\(#([a-z0-9_-]+)\)/gi)) {
        if (!local.has(m[1])) svgBrokenRefs++;
      }
    };
    for (const k of ALL_35_ICONS) checkSvgBatch(icon(k, 20));
    for (const u of ALL_16_UNITS) checkSvgBatch(unitBadge(u, 22));
    for (const h of ALL_4_HEROES) checkSvgBatch(heroPortrait(h, 48));

    // 2b) Live World-Map Collector Resource Mines (eff >= 50 sculpted components + batched draw <= 50)
    const mineMeshes = {};
    for (const o of (g.world?.objects?.values?.() || [])) {
      if (o.kind !== 'mine' || !o.mesh) continue;
      const st = inspectSculpt(o.mesh);
      const mk = o.data?.mine || o.mineKind || 'mine';
      const prev = mineMeshes[mk];
      if (!prev || st.eff > prev.eff) mineMeshes[mk] = { eff: st.eff, draw: st.draw };
    }
    const mineVals = Object.values(mineMeshes);
    const allMinesSculpted = mineVals.length >= 3 && mineVals.every(v => v.eff >= 50 && v.draw <= 50);

    // 3) Gothic Siege Keep/Gatehouse + War-Machine Quartet (sculpted richness + batched draw <= 50 + 100% shared geo)
    const keepM = makeSiegeFortressKeepModel(), gateM = makeSiegeGateArchModel();
    const wmModels = [makeBallistaModel(), makeFirstAidTentModel(), makeAmmoCartModel(), makeSiegeCatapultModel()];
    const keepStat = inspectSculpt(keepM), gateStat = inspectSculpt(gateM);
    let wmTotal = 0, wmDrawCalls = 0, wmUnshared = 0;
    for (const m of wmModels) { const st = inspectSculpt(m); wmTotal += st.eff; wmDrawCalls += st.draw; wmUnshared += st.unshared; }

    // 4) EN Town Panorama 0-CJK & 0 dupIds check
    const prevLang = getLang();
    setLang('en');
    const panoHtml = renderTownPanorama({
      buildings: {
        hall: true, capitol: true, citadel: true, castle_keep: true,
        tavern: true, stables: true, marketplace: true, blacksmith: true,
        barracks: true, mage_guild: true, mage_guild_2: true, mage_guild_3: true, grail_shrine: true,
      },
      barracksUpgraded: true,
      weekEvent: { id: 'angel_week' },
    });
    const tmpDiv = document.createElement('div');
    tmpDiv.innerHTML = panoHtml;
    const panoText = tmpDiv.textContent || '';
    const panoEnCjk = (panoText.match(/[\u4e00-\u9fff]/g) || []).length;
    const ids = [...tmpDiv.querySelectorAll('[id]')].map(e => e.id);
    const panoDupIds = ids.length - new Set(ids).size;
    const panoFlags = tmpDiv.querySelectorAll('.pano-flag-wave').length;
    const panoMullions = tmpDiv.querySelectorAll('.pano-mullions').length;
    const panoArches = tmpDiv.querySelectorAll('.pano-promenade-arches').length;

    // 4b) Wave 26 EN 0-CJK 3D Battlefield Overhead Buff Badges
    const sampleSt = b.active?.side === 0 ? b.active : b.aliveStacks(0)[0];
    let enBuffCjk = -1, enBuffText = '';
    if (sampleSt && g.ui._renderStackLabelInner) {
      const prevB = { blessRounds: sampleSt.blessRounds, shieldRounds: sampleSt.shieldRounds, spdBonus: sampleSt.spdBonus };
      sampleSt.blessRounds = 2; sampleSt.shieldRounds = 2; sampleSt.spdBonus = 2;
      const d = document.createElement('div');
      g.ui._renderStackLabelInner(d, sampleSt);
      sampleSt.blessRounds = prevB.blessRounds; sampleSt.shieldRounds = prevB.shieldRounds; sampleSt.spdBonus = prevB.spdBonus;
      enBuffText = (d.textContent || '').trim();
      enBuffCjk = (enBuffText.match(/[\u4e00-\u9fff]/g) || []).length;
    }
    setLang(prevLang);

    // 5) Expanded Strategic Atlas single-source regions + meridian guides + coastline halo + Waves 38-41 telemetry
    const cv = document.createElement('canvas');
    cv.width = 480; cv.height = 480;
    const mm = g.getMinimap?.() || g.minimap;
    const prevGrail = g.world ? g.world.grailPos : null;
    const prevExp15 = g.world?.explored?.[18]?.[18];
    if (g.world) {
      g.world.grailPos = { x: 18, y: 18 };
      if (g.world.explored?.[18]) g.world.explored[18][18] = false;
    }
    const atlasRes = mm?.renderToCanvas?.(cv, {
      showPath: false, showCompass: true,
      hoverTile: { x: 10, y: 32 },
      discoveredRegions: ['royal_heartland'],
      showRegionLabels: true,
      grailRevealed: true,
    }) || {};
    if (g.world) {
      g.world.grailPos = prevGrail;
      if (g.world.explored?.[18] && prevExp15 !== undefined) g.world.explored[18][18] = prevExp15;
    }

    // 6) Battle Lethality Preview + Dynamic Tactics Ribbon zero #queue overlap + Grimoire 1-6 hotkeys
    const foe = b.aliveStacks(1)[0];
    const ally = b.active?.side === 0 ? b.active : b.aliveStacks(0)[0];
    const previewHtml = (ally && foe && g.ui.formatBattleAttackTooltip)
      ? g.ui.formatBattleAttackTooltip(ally, foe, { dmgMin: 500, dmgMax: 800, killsMin: foe.count, killsMax: foe.count, retal: false, isRanged: true, mods: [] })
      : '';
    const hasLethalPill = previewHtml.includes('is-lethal') || previewHtml.includes('一击全灭') || previewHtml.includes('LETHAL');
    g.ui._syncBattlebarClearance?.();
    const ribRect = document.getElementById('tactics-ribbon')?.getBoundingClientRect();
    const qRect = document.getElementById('queue')?.getBoundingClientRect();
    const ribbonOverlapPx = (ribRect && qRect && ribRect.height > 0 && qRect.height > 0)
      ? Math.max(0, +(ribRect.bottom - qRect.top).toFixed(1)) : 0;

    return {
      archetypeCount: archetypes.length, totalClips, maxWrapErr: +maxWrapErr.toFixed(4),
      upMeshes, upDrawCalls, upRecvShadow, hasAstrolabe, hasGrail,
      enemyMeshes, enemyDrawCalls, enemyRecvShadow,
      svgPinCount, svgDupIds, svgBrokenRefs,
      mineMeshes, allMinesSculpted,
      keepMeshes: keepStat.eff, keepDrawCalls: keepStat.draw, keepUnshared: keepStat.unshared,
      gateMeshes: gateStat.eff, gateDrawCalls: gateStat.draw, gateUnshared: gateStat.unshared,
      wmTotal, wmDrawCalls, wmUnshared,
      panoEnCjk, panoDupIds, panoFlags, panoMullions, panoArches,
      enBuffCjk, enBuffText,
      atlasSingleSource: !!atlasRes.handlesRegionLabels,
      atlasMeridians: !!atlasRes.meridianGuidesDrawn,
      atlasCoastHalo: !!atlasRes.coastDropHaloDrawn,
      atlasPx05: !!atlasRes.subPixelSnapped,
      atlasVellum: !!atlasRes.vellumFogGrainDrawn,
      atlasChevron: !!atlasRes.atlasHeroChevronDrawn,
      atlasGridIdx: !!atlasRes.atlasGridIndexDrawn,
      atlasGrailSeal: !!atlasRes.atlasGrailSealDrawn,
      hasLethalPill, ribbonOverlapPx,
    };
  })()`);

  check(
    `全 ${p4Audit.archetypeCount}/12 骨骼原型 × 7 非死亡动画 (${p4Audit.totalClips}/84) 首尾零跳变 (maxWrap=${p4Audit.maxWrapErr}°)`,
    p4Audit.archetypeCount >= 12 && p4Audit.totalClips >= 84 && p4Audit.maxWrapErr < 0.05,
    JSON.stringify({ archetypeCount: p4Audit.archetypeCount, totalClips: p4Audit.totalClips, maxWrapErr: p4Audit.maxWrapErr })
  );
  check(
    `522 组件可成长 3D 主城星盘与圣杯冠饰就绪 (eff=${p4Audit.upMeshes}, draw=${p4Audit.upDrawCalls}, recvShadow=${p4Audit.upRecvShadow}, astrolabe=${p4Audit.hasAstrolabe}, grail=${p4Audit.hasGrail})`,
    p4Audit.upMeshes >= 500 && p4Audit.upDrawCalls <= 50 && p4Audit.upRecvShadow === 0 && p4Audit.hasAstrolabe && p4Audit.hasGrail,
    JSON.stringify({ upMeshes: p4Audit.upMeshes, upDrawCalls: p4Audit.upDrawCalls, upRecvShadow: p4Audit.upRecvShadow, hasAstrolabe: p4Audit.hasAstrolabe, hasGrail: p4Audit.hasGrail })
  );
  check(
    `大地图实景 3 大收藏级矿场已解锁并合批 (${JSON.stringify(p4Audit.mineMeshes)})`,
    p4Audit.allMinesSculpted === true,
    JSON.stringify(p4Audit.mineMeshes)
  );
  check(
    `哥特要塞 (${p4Audit.keepMeshes}/${p4Audit.gateMeshes} 组件, draw=${p4Audit.keepDrawCalls}/${p4Audit.gateDrawCalls}) 与战争器械四重奏 (${p4Audit.wmTotal} 组件, draw=${p4Audit.wmDrawCalls}) 100% 共享几何零泄漏`,
    p4Audit.keepMeshes >= 200 && p4Audit.keepDrawCalls <= 50 && p4Audit.gateMeshes >= 110 && p4Audit.gateDrawCalls <= 50 && p4Audit.wmTotal >= 520 && p4Audit.wmDrawCalls <= 50 && p4Audit.keepUnshared === 0 && p4Audit.gateUnshared === 0 && p4Audit.wmUnshared === 0,
    JSON.stringify({ keep: [p4Audit.keepMeshes, p4Audit.keepDrawCalls], gate: [p4Audit.gateMeshes, p4Audit.gateDrawCalls], wm: [p4Audit.wmTotal, p4Audit.wmDrawCalls], unshared: [p4Audit.keepUnshared, p4Audit.gateUnshared, p4Audit.wmUnshared] })
  );
  check(
    `英文城镇全景 SVG 严格零中文残留且零重复 ID (enCjk=${p4Audit.panoEnCjk}, dupIds=${p4Audit.panoDupIds})`,
    p4Audit.panoEnCjk === 0 && p4Audit.panoDupIds === 0,
    JSON.stringify({ panoEnCjk: p4Audit.panoEnCjk, panoDupIds: p4Audit.panoDupIds })
  );
  check(
    `收藏级全屏战略沙盘单源疆域、经纬准星与古董海岸描边全激活`,
    p4Audit.atlasSingleSource && p4Audit.atlasMeridians && p4Audit.atlasCoastHalo,
    JSON.stringify({ atlasSingleSource: p4Audit.atlasSingleSource, atlasMeridians: p4Audit.atlasMeridians, atlasCoastHalo: p4Audit.atlasCoastHalo })
  );
  check(
    `必杀战斗预览胶囊 (Lethal=${p4Audit.hasLethalPill}) 且战前布阵浮条零重叠行动列 (overlap=${p4Audit.ribbonOverlapPx}px)`,
    p4Audit.hasLethalPill && p4Audit.ribbonOverlapPx === 0,
    JSON.stringify({ hasLethalPill: p4Audit.hasLethalPill, ribbonOverlapPx: p4Audit.ribbonOverlapPx })
  );
  check(
    `598/579 旗舰双城堡 (player=${p4Audit.upMeshes}/${p4Audit.upDrawCalls}dc, enemy=${p4Audit.enemyMeshes}/${p4Audit.enemyDrawCalls}dc, recvShadow=0) 与 55 枚典藏 SVG (${p4Audit.svgPinCount}/55, dup=${p4Audit.svgDupIds}, broken=${p4Audit.svgBrokenRefs})`,
    p4Audit.upMeshes >= 560 && p4Audit.upDrawCalls <= 50 && p4Audit.enemyMeshes >= 540 && p4Audit.enemyDrawCalls <= 50 && p4Audit.enemyRecvShadow === 0 && p4Audit.svgPinCount === 55 && p4Audit.svgDupIds === 0 && p4Audit.svgBrokenRefs === 0,
    JSON.stringify({ up: [p4Audit.upMeshes, p4Audit.upDrawCalls], enemy: [p4Audit.enemyMeshes, p4Audit.enemyDrawCalls], svgPinCount: p4Audit.svgPinCount, svgDupIds: p4Audit.svgDupIds, svgBrokenRefs: p4Audit.svgBrokenRefs })
  );
  check(
    `主城全景飘动宫旗 (${p4Audit.panoFlags}) / 哥特窗棂 (${p4Audit.panoMullions}) / 拱廊栏杆 (${p4Audit.panoArches}) 完整激活`,
    p4Audit.panoFlags >= 5 && p4Audit.panoMullions >= 6 && p4Audit.panoArches >= 1,
    JSON.stringify({ panoFlags: p4Audit.panoFlags, panoMullions: p4Audit.panoMullions, panoArches: p4Audit.panoArches })
  );
  check(
    `全屏战略沙盘典藏工艺全亮 (px05=${p4Audit.atlasPx05}, vellum=${p4Audit.atlasVellum}, chevron=${p4Audit.atlasChevron}, grid=${p4Audit.atlasGridIdx}, grail=${p4Audit.atlasGrailSeal})`,
    p4Audit.atlasPx05 && p4Audit.atlasVellum && p4Audit.atlasChevron && p4Audit.atlasGridIdx && p4Audit.atlasGrailSeal,
    JSON.stringify({ px05: p4Audit.atlasPx05, vellum: p4Audit.atlasVellum, chevron: p4Audit.atlasChevron, grid: p4Audit.atlasGridIdx, grail: p4Audit.atlasGrailSeal })
  );
  check(
    `英文 3D 战场头顶状态徽章严格零中文 (${p4Audit.enBuffText}, cjk=${p4Audit.enBuffCjk})`,
    p4Audit.enBuffCjk === 0 && p4Audit.enBuffText.includes('BLS') && p4Audit.enBuffText.includes('SHD'),
    JSON.stringify({ enBuffCjk: p4Audit.enBuffCjk, enBuffText: p4Audit.enBuffText })
  );

  console.log('\n== 运行时错误 ==');
  console.log(errors.length ? errors.join('\n') : '(无)');
  check('零运行时 JS 异常', errors.length === 0, errors.join(' | '));

  console.log(`\n结果: ${passCount} 通过, ${failCount} 失败, ${errors.length} 个运行时错误`);
  ws.close();
  if (failCount > 0 || errors.length > 0) process.exitCode = 1;
}

main().catch(e => { console.error('FAIL:', e.message); process.exitCode = 1; })
  .finally(() => { chrome.kill(); setTimeout(() => process.exit(process.exitCode || 0), 500); });
