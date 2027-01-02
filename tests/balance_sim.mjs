// ================= Steam 级数值平衡自动化蒙特卡洛仿真器 =================
// 导入游戏真实 config / difficulty / content 数值，校验兵种性价比、4 英雄职业均衡性、3 档难度单调性与 Boss 战 / 攻城战曲线
import { pathToFileURL } from 'node:url';
import { UNITS, RECRUITABLE, RECRUITABLE2 } from '../js/config.js';
import { DIFFICULTIES, setDifficulty, getDifficultyKey, damageCoef } from '../js/difficulty.js';
import { HERO_CLASSES } from '../js/content.js';

export function createRng(seed = 673) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function effectiveGoldCost(cost = {}) {
  return (cost.gold || 0) + (cost.wood || 0) * 140 + (cost.ore || 0) * 140;
}

function unitMetrics(key) {
  const u = UNITS[key];
  const avgDmg = (u.dmg[0] + u.dmg[1]) / 2;
  const effCost = effectiveGoldCost(u.cost);
  const specialMult =
    (key === 'archer2' ? 1.85 : 1) *
    (key === 'swordsman2' ? 1.75 : 1) *
    (key === 'griffin2' ? 1.25 : 1) *
    (key === 'griffin' ? 1.12 : 1) *
    (u.shots ? 1.22 : 1) *
    (u.fly ? 1.12 : 1) *
    ((key === 'champion' || key === 'champion2') ? 1.18 : 1);
  const power = (u.hp * 0.65 + avgDmg * 2.2 + u.atk * 2.0 + u.def * 1.6) * specialMult;
  return {
    key, name: u.name, effCost,
    hpPer100g: effCost ? +(u.hp / effCost * 100).toFixed(2) : 0,
    dmgPer100g: effCost ? +(avgDmg / effCost * 100).toFixed(2) : 0,
    powerPer100g: effCost ? +(power / effCost * 100).toFixed(2) : 0,
  };
}

