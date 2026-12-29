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
      const beforeVis = weeklyLm.mesh.userData.readyRing.visible === true;
      w.markLandmarkVisited(weeklyLm);
      const afterVisitHidden = weeklyLm.mesh.userData.readyRing.visible === false;
      w.onNewWeek(1);
      const afterWeekRestored = weeklyLm.mesh.userData.readyRing.visible === true;
      readyRingCycleOk = beforeVis && afterVisitHidden && afterWeekRestored;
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

  console.log('\n== 3. 攻城战护城河着色器 + 持久地痕 + 英雄奥术弹道验证 ==');
  await evl(`(() => {
    __game.state.hero.army = [
      { type: 'angel', count: 3 },
      { type: 'champion', count: 6 },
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
    return {
      hasMoatMat, moatHexCount, hasDecalFn, hasBoltFn,
      decalAdded: rootChildrenAfterDecal >= rootChildrenBefore + 2,
      boltAdded: rootChildrenAfterBolt >= rootChildrenAfterDecal + 1,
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
    while (b.time < t2 + 0.45 && Date.now() - w0 < 6000) {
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

  console.log('\n== 运行时错误 ==');
  console.log(errors.length ? errors.join('\n') : '(无)');
  check('零运行时 JS 异常', errors.length === 0, errors.join(' | '));

  console.log(`\n结果: ${passCount} 通过, ${failCount} 失败, ${errors.length} 个运行时错误`);
  ws.close();
  if (failCount > 0 || errors.length > 0) process.exitCode = 1;
}

main().catch(e => { console.error('FAIL:', e.message); process.exitCode = 1; })
  .finally(() => { chrome.kill(); setTimeout(() => process.exit(process.exitCode || 0), 500); });
