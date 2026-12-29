// 第 11 轮：GPU 骨骼绑定（SkinnedMesh + AnimationMixer）、雕塑级圣殿天使、战前战术布阵与夹击包抄回归测试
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

function optionalCheck(name, cond, extra = '') {
  if (cond) console.log(`  ✔ [可选/待合入] ${name}`);
  else console.log(`  ℹ [可选/待合入] ${name} ${extra}`);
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
    const inspect = (mesh) => {
      if (!mesh) return null;
      let skinnedCount = 0, maxSkelBones = 0, hasSkinAttrs = false;
      mesh.traverse(o => {
        if (o.isSkinnedMesh) {
          skinnedCount++;
          const bl = o.skeleton?.bones?.length || 0;
          if (bl > maxSkelBones) maxSkelBones = bl;
          if (o.geometry?.attributes?.skinIndex && o.geometry?.attributes?.skinWeight) hasSkinAttrs = true;
        }
      });
      return {
        hasSkeleton: mesh.userData?.hasSkeleton === true,
        boneCount: mesh.userData?.boneCount || 0,
        skinnedCount,
        maxSkelBones,
        hasSkinAttrs,
        hasRig: !!mesh.userData?.rig,
      };
    };
    return inspect(__game.world.heroMesh);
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

  console.log('\n== 2. 战场单位（GLB + 雕塑级圣殿天使）GPU 骨骼与材质绑定 ==');
  await evl(`(() => {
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
        type: st.type,
        side: st.side,
        hasSkeleton: st.mesh?.userData?.hasSkeleton === true,
        boneCount: st.mesh?.userData?.boneCount || 0,
        skinnedCount,
        boneNodes,
        hasRig: !!st.mesh?.userData?.rig,
      });
    }
    let heroSkinned = 0;
    b.playerHeroVisual?.mesh?.traverse(o => { if (o.isSkinnedMesh) heroSkinned++; });
    return {
      stacks: out,
      heroPedestal: {
        exists: !!b.playerHeroVisual?.mesh,
        hasSkeleton: b.playerHeroVisual?.mesh?.userData?.hasSkeleton === true,
        boneCount: b.playerHeroVisual?.mesh?.userData?.boneCount || 0,
        heroSkinned,
      },
      particleTex: !!b.particles?.points?.material?.map?.isTexture,
      hexTex: !!b.hexInst?.material?.map?.isTexture,
    };
  })()`);

  const requiredGlbTypes = ['pikeman', 'archer', 'griffin', 'champion', 'dragon'];
  for (const t of requiredGlbTypes) {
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
    `战场软粒子贴图与六角格微浮雕贴图均已绑定`,
    stackAudit.particleTex && stackAudit.hexTex,
    `particleTex=${stackAudit.particleTex}, hexTex=${stackAudit.hexTex}`
  );

  console.log('\n== 3. 英雄指挥高台施法动画 (_heroCastAura) ==');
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
    return { ok: stateAfter === 'cast' && maxDelta > 1e-3 && !hasNaN, stateAfter, maxDelta: +maxDelta.toFixed(4), hasNaN, boneCount: bones.length };
  })()`);
  check(
    `英雄高台 _heroCastAura(0) 触发骨骼 cast 动画且骨骼四元数真实驱动 (Δ=${castAudit.maxDelta})`,
    castAudit.ok,
    JSON.stringify(castAudit)
  );

  console.log('\n== 4. 第 1 回合战前战术布阵（点击互换 + 0-1 列空位调位） ==');
  const tacticsAudit = await evl(`(() => {
    const b = __game.getBattle();
    const allies = b.aliveStacks(0);
    if (allies.length < 2) return { ok: false, reason: 'too_few_allies' };
    const preRound = b.round;
    const preAct = b.anyActionTaken;
    const a = allies[0], c = allies[1];
    const a0 = [a.col, a.row], c0 = [c.col, c.row];

    // 1) 点击两支友军互换站位
    b.onStackClick(a);
    const selectedOk = b.tacticsSelected === a;
    b.onStackClick(c);
    const swappedOk = a.col === c0[0] && a.row === c0[1] && c.col === a0[0] && c.row === a0[1];
    const noActionAfterSwap = b.anyActionTaken === false && b.tacticsSelected === null;

    // 2) 选中友军后点击 0-1 列空位自由调位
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

  console.log('\n== 5. 战术夹击包抄 (+12%) 伤害预览审计 ==');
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
    // 把敌军放在内部偶数列 (6, 4)，友军 helper 置于东侧 (7, 4)，攻击者置于对侧 (5, 3)（180° 夹角）
    def.col = 6; def.row = 4;
    helper.col = 7; helper.row = 4;
    att.col = 5; att.row = 3;
    const directPrev = b.previewDamage(att, def);

    // 测试第 4 参数 overrideNode 远距预判夹击
    att.col = 0; att.row = 4;
    const overridePrev = b.previewDamage(att, def, 2, { c: 5, r: 3 });

    // 移走侧翼友军对比无夹击伤害
    helper.col = 0; helper.row = 0;
    const noFlankPrev = b.previewDamage(att, def, 2, { c: 5, r: 3 });

    for (const [st, c, r] of bak) { st.col = c; st.row = r; }

    return {
      ok: directPrev.notes.includes('夹击包抄+12%')
        && overridePrev.notes.includes('夹击包抄+12%')
        && !noFlankPrev.notes.includes('夹击包抄+12%')
        && overridePrev.max > noFlankPrev.max,
      directNotes: directPrev.notes,
      overrideNotes: overridePrev.notes,
      noFlankNotes: noFlankPrev.notes,
      flankMax: overridePrev.max,
      noFlankMax: noFlankPrev.max,
    };
  })()`);
  check(
    `两侧友军包抄触发【夹击包抄+12%】且 overrideNode 预判增伤生效 (${flankAudit.noFlankMax} -> ${flankAudit.flankMax})`,
    flankAudit.ok,
    JSON.stringify(flankAudit)
  );

  console.log('\n== 6. AnimationMixer 全 8 套骨骼动作（idle/walk/attack/hit/defend/cast/victory/death）实时驱动验证 ==');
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

  console.log('\n== 7. 大地图警戒圈与方向箭头可选探针（待 @map-craft / @combat-ux 合入后锁定） ==');
  const mapPolishProbe = await evl(`(() => {
    const b = __game.getBattle();
    const hasCameraPunchHook = typeof b?.onCameraPunch === 'function';
    if (b) b.dispose();
    const w = __game.world;
    const hasGuardZoneMesh = !!w?._guardZoneMesh;
    const hasSparkleFn = typeof w?.spawnTileSparkle === 'function';
    const dotType = w?.pathDots?.[0]?.geometry?.type || '';
    const isArrowChevron = /Cone|Extrude|Buffer/i.test(dotType) && dotType !== 'OctahedronGeometry';
    let ambushFieldSeen = false;
    const mob = [...(w?.objects?.values() || [])].find(o => o.kind === 'monster' && !o.data.boss);
    if (mob && typeof w.hoverTile === 'function') {
      w.hoverTile(mob.x, mob.y);
      ambushFieldSeen = !!(w._guardZoneMesh?.visible) || (w.lastHoverPath && 'ambush' in w.lastHoverPath);
      w.hidePath?.();
    }
    return { hasGuardZoneMesh, hasSparkleFn, dotType, isArrowChevron, ambushFieldSeen, hasCameraPunchHook };
  })()`);
  optionalCheck('大地图 3x3 警戒圈网格 (_guardZoneMesh)', mapPolishProbe.hasGuardZoneMesh, `(当前未合入)`);
  optionalCheck(`大地图 3D 方向箭头路径点 (geo=${mapPolishProbe.dotType})`, mapPolishProbe.isArrowChevron, `(当前为 ${mapPolishProbe.dotType})`);
  optionalCheck('大地图警戒圈悬停/埋伏预警 (ambush / _guardZoneMesh.visible)', mapPolishProbe.ambushFieldSeen, `(待 @map-craft 合入)`);
  optionalCheck('大地图采集星辉特效 (spawnTileSparkle)', mapPolishProbe.hasSparkleFn, `(待 @map-craft 合入)`);
  optionalCheck('战场镜头微震回调 (onCameraPunch)', mapPolishProbe.hasCameraPunchHook, `(待 @combat-ux 合入)`);

  console.log('\n== 运行时错误 ==');
  console.log(errors.length ? errors.join('\n') : '(无)');
  check('零运行时 JS 异常', errors.length === 0, errors.join(' | '));

  console.log(`\n结果: ${passCount} 通过, ${failCount} 失败, ${errors.length} 个运行时错误`);
  ws.close();
  if (failCount > 0 || errors.length > 0) process.exitCode = 1;
}

main().catch(e => { console.error('FAIL:', e.message); process.exitCode = 1; })
  .finally(() => { chrome.kill(); setTimeout(() => process.exit(process.exitCode || 0), 500); });