export function simBattle(playerArmy, enemyArmy, heroA, heroD, diffKey, clsId = 'paladin', rng = Math.random) {
  setDifficulty(diffKey);
  const cls = HERO_CLASSES[clsId] || HERO_CLASSES.paladin;
  const enemyStats = heroD || { atk: 0, def: 0 };
  const mk = (list, side) => list.map((a, i) => {
    const t = UNITS[a.type];
    return {
      id: side * 100 + i, side, type: a.type, t,
      count: a.count, maxCount: a.count, topHP: t.hp, alive: true,
      shotsLeft: t.shots || 0,
      maxRetal: a.type === 'griffin2' ? 99 : (a.type === 'griffin' ? 2 : 1),
      retal: 1,
    };
  });
  const stacks = [...mk(playerArmy, 0), ...mk(enemyArmy, 1)];
  const alive = side => stacks.filter(s => s.alive && (side === undefined || s.side === side));

  for (let round = 1; round <= 40; round++) {
    if (!alive(0).length || !alive(1).length) break;
    const order = alive().sort((a, b) => b.t.spd - a.t.spd || a.side - b.side);
    for (const s of order) s.retal = s.maxRetal;
    for (const att of order) {
      if (!att.alive) continue;
      const foes = alive(att.side === 0 ? 1 : 0);
      if (!foes.length) break;
      foes.sort((a, b) => (b.t.dmg[1] * b.count) - (a.t.dmg[1] * a.count));
      const def = foes[0];
      const shoot = !!(att.t.shots && att.shotsLeft > 0);
      const strikes = (shoot && att.type === 'archer2') || (!shoot && (att.type === 'swordsman2' || att.type === 'wolf')) ? 2 : 1;
      for (let si = 0; si < strikes && att.alive && def.alive; si++) {
        if (shoot) att.shotsLeft--;
        const hA = att.side === 0 ? heroA : enemyStats;
        const hD = def.side === 0 ? heroA : enemyStats;
        let A = att.t.atk + hA.atk, D = def.t.def + hD.def;
        if (att.side === 0 && cls.unitBonus?.types.includes(att.type) && cls.unitBonus.atk) A += cls.unitBonus.atk;
        if (def.side === 0 && cls.unitBonus?.types.includes(def.type) && cls.unitBonus.def) D += cls.unitBonus.def;
        const C = damageCoef(att.side);
        let mult = A >= D
          ? 1 + C.atkFactor * Math.min(A - D, C.atkCap)
          : Math.max(C.minMult, 1 - C.defFactor * Math.min(D - A, C.defCap));
        if (att.side === 0 && cls.unitBonus?.types.includes(att.type) && cls.unitBonus.dmgMult) mult *= cls.unitBonus.dmgMult;
        if (shoot && (def.type === 'swordsman' || def.type === 'swordsman2')) mult *= (def.type === 'swordsman2' ? 0.75 : 0.80);
        if (!shoot && (att.type === 'champion' || att.type === 'champion2') && round === 1) mult *= 1.24;
        const dmgRoll = att.t.dmg[0] + Math.floor(rng() * (att.t.dmg[1] - att.t.dmg[0] + 1));
        const dmg = Math.max(1, Math.round(dmgRoll * att.count * mult));
        const pool = (def.count - 1) * def.t.hp + def.topHP - dmg;
        if (pool <= 0) { def.count = 0; def.alive = false; }
        else { def.count = Math.ceil(pool / def.t.hp); def.topHP = pool - (def.count - 1) * def.t.hp; }
        if (!shoot && si === 0 && def.alive && def.retal > 0) {
          def.retal--;
          const rDmg = Math.max(1, Math.round(((def.t.dmg[0] + def.t.dmg[1]) / 2) * def.count * 0.9));
          const p2 = (att.count - 1) * att.t.hp + att.topHP - rDmg;
          if (p2 <= 0) { att.count = 0; att.alive = false; }
          else { att.count = Math.ceil(p2 / att.t.hp); att.topHP = p2 - (att.count - 1) * att.t.hp; }
        }
      }
    }
  }
  const win = alive(0).length > 0 && alive(1).length === 0;
  const remRatio = alive(0).reduce((s, a) => s + a.count, 0) / Math.max(1, playerArmy.reduce((s, a) => s + a.count, 0));
  return { win, remRatio };
}

const MONOTONICITY_SPECS = [
  ['castleIncome', -1],
  ['moveMax', -1],
  ['monsterScale', 1],
  ['bossScale', 1],
  ['playerDamageAtkFactor', -1],
  ['enemyDamageAtkFactor', 1],
  ['enemyChaseRange', 1],
  ['enemyStepsPerDay', 1],
  ['enemyReinforceInterval', -1],
  ['enemyMaxHeroes', 1],
  ['enemyGhostDay', -1],
  ['enemyDragonDay', -1],
];

const FULL_ARMY = [
  { type: 'pikeman2', count: 48 },
  { type: 'archer2', count: 26 },
  { type: 'griffin2', count: 12 },
  { type: 'swordsman2', count: 16 },
  { type: 'champion2', count: 4 },
];

const CRITICAL_ARMY = [
  { type: 'pikeman2', count: 12 },
  { type: 'archer2', count: 7 },
  { type: 'griffin2', count: 3 },
  { type: 'swordsman2', count: 4 },
  { type: 'champion2', count: 1 },
];

