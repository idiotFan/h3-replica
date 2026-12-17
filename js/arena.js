// ================= 无尽试炼塔（Roguelite 肉鸽爬塔战术竞技场模式） =================
// 独立于大地图战役的纯战术高复玩模式：每波迎战递增强敌，战后 3 选 1 增援兵团/传奇神器/统帅祝福并支持战间切换阵型。

import { UNITS, SKILLS } from './config.js';
import { ARTIFACTS_FULL, ARTIFACT_SETS, SKILL_META } from './content.js';

const ARENA_KEY = 'homm3d_arena_best_v1';
const ARENA_RUN_KEY = 'homm3d_arena_run_v1';

export function saveArenaRun(ar) {
  if (!ar || !ar.hero || (ar.wave || 1) < 2) return;
  try {
    localStorage.setItem(ARENA_RUN_KEY, JSON.stringify({
      wave: ar.wave,
      hardcore: !!ar.hardcore,
      dailyMod: ar.dailyMod || null,
      totalKills: ar.totalKills || 0,
      mageTier: ar.mageTier || 1,
      unlockedSpells: Array.isArray(ar.unlockedSpells) ? [...ar.unlockedSpells] : [],
      hero: {
        id: ar.hero.id || 'arena_hero',
        name: ar.hero.name,
        classId: ar.hero.classId || 'paladin',
        level: ar.hero.level || 1,
        atk: ar.hero.atk || 2,
        def: ar.hero.def || 2,
        mp: ar.hero.mp || ar.hero.mpMax || 10,
        mpMax: ar.hero.mpMax || 10,
        formation: ar.hero.formation || 'balanced',
        skills: { ...(ar.hero.skills || {}) },
        artifacts: [...(ar.hero.artifacts || [])],
        army: (ar.hero.army || []).map(a => ({ type: a.type, count: a.count })),
      },
      savedAt: Date.now(),
    }));
  } catch (e) {}
}

