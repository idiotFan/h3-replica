// ================= Steam 级数值平衡自动化蒙特卡洛仿真器 =================
// 导入游戏真实 config / difficulty / content 数值，校验兵种性价比、4 英雄职业均衡性、3 档难度单调性与 Boss 战曲线
import { UNITS, RECRUITABLE, RECRUITABLE2 } from '../js/config.js';
import { DIFFICULTIES, setDifficulty, DIFF, damageCoef } from '../js/difficulty.js';
import { HERO_CLASSES } from '../js/content.js';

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

function simBattle(playerArmy, enemyArmy, heroA, heroD, diffKey, clsId = 'paladin') {
  setDifficulty(diffKey);
  const cls = HERO_CLASSES[clsId] || HERO_CLASSES.paladin;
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
        const hA = att.side === 0 ? heroA : { atk: 3, def: 3 };
        const hD = def.side === 0 ? heroA : { atk: 3, def: 3 };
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
        const dmgRoll = att.t.dmg[0] + Math.random() * (att.t.dmg[1] - att.t.dmg[0]);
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

console.log('=== 1. 兵种性价比审计（基础 & 精锐）===');
for (const k of [...RECRUITABLE, ...RECRUITABLE2]) {
  const m = unitMetrics(k);
  console.log(`  ${m.name.padEnd(6)} | 折合金币:${String(m.effCost).padStart(4)} | 血/100金:${String(m.hpPer100g).padStart(5)} | 伤/100金:${String(m.dmgPer100g).padStart(4)} | 综合战力/100金:${String(m.powerPer100g).padStart(6)}`);
}

console.log('\n=== 2. 难度单调性校验（Easy -> Normal -> Hard）===');
let monoOk = true;
for (const [k, dir] of [['castleIncome', -1], ['moveMax', -1], ['monsterScale', 1], ['bossScale', 1], ['playerDamageAtkFactor', -1], ['enemyDamageAtkFactor', 1]]) {
  const e = DIFFICULTIES.easy[k], n = DIFFICULTIES.normal[k], h = DIFFICULTIES.hard[k];
  const ok = dir > 0 ? (e <= n && n <= h) : (e >= n && n >= h);
  if (!ok) monoOk = false;
  console.log(`  ${ok ? '✔' : '✘'} ${k}: easy=${e} | normal=${n} | hard=${h}`);
}

console.log('\n=== 3. 黑龙 Boss 战蒙特卡洛胜率仿真（中期成型军团 vs 难度档位 × 4 职业，各 120 场）===');
const midLateArmy = [
  { type: 'pikeman2', count: 48 },
  { type: 'archer2', count: 26 },
  { type: 'griffin2', count: 12 },
  { type: 'swordsman2', count: 16 },
  { type: 'champion2', count: 4 },
];
for (const dk of ['easy', 'normal', 'hard']) {
  const bs = DIFFICULTIES[dk].bossScale;
  const bossArmy = [
    { type: 'dragon', count: Math.max(1, Math.round(2 * bs)) },
    { type: 'ghost', count: Math.round(10 * bs) },
    { type: 'orc', count: Math.round(15 * bs) },
  ];
  const row = [];
  for (const clsId of Object.keys(HERO_CLASSES)) {
    const cls = HERO_CLASSES[clsId];
    let wins = 0, remSum = 0;
    const N = 120;
    for (let i = 0; i < N; i++) {
      const r = simBattle(midLateArmy, bossArmy, { atk: 5 + (cls.bonus.atk || 0), def: 5 + (cls.bonus.def || 0) }, null, dk, clsId);
      if (r.win) { wins++; remSum += r.remRatio; }
    }
    row.push(`${clsId}:${Math.round(wins / N * 100)}%(存${wins ? Math.round(remSum / wins * 100) : 0}%)`);
  }
  console.log(`  [${dk.padEnd(6)}] ${row.join(' | ')}`);
}
if (!monoOk) process.exit(1);