function runScenarioSuite(playerArmy, makeEnemyArmy, heroD, trials, rng) {
  const classIds = Object.keys(HERO_CLASSES);
  const byDiff = {};
  for (const dk of ['easy', 'normal', 'hard']) {
    const enemyArmy = makeEnemyArmy(dk);
    const classes = {};
    let winTotal = 0;
    let remWinSum = 0;
    let remAllSum = 0;
    let totalTrials = 0;
    for (const clsId of classIds) {
      const cls = HERO_CLASSES[clsId];
      let wins = 0;
      let clsRemWinSum = 0;
      let clsRemAllSum = 0;
      for (let i = 0; i < trials; i++) {
        const r = simBattle(
          playerArmy,
          enemyArmy,
          { atk: 5 + (cls.bonus.atk || 0), def: 5 + (cls.bonus.def || 0) },
          heroD,
          dk,
          clsId,
          rng
        );
        if (r.win) {
          wins++;
          clsRemWinSum += r.remRatio;
        }
        clsRemAllSum += r.remRatio;
      }
      classes[clsId] = {
        winRate: wins / trials,
        survRate: wins ? clsRemWinSum / wins : 0,
        allSurvRate: clsRemAllSum / trials,
      };
      winTotal += wins;
      remWinSum += clsRemWinSum;
      remAllSum += clsRemAllSum;
      totalTrials += trials;
    }
    byDiff[dk] = {
      enemyArmy,
      classes,
      avgWin: totalTrials ? winTotal / totalTrials : 0,
      avgSurv: winTotal ? remWinSum / winTotal : 0,
      avgAllSurv: totalTrials ? remAllSum / totalTrials : 0,
    };
  }
  return byDiff;
}

function fmtSuiteRow(dk, stats) {
  const parts = Object.entries(stats.classes).map(([clsId, c]) => (
    `${clsId}:${(c.winRate * 100).toFixed(1)}%(存${(c.survRate * 100).toFixed(1)}%)`
  ));
  return `  [${dk.padEnd(6)}] ${parts.join(' | ')} | 均值:胜${(stats.avgWin * 100).toFixed(1)}%/存${(stats.avgSurv * 100).toFixed(1)}%`;
}