export function loadArenaRun() {
  try {
    const raw = localStorage.getItem(ARENA_RUN_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (!p || !p.hero || !Array.isArray(p.hero.army) || !p.hero.army.length || (p.wave || 0) < 2) return null;
    return p;
  } catch (e) {
    return null;
  }
}

export function clearArenaRun() {
  try { localStorage.removeItem(ARENA_RUN_KEY); } catch (e) {}
}

export function loadArenaRecord() {
  try {
    const raw = localStorage.getItem(ARENA_KEY);
    if (!raw) return { bestWave: 0, totalWins: 0, bestClass: '', byClass: {} };
    const p = JSON.parse(raw);
    return {
      bestWave: Math.max(0, Number(p.bestWave) || 0),
      totalWins: Math.max(0, Number(p.totalWins) || 0),
      bestClass: p.bestClass || '',
      byClass: (p.byClass && typeof p.byClass === 'object') ? p.byClass : {},
    };
  } catch (e) {
    return { bestWave: 0, totalWins: 0, bestClass: '', byClass: {} };
  }
}

export function recordArenaWave(clearedWave, classId = 'paladin') {
  const rec = loadArenaRecord();
  rec.totalWins++;
  if (clearedWave > rec.bestWave) {
    rec.bestWave = clearedWave;
    rec.bestClass = classId;
  }
  rec.byClass = rec.byClass || {};
  if (clearedWave > (rec.byClass[classId] || 0)) {
    rec.byClass[classId] = clearedWave;
  }
  try { localStorage.setItem(ARENA_KEY, JSON.stringify(rec)); } catch (e) {}
  return rec;
}

export function createArenaStartingArmy(classId) {
  const base = [
    { type: 'pikeman', count: 24 },
    { type: 'archer', count: 14 },
    { type: 'griffin', count: 4 },
    { type: 'swordsman', count: 5 },
  ];
  if (classId === 'paladin') base[3].count += 3;
  else if (classId === 'ranger') base[1].count += 6;
  else if (classId === 'warlord') base[2].count += 2;
  else if (classId === 'archmage') base[0].count += 6;
  return base;
}

const HANDCRAFTED_WAVES = [
  {
    wave: 1, title: '第一层 · 边境亡灵哨站', theme: 'grass', isBoss: false, isSiege: false,
    stacks: [{ type: 'skeleton', count: 18 }, { type: 'wolf', count: 6 }],
  },
  {
    wave: 2, title: '第二层 · 翡翠密林狼群', theme: 'forest', isBoss: false, isSiege: false,
    stacks: [{ type: 'wolf', count: 12 }, { type: 'orc', count: 8 }, { type: 'skeleton', count: 14 }],
  },
  {
    wave: 3, title: '第三层 · 荒原兽人战帮', theme: 'waste', isBoss: false, isSiege: false,
    stacks: [{ type: 'orc', count: 14 }, { type: 'ghost', count: 5 }, { type: 'wolf', count: 10 }],
  },
  {
    wave: 4, title: '第四层 · 暗影幽魂联军', theme: 'forest', isBoss: false, isSiege: false,
    stacks: [{ type: 'ghost', count: 10 }, { type: 'griffin', count: 6 }, { type: 'archer', count: 14 }],
  },
  {
    wave: 5, title: '第五层 · 暗影亲王要塞（首领攻城）', theme: 'siege', isBoss: false, isSiege: true,
    enemyHero: { name: '暗影亲王 · 莫德雷德', level: 4, atk: 5, def: 5, mp: 12, canCast: true },
    stacks: [{ type: 'pikeman2', count: 16 }, { type: 'archer2', count: 10 }, { type: 'swordsman2', count: 6 }, { type: 'griffin2', count: 4 }],
  },
  {
    wave: 6, title: '第六层 · 铁血圣殿铁骑', theme: 'grass', isBoss: false, isSiege: false,
    stacks: [{ type: 'champion', count: 6 }, { type: 'griffin2', count: 7 }, { type: 'swordsman2', count: 9 }],
  },
  {
    wave: 7, title: '第七层 · 熔岩双龙王座（传奇巨龙）', theme: 'dragon', isBoss: true, isSiege: false,
    enemyHero: { name: '黑龙灾厄统领', level: 6, atk: 7, def: 7, mp: 16, canCast: true },
    stacks: [{ type: 'dragon', count: 2 }, { type: 'ghost', count: 14 }, { type: 'orc', count: 18 }],
  },
  {
    wave: 8, title: '第八层 · 天界双圣光镜像（圣域试炼）', theme: 'grass', isBoss: false, isSiege: false,
    enemyHero: { name: '圣光大审判官', level: 7, atk: 8, def: 8, mp: 18, canCast: true },
    stacks: [{ type: 'angel', count: 2 }, { type: 'champion2', count: 5 }, { type: 'archer2', count: 14 }, { type: 'swordsman2', count: 10 }],
  },
  {
    wave: 9, title: '第九层 · 焦土三龙毁灭战（灾厄龙王）', theme: 'dragon', isBoss: true, isSiege: false,
    enemyHero: { name: '焦土毁灭龙王', level: 9, atk: 10, def: 9, mp: 20, canCast: true },
    stacks: [{ type: 'dragon', count: 3 }, { type: 'ghost', count: 16 }, { type: 'griffin2', count: 8 }],
  },
  {
    wave: 10, title: '第十层 · 永恒王座终极试炼（巅峰攻城）', theme: 'siege', isBoss: true, isSiege: true,
    enemyHero: { name: '永恒暗影帝王', level: 11, atk: 12, def: 12, mp: 24, canCast: true },
    stacks: [{ type: 'angel', count: 2 }, { type: 'dragon', count: 2 }, { type: 'champion2', count: 7 }, { type: 'archer2', count: 18 }],
  },
];

export function getArenaWave(waveNum, hardcore = false) {
  const n = Math.max(1, Math.floor(waveNum));
  const preset = HANDCRAFTED_WAVES[n - 1];
  const hcMult = hardcore ? 1.25 : 1;
  const hcTag = hardcore ? ' · 🔥狂暴' : '';
  if (preset) {
    return {
      ...preset,
      title: preset.title + hcTag,
      stacks: preset.stacks.map(s => ({ ...s, count: Math.max(1, Math.ceil(s.count * hcMult)) })),
      enemyHero: preset.enemyHero ? { ...preset.enemyHero } : null,
    };
  }
  // 第 11 层起进入无尽神话传奇递进波次（轮换史诗 Boss 称号、复合天界/黑龙编成与动态攻城）！
  const scale = (1 + (n - 7) * 0.28) * hcMult;
  const themes = ['grass', 'forest', 'waste', 'siege', 'dragon'];
  const isSiege = n % 5 === 0;
  const isBoss = !isSiege && n % 3 === 0;
  const theme = isSiege ? 'siege' : (isBoss ? 'dragon' : themes[(n - 1) % 3]);
  const MYTHIC_BOSSES = [
    { title: '焦土灭世龙王议会', hero: '熔岩灾厄龙皇' },
    { title: '天界陨落圣光军团', hero: '炽焰大审判官' },
    { title: '永夜冥渊幽魂统御', hero: '苍白冥界大君' },
    { title: '星界黑龙终焉战阵', hero: '深渊星界霸主' },
  ];
  const MYTHIC_SIEGES = [
    { title: '永恒暗影王城攻防', hero: '暗影摄政大公' },
    { title: '焦土黑曜要塞强袭', hero: '黑曜铁壁元帅' },
  ];
  const MYTHIC_LEGIONS = [
    { title: '深渊铁血禁卫先锋', hero: '深渊征伐战将' },
    { title: '天穹狮鹫裁决团',   hero: '狂风狮鹫统领' },
    { title: '上古魔灵混编军团', hero: '暗影术士督军' },
  ];
  const stacks = [];
  if (isBoss) {
    stacks.push({ type: 'dragon', count: Math.max(2, Math.round(1.5 * scale)) });
    if (n >= 12) stacks.push({ type: 'angel', count: Math.max(1, Math.floor((n - 9) / 3)) });
    stacks.push({ type: 'ghost', count: Math.round(14 * scale) });
    stacks.push({ type: 'champion2', count: Math.round(4 * scale) });
  } else if (isSiege) {
    stacks.push({ type: 'champion2', count: Math.round(5 * scale) });
    stacks.push({ type: 'archer2', count: Math.round(16 * scale) });
    stacks.push({ type: 'griffin2', count: Math.round(8 * scale) });
    stacks.push({ type: 'swordsman2', count: Math.round(10 * scale) });
  } else {
    stacks.push({ type: 'griffin2', count: Math.round(7 * scale) });
    stacks.push({ type: 'orc', count: Math.round(18 * scale) });
    stacks.push({ type: 'ghost', count: Math.round(11 * scale) });
    stacks.push({ type: 'champion', count: Math.round(4 * scale) });
  }
  const ep = isSiege
    ? MYTHIC_SIEGES[Math.floor(n / 5) % MYTHIC_SIEGES.length]
    : isBoss
      ? MYTHIC_BOSSES[Math.floor(n / 3) % MYTHIC_BOSSES.length]
      : MYTHIC_LEGIONS[n % MYTHIC_LEGIONS.length];
  return {
    wave: n,
    title: `第 ${n} 层 · ${ep.title}${hcTag}`,
    theme,
    isBoss,
    isSiege,
    enemyHero: {
      name: `${ep.hero} Lv.${Math.min(20, n)}`,
      level: n,
      atk: Math.round(4 + n * 0.8),
      def: Math.round(4 + n * 0.8),
      mp: 12 + n,
      canCast: true,
    },
    stacks,
  };
}

/** 战后 3 选 1 肉鸽奖励卡（1. 精锐增援  2. 传奇神器  3. 统帅祝福） */
export function rollArenaDraftChoices(clearedWave, hero, hardcore = false) {
  const highTier = hardcore || clearedWave >= 4;
  const troopPool = highTier
    ? [
        { type: 'angel',     count: Math.max(1, Math.floor(clearedWave / 3)), label: '天界圣光降临' },
        { type: 'champion2', count: 3 + Math.floor(clearedWave / 3), label: '圣殿重骑增援' },
        { type: 'griffin2',  count: 5 + Math.floor(clearedWave / 2), label: '皇家狮鹫中队' },
        { type: 'archer2',   count: 10 + clearedWave,                label: '皇家神射手连队' },
        { type: 'swordsman2',count: 7 + Math.floor(clearedWave / 2), label: '十字军圣殿团' },
      ]
    : [
        { type: 'archer2',   count: 9,  label: '精锐神射手增援' },
        { type: 'griffin',   count: 5,  label: '狮鹫突击中队' },
        { type: 'swordsman', count: 7,  label: '重装剑士方阵' },
        { type: 'pikeman2',  count: 16, label: '皇家精锐枪兵' },
        { type: 'champion',  count: 3,  label: '王国冲锋骑士' },
      ];
  const tp = troopPool[Math.floor(Math.random() * troopPool.length)];
  const uName = UNITS[tp.type]?.name || tp.type;
  const troopChoice = {
    id: 'troop',
    badge: '兵团增援',
    icon: 'sword',
    title: `${tp.label}（${uName} ×${tp.count}）`,
    desc: `立即将 ${tp.count} 名【${uName}】编入当前出征军团，补充战线核心火力！`,
    unitType: tp.type,
    unitCount: tp.count,
  };

  const owned = new Set(hero.artifacts || []);
  const artCands = Object.keys(ARTIFACTS_FULL).filter(k => {
    if (owned.has(k)) return false;
    const eff = ARTIFACTS_FULL[k]?.eff || {};
    const onlyMapMove = eff.move && Object.keys(eff).length === 1;
    return !onlyMapMove && (highTier ? ARTIFACTS_FULL[k].rarity !== 'common' : true);
  });
  let artChoice;
  if (artCands.length) {
    // 优先给玩家提供“凑齐 2 件传奇套装”的高光肉鸽联动体验（若存在未拥有的同套组件，45% 概率直推成套神器！）
    const completing = artCands.filter(k => {
      const sid = ARTIFACTS_FULL[k]?.set;
      if (!sid || !ARTIFACT_SETS[sid]) return false;
      const ownedInSet = [...owned].filter(ok => ARTIFACTS_FULL[ok]?.set === sid).length;
      return ownedInSet === 1;
    });
    const ak = (completing.length && Math.random() < 0.45)
      ? completing[Math.floor(Math.random() * completing.length)]
      : artCands[Math.floor(Math.random() * artCands.length)];
    const a = ARTIFACTS_FULL[ak];
    const setDef = a.set && ARTIFACT_SETS[a.set] ? ARTIFACT_SETS[a.set] : null;
    const ownedSameSet = setDef ? [...owned].filter(ok => ARTIFACTS_FULL[ok]?.set === a.set).length : 0;
    artChoice = {
      id: 'artifact',
      badge: ownedSameSet >= 1 && setDef ? '★ 凑齐传奇套装' : '宝库神器',
      icon: 'trophy',
      title: `获赐神器【${a.name}】`,
      desc: `${a.desc}（立即装备生效，助你冲击更高层数！）`,
      artifactKey: ak,
      completesSet: ownedSameSet >= 1 && setDef ? { id: a.set, name: setDef.name, desc: setDef.desc } : null,
      setHint: ownedSameSet === 0 && setDef ? { id: a.set, name: setDef.name, desc: setDef.desc } : null,
    };
  } else {
    artChoice = {
      id: 'stats',
      badge: '神恩加护',
      icon: 'crown',
      title: '王者光辉（全属性跃升）',
      desc: '英雄攻击 +2、防御 +2、魔力上限 +6，全面强化军团战力！',
    };
  }

  let blessChoice;
  if (clearedWave % 3 === 0) {
    // 里程碑层（第 3/6/9 层）：宗师统帅天赋突破！
    const combatSkills = ['offense', 'armorer', 'sorcery', 'luck', 'leadership'];
    const cands = combatSkills.filter(sk => (hero.skills?.[sk] || 0) < (SKILLS[sk]?.max || 3));
    const sk = cands.length ? cands[Math.floor(Math.random() * cands.length)] : 'offense';
    const curLv = hero.skills?.[sk] || 0;
    const def = SKILLS[sk];
    const meta = SKILL_META[sk] || {};
    const willMax = curLv + 1 >= (def?.max || 3);
    blessChoice = {
      id: 'talent_breakthrough',
      badge: '里程碑天赋',
      icon: meta.icon || 'crown',
      skillKey: sk,
      title: `天赋突破【${def?.name || sk} Lv.${Math.min(def?.max || 3, curLv + 1)}】`,
      desc: `${willMax && meta.perkTitle ? `★ 解锁宗师特技【${meta.perkTitle}】：${meta.perkDesc}！` : (def?.desc || '')} 并恢复全军 +20% 兵力与魔力！`,
    };
  } else if (clearedWave % 2 === 1) {
    blessChoice = {
      id: 'revive_buff',
      badge: '圣殿休整',
      icon: 'star',
      title: '战地圣光抚恤 & 攻防晋升',
      desc: '立即恢复当前全部部队 +25% 兵力，且英雄攻击 +1、防御 +1、魔力全满！',
    };
  } else {
    blessChoice = {
      id: 'arcane_mastery',
      badge: '奥术赐福',
      icon: 'book',
      title: '高阶魔法塔赐福 & 魔力飞跃',
      desc: '解锁全系 3 阶禁咒（含神圣复活/天界祈祷/地狱火海/陨石风暴），魔力上限 +6，并额外获赠 1 级进攻或魔力专精！',
    };
  }

  return [troopChoice, artChoice, blessChoice];
}

export const DAILY_ARENA_MODIFIERS = [
  { id: 'mana_surge',        name: '奥术潮汐', desc: '英雄魔力上限 +10、施法耗魔 -1，畅享高阶禁咒连发！' },
  { id: 'swift_wind',        name: '疾风破阵', desc: '我方全军速度 +2、幸运 +10%，先发制人抢占符文！' },
  { id: 'titan_clash',       name: '泰坦死斗', desc: '双方兵力规模额外 +35%，爽快百人大军团史诗混战！' },
  { id: 'holy_aegis',        name: '圣光庇佑', desc: '我军每战开局披覆 2 回合【石肤护盾】，但战后抚恤为 18%！' },
  { id: 'glass_cannon',      name: '烈焰狂澜', desc: '双方伤害与法术威力全面 +25%，极速高爆策略决胜！' },
  { id: 'marksman_blessing', name: '神射圣域', desc: '我方远程部队伤害 +20% 且获无限弹药，尽享穿云箭雨压制！' },
  { id: 'vanguard_glory',    name: '先登死士', desc: '我军每战开局自动获 2 回合【祝福】且暴击幸运 +12%！' },
];

export function getDailyArenaModifier(dateStr = null) {
  const ds = dateStr || new Date().toISOString().slice(0, 10);
  let hash = 0;
  for (let i = 0; i < ds.length; i++) hash = (hash * 31 + ds.charCodeAt(i)) >>> 0;
  return { ...DAILY_ARENA_MODIFIERS[hash % DAILY_ARENA_MODIFIERS.length], date: ds };
}

// ================= 自定义战术演武场预设剧本 =================
export const SKIRMISH_THEMES = [
  { id: 'grass',  name: '翡翠草场' },
  { id: 'forest', name: '幽影密林' },
  { id: 'waste',  name: '焦土沙海' },
  { id: 'siege',  name: '城堡攻城战' },
  { id: 'dragon', name: '黑龙熔岩巢' },
];

export const SKIRMISH_PRESETS = [
  {
    id: 'angel_vs_dragon',
    title: '天使伐龙 · 巅峰决战',
    badge: '6阶史诗',
    icon: 'dragon',
    theme: 'dragon',
    defaultClass: 'paladin',
    isBoss: true,
    isSiege: false,
    mageTier: 3,
    heroLevel: 7,
    atk: 6, def: 6, mpMax: 24,
    skills: { offense: 2, armorer: 2, leadership: 2 },
    artifacts: ['halo_angel', 'chalice_dawn'],
    warMachines: { tent: true, ballista: true, ammo_cart: true },
    playerArmy: [
      { type: 'angel', count: 2 },
      { type: 'champion2', count: 5 },
      { type: 'griffin2', count: 10 },
      { type: 'archer2', count: 20 },
      { type: 'swordsman2', count: 10 },
    ],
    enemyArmy: [
      { type: 'dragon', count: 3 },
      { type: 'ghost', count: 14 },
      { type: 'orc', count: 18 },
      { type: 'wolf', count: 16 },
    ],
    enemyHero: { name: '焦土黑龙霸主', level: 8, atk: 8, def: 8, mp: 18, canCast: true },
    desc: '统帅 6 阶【圣殿天使】与【圣光奇迹套装】正面迎战 3 头熔岩黑龙！检验天界裁决 +25% 与首回合圣光复活！',
  },
  {
    id: 'siege_breach',
    title: '王城破壁 · 攻城演练',
    badge: '攻城器械',
    icon: 'castle',
    theme: 'siege',
    defaultClass: 'warlord',
    isBoss: false,
    isSiege: true,
    mageTier: 2,
    heroLevel: 5,
    atk: 5, def: 4, mpMax: 18,
    skills: { offense: 2, leadership: 2, luck: 1 },
    artifacts: ['lion_banner', 'boots'],
    warMachines: { tent: true, ballista: true, ammo_cart: true },
    playerArmy: [
      { type: 'champion', count: 6 },
      { type: 'swordsman2', count: 12 },
      { type: 'griffin2', count: 8 },
      { type: 'archer2', count: 18 },
      { type: 'pikeman2', count: 24 },
    ],
    enemyArmy: [
      { type: 'pikeman2', count: 22 },
      { type: 'archer2', count: 16 },
      { type: 'swordsman2', count: 10 },
      { type: 'griffin2', count: 7 },
      { type: 'champion', count: 4 },
    ],
    enemyHero: { name: '暗影要塞大元帅', level: 6, atk: 6, def: 7, mp: 15, canCast: true },
    desc: '配齐投石车、攻城弩车、急救帐篷与军需弹药车，率领皇家狮鹫跃墙突袭、轰塌城墙夺取王城！',
  },
  {
    id: 'arcane_duel',
    title: '星界秘法 · 禁咒对决',
    badge: '全15法术',
    icon: 'book',
    theme: 'waste',
    defaultClass: 'archmage',
    isBoss: false,
    isSiege: false,
    mageTier: 3,
    heroLevel: 6,
    atk: 4, def: 4, mpMax: 30,
    skills: { sorcery: 3, wisdom: 2 },
    artifacts: ['amulet_mana', 'staff_archmage'],
    warMachines: { ammo_cart: true, tent: true },
    playerArmy: [
      { type: 'pikeman2', count: 28 },
      { type: 'archer2', count: 18 },
      { type: 'griffin2', count: 9 },
      { type: 'swordsman2', count: 10 },
    ],
    enemyArmy: [
      { type: 'ghost', count: 18 },
      { type: 'skeleton', count: 36 },
      { type: 'orc', count: 20 },
      { type: 'dragon', count: 1 },
    ],
    enemyHero: { name: '冥界大巫妖', level: 7, atk: 7, def: 6, mp: 20, canCast: true },
    desc: '穿戴【星界秘法套装】坐拥全 4 学派 15 门禁咒（流星火雨/末日烈焰/连锁闪电/天界祈祷），体验毁天灭地的奥术艺术！',
  },
  {
    id: 'tactical_chess',
    title: '旗鼓相当 · 符文棋局',
    badge: '纯战术镜像',
    icon: 'sword',
    theme: 'grass',
    defaultClass: 'ranger',
    isBoss: false,
    isSiege: false,
    mageTier: 2,
    heroLevel: 4,
    atk: 4, def: 4, mpMax: 14,
    skills: { offense: 1, armorer: 1, luck: 2 },
    artifacts: ['sword', 'clover_luck'],
    warMachines: { ballista: true },
    playerArmy: [
      { type: 'pikeman2', count: 22 },
      { type: 'archer2', count: 14 },
      { type: 'griffin', count: 8 },
      { type: 'swordsman', count: 10 },
      { type: 'champion', count: 3 },
    ],
    enemyArmy: [
      { type: 'pikeman2', count: 20 },
      { type: 'archer2', count: 14 },
      { type: 'griffin', count: 8 },
      { type: 'swordsman', count: 10 },
      { type: 'champion', count: 3 },
    ],
    enemyHero: { name: '翡翠骑士团长', level: 4, atk: 4, def: 4, mp: 10, canCast: true },
    desc: '零数值碾压的经典镜像棋局！纯靠战场符文争夺、等待(W)/防御(D)先手节奏、定向围杀与远程卡位决胜！',
  },
  {
    id: 'cavalry_blitz',
    title: '铁骑闪电 · 冲锋决战',
    badge: '高机动突击',
    icon: 'move',
    theme: 'grass',
    defaultClass: 'warlord',
    isBoss: false,
    isSiege: false,
    mageTier: 2,
    heroLevel: 6,
    atk: 6, def: 4, mpMax: 16,
    skills: { offense: 3, leadership: 2, luck: 2 },
    artifacts: ['boots', 'ring_haste'],
    warMachines: { tent: true },
    playerArmy: [
      { type: 'champion2', count: 8 },
      { type: 'griffin2', count: 12 },
      { type: 'swordsman2', count: 10 },
      { type: 'archer2', count: 16 },
    ],
    enemyArmy: [
      { type: 'skeleton', count: 40 },
      { type: 'orc', count: 24 },
      { type: 'ghost', count: 16 },
      { type: 'wolf', count: 22 },
      { type: 'champion', count: 5 },
    ],
    enemyHero: { name: '荒原铁甲督军', level: 6, atk: 6, def: 6, mp: 14, canCast: true },
    desc: '佩戴【疾风远征套装】率领 8 队圣殿重骑与 12 皇家狮鹫纵横平原，体验骑枪冲锋 +8%/格 的毁灭突击！',
  },
  {
    id: 'dragon_siege',
    title: '双龙围城 · 绝境破阵',
    badge: '攻城×黑龙',
    icon: 'crown',
    theme: 'siege',
    defaultClass: 'paladin',
    isBoss: true,
    isSiege: true,
    mageTier: 3,
    heroLevel: 8,
    atk: 7, def: 7, mpMax: 24,
    skills: { offense: 2, armorer: 2, sorcery: 2 },
    artifacts: ['dragon_blade', 'dragon_scale'],
    warMachines: { ballista: true, tent: true, ammo_cart: true },
    playerArmy: [
      { type: 'angel', count: 2 },
      { type: 'champion2', count: 6 },
      { type: 'griffin2', count: 10 },
      { type: 'archer2', count: 22 },
      { type: 'swordsman2', count: 12 },
    ],
    enemyArmy: [
      { type: 'dragon', count: 2 },
      { type: 'archer2', count: 20 },
      { type: 'ghost', count: 16 },
      { type: 'pikeman2', count: 28 },
    ],
    enemyHero: { name: '暗影龙城大公', level: 9, atk: 9, def: 9, mp: 20, canCast: true },
    desc: '终极复合大战！护城河、箭塔与城墙后盘踞双头熔岩黑龙，佩戴【屠龙尊者套装】携投石车与天使强攻破城！',
  },
];