export function runBalanceSim({ seed = 673, trials = 500, log = true } = {}) {
  const prevDiff = getDifficultyKey();
  const rng = createRng(seed);
  const failures = [];
  const print = (line) => { if (log) console.log(line); };

  try {
    print('=== 1. 兵种性价比审计（基础 & 精锐）===');
    for (const k of [...RECRUITABLE, ...RECRUITABLE2]) {
      const m = unitMetrics(k);
      print(`  ${m.name.padEnd(6)} | 折合金币:${String(m.effCost).padStart(4)} | 血/100金:${String(m.hpPer100g).padStart(5)} | 伤/100金:${String(m.dmgPer100g).padStart(4)} | 综合战力/100金:${String(m.powerPer100g).padStart(6)}`);
    }

    print('\n=== 2. 难度单调性校验（Easy -> Normal -> Hard，共 12 项）===');
    const monoResults = {};
    for (const [k, dir] of MONOTONICITY_SPECS) {
      const e = DIFFICULTIES.easy[k];
      const n = DIFFICULTIES.normal[k];
      const h = DIFFICULTIES.hard[k];
      const ok = dir > 0 ? (e <= n && n <= h) : (e >= n && n >= h);
      monoResults[k] = { ok, easy: e, normal: n, hard: h };
      if (!ok) failures.push(`难度单调性失败: ${k} (easy=${e}, normal=${n}, hard=${h}, dir=${dir > 0 ? '+1' : '-1'})`);
      print(`  ${ok ? '✔' : '✘'} ${k}: easy=${e} | normal=${n} | hard=${h}`);
    }

    const bsFor = (dk) => (n) => Math.max(1, Math.round(n * DIFFICULTIES[dk].bossScale));
    const dragonLair = (dk) => {
      const bs = bsFor(dk);
      return [
        { type: 'dragon', count: bs(2) },
        { type: 'ghost', count: bs(10) },
        { type: 'orc', count: bs(15) },
      ];
    };
    const enemyCastle = (dk) => {
      const bs = bsFor(dk);
      return [
        { type: 'orc', count: bs(12) },
        { type: 'skeleton', count: bs(18) },
        { type: 'wolf', count: bs(10) },
        { type: 'ghost', count: bs(6) },
      ];
    };

    print(`\n=== 3. 黑龙巢穴（成型军团 [48,26,12,16,4] | heroD=0/0 | seed=${seed} | 每档×每职业 ${trials} 场）===`);
    const full = runScenarioSuite(FULL_ARMY, dragonLair, { atk: 0, def: 0 }, trials, rng);
    for (const dk of ['easy', 'normal', 'hard']) print(fmtSuiteRow(dk, full[dk]));

    print(`\n=== 4. 黑龙巢穴（临界军团 [12,7,3,4,1] | heroD=0/0 | seed=${seed} | 每档×每职业 ${trials} 场）===`);
    const critical = runScenarioSuite(CRITICAL_ARMY, dragonLair, { atk: 0, def: 0 }, trials, rng);
    for (const dk of ['easy', 'normal', 'hard']) print(fmtSuiteRow(dk, critical[dk]));

    print(`\n=== 5. 敌方城堡攻城（成型军团 [48,26,12,16,4] | heroD=3/3 | seed=${seed} | 每档×每职业 ${trials} 场）===`);
    const castle = runScenarioSuite(FULL_ARMY, enemyCastle, { atk: 3, def: 3 }, trials, rng);
    for (const dk of ['easy', 'normal', 'hard']) print(fmtSuiteRow(dk, castle[dk]));

    print('\n=== 6. 平衡性断言 ===');
    const assertCheck = (ok, msg) => {
      print(`  ${ok ? '✔' : '✘'} ${msg}`);
      if (!ok) failures.push(msg);
    };

    assertCheck(Object.values(monoResults).every(r => r.ok), '全部 12 项难度单调性检查通过');
    for (const dk of ['easy', 'normal', 'hard']) {
      assertCheck(
        full[dk].avgWin >= 0.95,
        `成型军团 ${dk} 平均胜率 >= 95% (实测 ${(full[dk].avgWin * 100).toFixed(2)}%)`
      );
    }
    assertCheck(
      full.easy.avgSurv > full.normal.avgSurv && full.normal.avgSurv > full.hard.avgSurv,
      `成型军团平均存活率严格递减 easy > normal > hard (实测 ${(full.easy.avgSurv * 100).toFixed(2)}% > ${(full.normal.avgSurv * 100).toFixed(2)}% > ${(full.hard.avgSurv * 100).toFixed(2)}%)`
    );

    assertCheck(
      critical.easy.avgWin >= 0.95,
      `临界军团 easy 平均胜率 >= 95% (实测 ${(critical.easy.avgWin * 100).toFixed(2)}%)`
    );
    assertCheck(
      critical.normal.avgWin >= 0.60 && critical.normal.avgWin <= 0.90,
      `临界军团 normal 平均胜率 ∈ [60%, 90%] (实测 ${(critical.normal.avgWin * 100).toFixed(2)}%)`
    );
    assertCheck(
      critical.hard.avgWin <= 0.10,
      `临界军团 hard 平均胜率 <= 10% (实测 ${(critical.hard.avgWin * 100).toFixed(2)}%)`
    );

    const castleValid = ['easy', 'normal', 'hard'].every(dk => (
      Number.isFinite(castle[dk].avgWin) &&
      Number.isFinite(castle[dk].avgSurv) &&
      castle[dk].avgWin >= 0 && castle[dk].avgWin <= 1 &&
      castle[dk].avgSurv >= 0 && castle[dk].avgSurv <= 1
    ));
    assertCheck(
      castleValid,
      `敌方城堡攻城基准 (heroD=3/3) 胜率与存活率均有限 (easy=${(castle.easy.avgWin * 100).toFixed(1)}%/${(castle.easy.avgSurv * 100).toFixed(1)}%, normal=${(castle.normal.avgWin * 100).toFixed(1)}%/${(castle.normal.avgSurv * 100).toFixed(1)}%, hard=${(castle.hard.avgWin * 100).toFixed(1)}%/${(castle.hard.avgSurv * 100).toFixed(1)}%)`
    );

    return {
      ok: failures.length === 0,
      seed,
      trials,
      monoResults,
      full,
      critical,
      castle,
      failures,
    };
  } finally {
    setDifficulty(prevDiff);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = runBalanceSim({ seed: 673, trials: 500, log: true });
  if (!result.ok) {
    console.error(`\n✘ 平衡性仿真断言失败（共 ${result.failures.length} 项）`);
    for (const f of result.failures) console.error(`  ✘ ${f}`);
    process.exit(1);
  }
}
