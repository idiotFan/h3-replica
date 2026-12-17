// ================= Steam 级扩展内容定义（英雄职业/建筑树/兵种特技/地标/剧本/周事件/成就） =================

// ---------- 4 大可选英雄职业 ----------
export const HERO_CLASSES = {
  paladin: {
    id: 'paladin',
    name: '罗兰德 · 圣殿骑士',
    title: '王国守护者',
    icon: 'shield',
    accent: '#4f9fff',
    desc: '攻守兼备的皇室统帅，擅长带领枪兵与剑士组成钢铁阵线。',
    specialty: '枪兵/剑士系攻防 +1，初始习得【领导术 Lv.1】',
    bonus: { atk: 1, def: 1, mp: 0, move: 0 },
    startSkills: { leadership: 1 },
    unitBonus: { types: ['pikeman', 'pikeman2', 'swordsman', 'swordsman2'], atk: 1, def: 1 },
    ultimate: { id: 'holy_rally', name: '圣光号令', desc: '全军恢复 20% 生命并获得 2 回合【祝福】（每场一次）' },
  },
  archmage: {
    id: 'archmage',
    name: '索姆拉 · 奥术大法师',
    title: '星界秘法首席',
    icon: 'book',
    accent: '#c084fc',
    desc: '精通元素法术的智者，拥有充沛魔力与毁灭性的法术增幅。',
    specialty: '魔力上限 +6，法术伤害额外 +20%，初始习得【魔力 Lv.1】',
    bonus: { atk: 0, def: 0, mp: 6, move: 0 },
    startSkills: { sorcery: 1 },
    spellBonus: 0.20,
    ultimate: { id: 'arcane_surge', name: '星界涌流', desc: '立即恢复 10 点魔力，且本回合可额外再施法 1 次（每场一次）' },
  },
  ranger: {
    id: 'ranger',
    name: '格鲁 · 翡翠游侠',
    title: '林间神射指挥官',
    icon: 'bow',
    accent: '#4ade80',
    desc: '机敏迅捷的传奇游侠，长途奔袭与远程狙击令敌人闻风丧胆。',
    specialty: '每日移动力 +2，弓箭手系远程伤害 +20%，初始习得【后勤学 Lv.1】',
    bonus: { atk: 1, def: 0, mp: 0, move: 2 },
    startSkills: { logistics: 1 },
    unitBonus: { types: ['archer', 'archer2'], dmgMult: 1.20 },
    ultimate: { id: 'arrow_rain', name: '穿云箭雨', desc: '万箭齐发覆盖敌方全体，造成无视魔免的物理穿甲伤害！（每场一次）' },
  },
  warlord: {
    id: 'warlord',
    name: '泰泽 · 狮鹫领主',
    title: '铁血先锋战神',
    icon: 'sword',
    accent: '#f59e0b',
    desc: '崇尚闪击突袭的铁血将领，麾下狮鹫与重骑兵所向披靡。',
    specialty: '攻击 +2，狮鹫/骑士系伤害 +15%，初始习得【进攻术 Lv.1】',
    bonus: { atk: 2, def: 0, mp: 0, move: 0 },
    startSkills: { offense: 1 },
    unitBonus: { types: ['griffin', 'griffin2', 'champion', 'champion2'], dmgMult: 1.15 },
    ultimate: { id: 'iron_charge', name: '铁血冲锋', desc: '全军速度 +2 并立即获得 2 回合【嗜血狂暴】（每场一次）' },
  },
};

// ---------- 酒馆可招募副英雄池（多英雄系统 · 6 位各具独立专长的传奇英雄） ----------
export const TAVERN_HEROES = [
  { id: 'elena',   name: '艾琳娜 · 圣光祭司', classId: 'archmage', cost: 2000,
    specialty: '【圣光牧首】治疗与复活法术威力 +25%，初始习得【魔力 Lv.1】',
    startSkills: { sorcery: 1 }, passive: { healPct: 0.25 },
    army: [{ type: 'archer', count: 8 }, { type: 'pikeman', count: 14 }] },
  { id: 'garrick', name: '加里克 · 铁盾骑士', classId: 'paladin',  cost: 2200,
    specialty: '【钢铁壁垒】自身防御额外 +2，初始习得【防御术 Lv.1】',
    startSkills: { armorer: 1 }, bonusDef: 2,
    army: [{ type: 'swordsman', count: 5 }, { type: 'pikeman', count: 18 }] },
  { id: 'sylva',   name: '希尔瓦 · 疾风斥候', classId: 'ranger',   cost: 1800,
    specialty: '【风行斥候】每日移动力额外 +3，初始习得【后勤学 Lv.1】',
    startSkills: { logistics: 1 }, bonusMove: 3,
    army: [{ type: 'archer', count: 12 }, { type: 'griffin', count: 3 }] },
  { id: 'darius',  name: '达里乌斯 · 狮鹫骑长', classId: 'warlord', cost: 2500,
    specialty: '【苍穹统领】麾下狮鹫系伤害额外 +20%，初始习得【领导术 Lv.1】',
    startSkills: { leadership: 1 }, passive: { griffinDmg: 0.20 },
    army: [{ type: 'griffin', count: 5 }, { type: 'swordsman', count: 4 }] },
  { id: 'vera',    name: '维拉 · 寒冰女巫',   classId: 'archmage', cost: 2800,
    specialty: '【霜星学者】魔力上限额外 +5，入伍即解锁 2 阶【寒冰之环】！',
    startSkills: { wisdom: 1 }, bonusMp: 5, grantSpell: 'frost',
    army: [{ type: 'archer2', count: 8 }, { type: 'griffin', count: 3 }] },
  { id: 'kael',    name: '凯恩 · 圣殿大骑士', classId: 'paladin',  cost: 3400,
    specialty: '【王国财务官】每日王国金币额外 +300，初始习得【理财术 Lv.1】',
    startSkills: { estates: 1 }, goldDay: 300,
    army: [{ type: 'champion', count: 2 }, { type: 'swordsman2', count: 4 }] },
  { id: 'lyra',    name: '莉拉 · 星界游侠',   classId: 'ranger',   cost: 2600,
    specialty: '【星界箭雨】麾下远程部队伤害额外 +15%，初始习得【幸运术 Lv.1】与【后勤学 Lv.1】',
    startSkills: { luck: 1, logistics: 1 }, passive: { rangedBonus: 0.15 },
    army: [{ type: 'archer2', count: 10 }, { type: 'pikeman2', count: 10 }] },
  { id: 'drako',   name: '德拉科 · 屠龙先锋', classId: 'warlord',  cost: 3600,
    specialty: '【巨龙克星】自身攻击额外 +2，全军对黑龙额外 +25% 伤害，初始习得【进攻术 Lv.1】',
    startSkills: { offense: 1 }, bonusAtk: 2, passive: { dragonSlayer: true },
    army: [{ type: 'champion', count: 2 }, { type: 'griffin2', count: 4 }] },
];

// ---------- 兵种特色技能（战斗系统实时生效 + 图鉴展示） ----------
export const UNIT_TRAITS = {
  pikeman:   [{ id: 'brace',    name: '反骑枪阵', desc: '免疫骑枪冲锋加成，面对高移速单位防御 +20%' }],
  pikeman2:  [{ id: 'brace',    name: '皇家枪阵', desc: '免疫骑枪冲锋加成，防御 +20%，并有 20% 概率击退削弱反击' }],
  archer:    [{ id: 'ranged',   name: '远程齐射', desc: '可无反击远距离射击（贴身时近战伤害减半）' }],
  archer2:   [{ id: 'doubleshot', name: '双重连射', desc: '远程射击时连续射出两轮箭矢！' }, { id: 'ranged', name: '神射弹药', desc: '携带 24 支箭矢' }],
  griffin:   [{ id: 'fly',      name: '高空飞行', desc: '无视地形障碍飞越战场' }, { id: 'retal2', name: '双倍反击', desc: '每回合最多可反击 2 次' }],
  griffin2:  [{ id: 'fly',      name: '皇室翱翔', desc: '无视地形障碍飞越战场' }, { id: 'retal_inf', name: '无限反击', desc: '每回合不限次数反击所有近战攻击！' }],
  swordsman: [{ id: 'shieldwall', name: '重盾护甲', desc: '受到远程射击伤害降低 20%' }],
  swordsman2:[{ id: 'doublestrike', name: '十字连斩', desc: '近战攻击连续挥砍两次（敌方仅在首次后反击）！' }, { id: 'shieldwall', name: '圣盾护甲', desc: '受到远程伤害降低 25%' }],
  champion:  [{ id: 'joust',    name: '骑枪冲锋', desc: '攻击前每移动 1 格，伤害额外提升 +6%（最高 +36%）' }],
  champion2: [{ id: 'joust',    name: '圣殿冲锋', desc: '攻击前每移动 1 格，伤害额外提升 +8%（最高 +48%）' }],
  angel:     [
    { id: 'fly',          name: '圣光羽翼', desc: '极速 12 振翅飞越全战场' },
    { id: 'divine_smite', name: '天界裁决', desc: '对亡灵（骷髅/幽灵）与暗黑巨龙造成额外 +25% 神圣破魔伤害！' },
    { id: 'angel_revive', name: '圣光复苏', desc: '每场战斗首次行动时自动治愈/复活最残损友军（每名天使恢复 35 HP）' },
  ],
  wolf:      [{ id: 'doublestrike', name: '迅猛撕咬', desc: '凶猛的连续扑击，近战攻击可连击两次' }],
  skeleton:  [{ id: 'undead',   name: '亡灵之躯', desc: '免疫士气波动与失明等心智法术' }],
  orc:       [{ id: 'rage',     name: '兽人狂怒', desc: '兵力低于半数时攻击伤害提升 +25%' }],
  ghost:     [{ id: 'fly',      name: '幽魂飘浮', desc: '飞越障碍物' }, { id: 'drain', name: '生命汲取', desc: '将造成伤害的 25% 转化为自身恢复与复活' }, { id: 'undead', name: '亡灵', desc: '免疫心智法术' }],
  dragon:    [{ id: 'fly',      name: '黑龙展翼', desc: '高速飞越整个战场' }, { id: 'breath', name: '龙息吐焰', desc: '攻击时烈焰穿透目标背后 1 格单位！' }, { id: 'magic_immune', name: '魔法免疫', desc: '免疫所有敌方伤害与控制法术' }],
};

// ---------- 扩展法术（保留原 7 法术键名并新增 8 大经典 H3 法术，凑齐 15 法术四系宗师魔法书） ----------
export const EXTRA_SPELLS = {
  shield:    { name: '石肤护盾', cost: 4, tier: 1, school: 'earth', target: 'ally',  desc: '友军受到的近战伤害 -30%，持续 4 回合' },
  bloodlust: { name: '嗜血狂暴', cost: 4, tier: 1, school: 'fire',  target: 'ally',  desc: '友军攻击 +4 且近战伤害 +15%，持续 3 回合' },
  frost:     { name: '寒冰之环', cost: 7, tier: 2, school: 'water', target: 'enemy', desc: '冰环冻结目标周围 6 格所有部队造成 35+12/级 伤害并减速（不伤中心格）' },
  blind:     { name: '失明术',   cost: 6, tier: 2, school: 'fire',  target: 'enemy', desc: '令非亡灵/非魔免敌军失明 2 回合无法行动（受击解除）' },
  meteor:    { name: '陨石风暴', cost: 11, tier: 3, school: 'earth', target: 'enemy', desc: '召唤天外陨石轰击目标及周围 1 格，造成 75+20/级 毁灭伤害！' },
  resurrect: { name: '神圣复活', cost: 10, tier: 3, school: 'earth', target: 'ally',  desc: '永久复活友军阵亡将士并恢复 110+35/级 巨额生命值！' },
  prayer:    { name: '天界祈祷', cost: 9,  tier: 3, school: 'water', target: 'ally',  desc: '圣光普照全体我方部队：全军速度/攻击/防御 +2 且附带 2 回合祝福！' },
  inferno:   { name: '地狱火海', cost: 10, tier: 3, school: 'fire',  target: 'enemy', desc: '在 2 格超大烈焰范围内焚烧所有敌方部队，造成 55+16/级 范围火伤（不伤友军）！' },
};

// 基础 7 法术所属学派与阶位（1 阶默认全解锁，保持既有测试兼容）
export const SPELL_META = {
  arrow:    { tier: 1, school: 'air' },
  heal:     { tier: 1, school: 'water' },
  fireball: { tier: 1, school: 'fire' },
  haste:    { tier: 1, school: 'air' },
  slow:     { tier: 1, school: 'earth' },
  bless:    { tier: 1, school: 'water' },
  chain:    { tier: 1, school: 'air' },
  shield:   { tier: 1, school: 'earth' },
  bloodlust:{ tier: 1, school: 'fire' },
  frost:    { tier: 2, school: 'water' },
  blind:    { tier: 2, school: 'fire' },
  meteor:   { tier: 3, school: 'earth' },
  resurrect:{ tier: 3, school: 'earth' },
  prayer:   { tier: 3, school: 'water' },
  inferno:  { tier: 3, school: 'fire' },
};

// ---------- 5 大经典 H3 大地图战略冒险魔法 ----------
export const ADVENTURE_SPELLS = {
  haste_march: {
    id: 'haste_march', name: '疾风行军', cost: 4, tier: 1, school: 'air', daily: true,
    desc: '召唤顺风护行，当前英雄今日立即恢复 +5 移动力（每英雄每日一次）',
  },
  view_earth: {
    id: 'view_earth', name: '大地洞察', cost: 3, tier: 1, school: 'earth',
    desc: '感应全岛地脉灵气，立即揭晓大陆上所有矿场、远古方尖碑与失落宝库的精准坐标！',
  },
  view_air: {
    id: 'view_air', name: '苍鹰视野', cost: 5, tier: 1, school: 'air',
    desc: '派遣奥术苍鹰侦察四方，永久驱散当前英雄周围 12 格战争迷雾！',
  },
  town_portal: {
    id: 'town_portal', name: '回城术', cost: 8, tier: 2, school: 'earth', archmageFreeTier: true,
    desc: '开启时空门，瞬间将当前英雄传送回王国城堡正门（需魔法塔 II 级，奥术大法师天生精通）',
  },
  summon_guard: {
    id: 'summon_guard', name: '圣殿召唤', cost: 9, tier: 2, school: 'water', weekly: true,
    desc: '从王国兵营隔空召唤 8 名枪兵（若已升兵营则为精锐枪兵）增援当前英雄（每周一次，需魔法塔 II 级）',
  },
  dimension_door: {
    id: 'dimension_door', name: '次元之门', cost: 10, tier: 3, school: 'air', daily: true, archmageFreeTier: true,
    desc: '经典终极战略魔法：点击视野内 6 格任意可通行陆地穿山越岭瞬移（每日一次，需魔法塔 III 级，大法师天生精通）',
  },
};

// ---------- 城堡完整建筑树 ----------
export const TOWN_BUILDINGS = {
  city_hall: {
    id: 'city_hall', name: '议会大厅', icon: 'crown', category: 'economy',
    cost: { gold: 2000, wood: 5, ore: 5 }, req: [],
    desc: '每日金币基础收入 +500',
    incomeGold: 500,
  },
  capitol: {
    id: 'capitol', name: '皇家皇宫', icon: 'crown', category: 'economy',
    cost: { gold: 4500, wood: 10, ore: 10 }, req: ['city_hall', 'citadel'],
    desc: '帝国中枢，每日金币收入再 +1000（总计额外 +1500/天）',
    incomeGold: 1000,
  },
  citadel: {
    id: 'citadel', name: '内城堡垒', icon: 'castle', category: 'defense',
    cost: { gold: 1800, wood: 6, ore: 8 }, req: [],
    desc: '加固城防，每周兵力产量 +35%，守城防御力提升，大地图城堡外观升级',
    growthMult: 0.35,
  },
  castle_keep: {
    id: 'castle_keep', name: '皇家巨城', icon: 'castle', category: 'defense',
    cost: { gold: 3500, wood: 10, ore: 12 }, req: ['citadel'],
    desc: '终极雄城，每周兵力产量再 +50%，并解锁全军士气 +5%',
    growthMult: 0.50,
  },
  mage_guild_2: {
    id: 'mage_guild_2', name: '魔法塔 II 级', icon: 'book', category: 'magic',
    cost: { gold: 1500, wood: 6, ore: 6 }, req: [],
    desc: '解锁 2 阶强力法术【寒冰之环】【失明术】，所有英雄魔力上限 +3',
    mpBonus: 3,
  },
  mage_guild_3: {
    id: 'mage_guild_3', name: '魔法塔 III 级', icon: 'book', category: 'magic',
    cost: { gold: 3000, wood: 10, ore: 10 }, req: ['mage_guild_2'],
    desc: '解锁 3 阶四系终极禁咒【陨石风暴/神圣复活/天界祈祷/地狱火海】及【次元之门】，法术威力 +15%，魔力上限再 +4',
    mpBonus: 4, spellBonus: 0.15,
  },
  tavern: {
    id: 'tavern', name: '英雄酒馆', icon: 'hero', category: 'utility',
    cost: { gold: 1000, wood: 5, ore: 0 }, req: [],
    desc: '可招募最多 3 名英雄分头探险！并提升全军士气 +3%',
  },
  marketplace: {
    id: 'marketplace', name: '王国市场', icon: 'gold', category: 'economy',
    cost: { gold: 800, wood: 4, ore: 4 }, req: [],
    desc: '开放资源交易所（含批量换购）及皇家宝物商行（支持每日刷新货品）',
  },
  blacksmith: {
    id: 'blacksmith', name: '皇家铁匠铺', icon: 'sword', category: 'military',
    cost: { gold: 1200, wood: 4, ore: 6 }, req: [],
    desc: '可购买三大战争器械（重型弩车/急救帐篷/弹药车），并开启皇家神器锻造炉',
  },
  stables_town: {
    id: 'stables_town', name: '皇家马厩', icon: 'move', category: 'utility',
    cost: { gold: 1500, wood: 8, ore: 2 }, req: [],
    desc: '所有英雄每日移动力上限 +2，骑士系招募 -10%，并解锁跨图【驿车急调驻军】',
    moveBonus: 2,
  },
  grail_shrine: {
    id: 'grail_shrine', name: '圣杯神殿', icon: 'grail', category: 'special',
    cost: { gold: 0, wood: 0, ore: 0 }, req: ['__grail__'],
    desc: '供奉传说圣杯：每日金币 +2500，每周兵力翻倍，全英雄全属性 +2，并解锁 6 阶传奇【圣殿天使】招募！',
    incomeGold: 2500, growthMult: 1.0,
  },
};

// ---------- 战争器械（铁匠铺购买） ----------
export const WAR_MACHINES = {
  ballista: {
    id: 'ballista', name: '重型弩车', cost: { gold: 1800, wood: 4 },
    desc: '每回合自动向敌方威胁最高目标发射重弩箭（伤害随英雄攻击成长）',
  },
  tent: {
    id: 'tent', name: '战地急救帐篷', cost: { gold: 1200, wood: 2 },
    desc: '每回合自动为受伤最重的我方部队恢复生命值',
  },
  ammo_cart: {
    id: 'ammo_cart', name: '军需弹药车', cost: { gold: 900, wood: 3 },
    desc: '我方所有远程部队战斗中弹药无限！',
  },
};

// ---------- 扩展宝物与套装（保留基础 4 键 sword/shield/boots/book 兼容） ----------
export const ARTIFACTS_FULL = {
  sword:          { name: '攻击之剑',   slot: 'weapon',    rarity: 'common',    color: 0xff6b35, desc: '英雄攻击 +1',          eff: { atk: 1 } },
  shield:         { name: '防御之盾',   slot: 'shield',    rarity: 'common',    color: 0x35a2ff, desc: '英雄防御 +1',          eff: { def: 1 } },
  boots:          { name: '速度之靴',   slot: 'boots',     rarity: 'rare',      color: 0x7dff6a, desc: '每日移动力 +3',         eff: { move: 3 }, set: 'wind' },
  book:           { name: '魔法之书',   slot: 'accessory', rarity: 'rare',      color: 0xc26bff, desc: '魔法值上限 +4',         eff: { mp: 4 }, set: 'arcane' },
  dragon_blade:   { name: '屠龙圣剑',   slot: 'weapon',    rarity: 'legendary', color: 0xff3b3b, desc: '英雄攻击 +3，对龙类伤害 +25%', eff: { atk: 3, dragonSlayer: true }, set: 'dragon' },
  titan_cuirass:  { name: '泰坦胸甲',   slot: 'armor',     rarity: 'epic',      color: 0x60a5fa, desc: '英雄防御 +3',          eff: { def: 3 }, set: 'royal' },
  crown_kings:    { name: '王者金冠',   slot: 'helm',      rarity: 'epic',      color: 0xfbbf24, desc: '全属性（攻/防）+2，每日金币 +200', eff: { atk: 2, def: 2, goldDay: 200 }, set: 'royal' },
  ring_haste:     { name: '疾风指环',   slot: 'accessory', rarity: 'rare',      color: 0x34d399, desc: '我方全部战场部队速度 +1', eff: { battleSpd: 1 }, set: 'wind' },
  amulet_mana:    { name: '星界护符',   slot: 'accessory', rarity: 'epic',      color: 0xa855f7, desc: '魔力上限 +6，法术伤害 +15%', eff: { mp: 6, spellPct: 0.15 }, set: 'arcane' },
  clover_luck:    { name: '四叶幸运草', slot: 'relic',     rarity: 'rare',      color: 0x84cc16, desc: '我方幸运一击概率 +8%',   eff: { luckPct: 0.08 } },
  lion_banner:    { name: '雄狮勇气旗', slot: 'relic',     rarity: 'rare',      color: 0xf59e0b, desc: '我方士气高涨概率 +8%',   eff: { moralePct: 0.08 }, set: 'royal' },
  dragon_scale:   { name: '龙鳞宝盾',   slot: 'shield',    rarity: 'legendary', color: 0xe11d48, desc: '防御 +3，战斗减伤 10%',  eff: { def: 3, dmgReduce: 0.10 }, set: 'dragon' },
  staff_archmage: { name: '大法师星杖', slot: 'weapon',    rarity: 'epic',      color: 0xc084fc, desc: '魔力上限 +6，法术威力 +20%', eff: { mp: 6, spellPct: 0.20 }, set: 'arcane' },
  wind_cloak:     { name: '疾风羽翼披风', slot: 'armor',   rarity: 'epic',      color: 0x10b981, desc: '每日移动力 +3，全军速度 +1', eff: { move: 3, battleSpd: 1 }, set: 'wind' },
  halo_angel:     { name: '炽天使光环', slot: 'helm',      rarity: 'legendary', color: 0xfef08a, desc: '防御 +2，全军每战开局自动获得 2 回合【祝福】', eff: { def: 2, startBless: true }, set: 'divine' },
  chalice_dawn:   { name: '破晓圣杯',   slot: 'relic',     rarity: 'epic',      color: 0x38bdf8, desc: '魔力上限 +5，全军治疗与复活威力 +25%', eff: { mp: 5, healPct: 0.25 }, set: 'divine' },
  elven_bow:      { name: '翡翠精灵长弓', slot: 'weapon',  rarity: 'epic',      color: 0x22c55e, desc: '攻击 +2，我方远程部队射击伤害 +18%', eff: { atk: 2, rangedBonus: 0.18 }, set: 'marksman' },
  quiver_eternal: { name: '永恒星羽箭袋', slot: 'relic',   rarity: 'rare',      color: 0x10b981, desc: '我方远程部队享无限弹药且幸运一击 +6%', eff: { infiniteAmmo: true, luckPct: 0.06 }, set: 'marksman' },
};

export const ARTIFACT_SETS = {
  royal:    { name: '皇室联盟套装', need: 2, desc: '集齐 2 件：全军攻防额外 +2，士气 +10%', bonus: { atk: 2, def: 2, moralePct: 0.10 } },
  dragon:   { name: '屠龙尊者套装', need: 2, desc: '集齐 2 件：全军伤害 +15%，无视部分护甲', bonus: { atk: 3, dmgPct: 0.15 } },
  arcane:   { name: '星界秘法套装', need: 2, desc: '集齐 2 件：法术威力额外 +20%，战场施法耗魔 -1', bonus: { spellPct: 0.20, mpDiscount: 1 } },
  wind:     { name: '疾风远征套装', need: 2, desc: '集齐 2 件：全军速度额外 +1，幸运一击 +10%', bonus: { battleSpd: 1, luckPct: 0.10 } },
  divine:   { name: '圣光奇迹套装', need: 2, desc: '集齐 2 件：全军开战披覆 2 回合【石肤护盾】且士气 +12%', bonus: { startShield: true, moralePct: 0.12 } },
  marksman: { name: '神射追风套装', need: 2, desc: '集齐 2 件：我方远程部队贴身亦可无惩罚射击，射击伤害额外 +15%！', bonus: { rangedBonus: 0.15, noMeleePenalty: true } },
};

// ---------- 大地图交互地标 ----------
export const LANDMARKS = {
  windmill:   { name: '风车磨坊', icon: 'wood',    desc: '每周访问可领取随机资源补给', weekly: true },
  well:       { name: '魔法水井', icon: 'mp',      desc: '立即恢复英雄全部魔法值（每日一次）', daily: true },
  stables:    { name: '驿站马厩', icon: 'move',    desc: '本周剩余时间每日移动力 +4', weekly: true },
  arena:      { name: '皇家角斗场', icon: 'sword', desc: '永久提升英雄攻击 +2 或 防御 +2（每英雄一次）', onceHero: true },
  tower:      { name: '瞭望高塔', icon: 'compass', desc: '驱散周围 10 格范围战争迷雾', once: true },
  shrine:     { name: '秘法圣殿', icon: 'book',    desc: '领悟强力法术并永久提升魔力上限 +3', onceHero: true },
  witch_hut:  { name: '隐士小屋', icon: 'star',    desc: '向隐士请教，免费获得 1 级随机技能！', onceHero: true },
  obelisk:    { name: '远古方尖碑', icon: 'grail', desc: '参悟碑文（集齐 3 座即可揭晓传说圣杯埋藏点！）', once: true },
  dwelling_griffin:   { name: '狮鹫悬崖', icon: 'fly',   desc: '占领后每周可在此额外招募狮鹫部队', recruit: 'griffin', weeklyStock: 4 },
  dwelling_archer:    { name: '林间箭塔', icon: 'bow',   desc: '占领后每周可在此额外招募弓箭手部队', recruit: 'archer', weeklyStock: 10 },
  dwelling_swordsman: { name: '骑士修道院', icon: 'shield', desc: '占领后每周可在此额外招募剑士部队', recruit: 'swordsman', weeklyStock: 5 },
  mercenary_camp:     { name: '暗影佣兵营地', icon: 'skull', desc: '每周可用纯金币雇佣中立异族佣兵（恶狼/兽人/幽灵）加入军团！', mercenary: true },
  portal_a:           { name: '星界传送门·南', icon: 'compass', desc: '双向远古巨石传送阵：免费瞬移至岛屿远端【星界传送门·北】！' },
  portal_b:           { name: '星界传送门·北', icon: 'compass', desc: '双向远古巨石传送阵：免费瞬移回【星界传送门·南】！' },
  vault:              { name: '远古失落宝库', icon: 'trophy', desc: '高危探险秘境：击败亡灵守卫必得 2500 金币 + 一件史诗/传说神器！' },
  university:         { name: '帝国魔法学院', icon: 'book', desc: '皇家最高学府：支付 1500 金币任选 4 门精选课程之一直接习得或进阶技能（每英雄限修一次）！', onceHero: true },
  dragon_utopia:      { name: '上古龙之圣殿', icon: 'dragon', desc: '传说级龙族宝殿：击溃守殿古龙必得 5000 金币 + 2 件史诗/传说神器 + 800 经验！' },
  seer_hut:           { name: '先知任务神龛', icon: 'star',   desc: '经典 H3 悬赏奇遇：接受先知的随机王国委托，完成后可返回神龛领取精锐军团、传奇神器或丰厚建材赏赐！', once: true },
  library:            { name: '启蒙图书馆', icon: 'book',   desc: '经典 H3 古代典籍圣殿：英雄达到 Lv.4 及以上来访，永久获得 攻+2、防+2、魔力上限+4、每日移动力+2（每英雄限一次）！', onceHero: true },
  rally_flag:         { name: '战旗集会坛', icon: 'crown',  desc: '经典 H3 战前誓师圣坛：今日移动力 +3，并赋予英雄下一场战斗全军士气 +12%、幸运 +12%！', daily: true },
  lighthouse:         { name: '星辰灯塔',   icon: 'eye',    desc: '经典 H3 海岸古塔：点亮灯塔驱散 10 格海岸迷雾，并赋予王国全员英雄永久移动力上限 +1、今日移动力 +2！', once: true },
  mana_vortex:        { name: '星界魔力漩涡', icon: 'magic', desc: '经典 H3 魔力奇观：每周可为来访英雄注入超载魔力，使当前魔法值飙升至上限的 2 倍（次日不衰减）！', weekly: true },
};

export const MERCENARY_POOL = [
  { type: 'wolf',  gold: 130, weeklyStock: 8 },
  { type: 'orc',   gold: 210, weeklyStock: 6 },
  { type: 'ghost', gold: 320, weeklyStock: 4 },
];

// ---------- 4 大可玩剧本 / 地图模板 ----------
export const SCENARIOS = {
  classic: {
    id: 'classic',
    name: '翡翠龙岛',
    tag: '经典战役',
    desc: '平衡的奇幻群岛：探索森林与矿脉、建设雄城、迎击北方暗影领主并征服东北黑龙巢穴。',
    biome: 'emerald',
    enemyCastles: 1,
    extraLandmarks: 10,
    extraArtifacts: 3,
    bossGuardMult: 1.0,
    objective: '击败东北角的【黑龙巢穴】',
  },
  twin_crowns: {
    id: 'twin_crowns',
    name: '双王争霸',
    tag: '大规模战争',
    desc: '北方与东南同时盘踞两座敌方要塞！资源更为丰饶，更考验多英雄协同与城镇运营。',
    biome: 'highland',
    enemyCastles: 2,
    extraLandmarks: 13,
    extraArtifacts: 5,
    bossGuardMult: 1.25,
    objective: '摧毁黑龙巢穴（并抵御双敌堡夹击）',
  },
  ashen: {
    id: 'ashen',
    name: '焦土远征',
    tag: '硬核挑战',
    desc: '火山与焦土笼罩的危机大陆，遍布远古圣殿与神兵宝物，守护魔物更为凶猛。',
    biome: 'ashen',
    enemyCastles: 1,
    extraLandmarks: 12,
    extraArtifacts: 6,
    bossGuardMult: 1.35,
    objective: '穿越焦土，终结黑龙霸权',
  },
  skirmish: {
    id: 'skirmish',
    name: '极速遭遇战',
    tag: '15分钟快节奏',
    desc: '开局高资源、高移动力、密集宝物与兵营，随时开启一场酣畅淋漓的快节奏策略对决！',
    biome: 'emerald',
    enemyCastles: 1,
    extraLandmarks: 9,
    extraArtifacts: 4,
    startGoldBonus: 2500,
    startMoveBonus: 4,
    bossGuardMult: 0.85,
    objective: '闪电奇袭，速通黑龙巢穴',
  },
};

// ---------- 每周天象事件（每 7 天轮换，经典 H3 韵味） ----------
export const WEEK_EVENTS = [
  { id: 'harvest',  name: '丰收之周', desc: '风调雨顺！本周每日金币收入 +25%',      goldMult: 1.25 },
  { id: 'griffin',  name: '狮鹫之周', desc: '狮鹫繁衍生息！本周狮鹫招募费 -20%，城堡免费增援 3 只狮鹫', freeUnit: { type: 'griffin', count: 3 } },
  { id: 'arcane',   name: '奥术涌动之周', desc: '星界潮汐！本周所有英雄魔法值上限临时 +5', mpTemp: 5 },
  { id: 'valor',    name: '勇气之周', desc: '战意高昂！本周我方士气高涨概率额外 +8%', moraleTemp: 0.08 },
  { id: 'fortune',  name: '幸运星之周', desc: '吉星高照！本周我方幸运一击概率额外 +8%', luckTemp: 0.08 },
  { id: 'march',    name: '疾行之周', desc: '道路畅通！本周所有英雄每日移动力 +3',   moveTemp: 3 },
  { id: 'conscript',name: '征兵之周', desc: '民心所向！城堡免费征召 12 名枪兵与 6 名弓箭手', freeUnits: [{ type: 'pikeman', count: 12 }, { type: 'archer', count: 6 }] },
  { id: 'archangel',name: '圣光降临之周', desc: '天界赐福！本周全军士气 +12%、治疗/复活 +25%，并增援 2 名十字军', moraleTemp: 0.12, healTemp: 0.25, freeUnit: { type: 'swordsman2', count: 2 } },
  { id: 'alchemy',  name: '炼金丰饶之周', desc: '工匠云集！本周每日木材额外 +2、矿石额外 +2，速筑皇家雄城', matBonus: 2 },
];

// ---------- Steam 高复玩挑战词条（Mutators，可选组合开启） ----------
export const MUTATORS = {
  ironman:        { id: 'ironman',        name: '☠ 铁人模式', desc: '禁用移动撤销与手动读档，硬核一命征战' },
  blitz_wealth:   { id: 'blitz_wealth',   name: '✦ 黄金时代', desc: '开局金币 +3000、木材 +15、矿石 +15，畅快爆兵建城' },
  dragon_fury:    { id: 'dragon_fury',    name: '🔥 巨龙狂潮', desc: '野怪每 2 天增兵且黑龙守军强化 +40%，终极试炼' },
  fogless:        { id: 'fogless',        name: '👁 全图洞察', desc: '开局驱散全岛战争迷雾，运筹帷幄纯战略博弈' },
  arcane_surge:   { id: 'arcane_surge',   name: '✨ 法力狂潮', desc: '英雄魔力上限翻倍且战斗施法耗魔 -1，但野外魔物 +20%' },
  elite_vanguard: { id: 'elite_vanguard', name: '⚔ 精锐先锋', desc: '开局解锁精锐兵营并率皇家禁卫军出征，但敌城与黑龙 +25%' },
};

// ---------- 3 大经典战术战场阵型（英雄档案 H 随时切换） ----------
export const FORMATIONS = {
  balanced: {
    id: 'balanced', name: '均衡阵型', icon: 'shield',
    desc: '经典均衡展布：兼顾侧翼防线与中路推进。',
    slots: [[0, 4], [0, 2], [0, 6], [1, 3], [1, 5], [0, 1], [0, 7]],
  },
  box: {
    id: 'box', name: '铁壁护弓阵', icon: 'bow',
    desc: '远程部队缩守左上角，近战重装环绕护卫，克制飞行绕后！',
    rangedFirst: true,
    slots: [[0, 0], [0, 1], [1, 0], [1, 1], [0, 2], [1, 2], [1, 3]],
  },
  vanguard: {
    id: 'vanguard', name: '先锋突击阵', icon: 'sword',
    desc: '全军前压至前排纵列，最大化首回合骑士冲锋与攻城突袭！',
    slots: [[2, 4], [2, 2], [2, 6], [1, 3], [1, 5], [1, 1], [1, 7]],
  },
};

// ---------- 8 大技能图标与满级宗师特效 ----------
export const SKILL_META = {
  offense:    { icon: 'sword',   perkTitle: '战争宗师',   perkDesc: '满级(Lv.3)：近战攻击额外破甲增伤 +8%' },
  armorer:    { icon: 'shield',  perkTitle: '钢铁壁垒',   perkDesc: '满级(Lv.3)：开战首 2 回合全军自动获【石肤护盾】' },
  sorcery:    { icon: 'book',    perkTitle: '奥术大宗师', perkDesc: '满级(Lv.3)：所有战斗法术消耗 MP -1（最低 1）' },
  logistics:  { icon: 'move',    perkTitle: '疾风斥候',   perkDesc: '满级(Lv.2)：穿行森林消耗由 2 降至 1.3' },
  wisdom:     { icon: 'star',    perkTitle: '贤者之源',   perkDesc: '满级(Lv.3)：自动领悟全部 2 阶强力法术' },
  estates:    { icon: 'gold',    perkTitle: '帝国财神',   perkDesc: '满级(Lv.2)：每日额外产出 +1 木材与 +1 矿石' },
  luck:       { icon: 'trophy',  perkTitle: '天命庇护',   perkDesc: '满级(Lv.2)：触发幸运一击时恢复自身 10% 生命' },
  leadership: { icon: 'crown',   perkTitle: '铁血统帅',   perkDesc: '满级(Lv.2)：战斗中我方全部部队速度 +1' },
};

// ---------- Steam 成就系统（20 项） ----------
export const ACHIEVEMENTS = [
  { id: 'first_blood',    name: '初试锋芒',   rarity: 'common',    icon: 'sword',   desc: '赢得你的第一场战斗' },
  { id: 'flawless',       name: '无损大师',   rarity: 'rare',      icon: 'shield',  desc: '在一场战斗中以零阵亡赢得胜利' },
  { id: 'dragon_slayer',  name: '屠龙传奇',   rarity: 'epic',      icon: 'dragon',  desc: '击败黑龙巢穴赢得战役胜利' },
  { id: 'speedrunner',    name: '闪电战神',   rarity: 'legendary', icon: 'speed',   desc: '在 12 天内赢得战役胜利' },
  { id: 'hard_victor',    name: '铁血征服者', rarity: 'legendary', icon: 'crown',   desc: '在【困难】难度下通关游戏' },
  { id: 'castle_destroy', name: '攻城拔寨',   rarity: 'rare',      icon: 'castle',  desc: '攻陷一座敌方城堡' },
  { id: 'architect',      name: '帝国建筑师', rarity: 'rare',      icon: 'crown',   desc: '在一局中建造议会大厅或皇宫' },
  { id: 'archmage_tower', name: '奥术巅峰',   rarity: 'epic',      icon: 'book',    desc: '将魔法塔升级至 III 级' },
  { id: 'elite_army',     name: '皇家禁卫军', rarity: 'common',    icon: 'star',    desc: '升级兵营并招募精锐部队' },
  { id: 'two_heroes',     name: '双线作战',   rarity: 'common',    icon: 'hero',    desc: '在酒馆招募第二名英雄' },
  { id: 'grail_hunter',   name: '圣杯寻踪',   rarity: 'legendary', icon: 'grail',   desc: '参悟 3 座方尖碑并掘出传说圣杯' },
  { id: 'treasure_lord',  name: '宝物收藏家', rarity: 'rare',      icon: 'trophy',  desc: '单局收集 4 件以上宝物' },
  { id: 'set_master',     name: '套装觉醒',   rarity: 'epic',      icon: 'star',    desc: '激活任意一套传奇宝物套装效果' },
  { id: 'mine_baron',     name: '矿业大亨',   rarity: 'common',    icon: 'gold',    desc: '同时占领伐木场、矿坑与金矿' },
  { id: 'spell_master',   name: '禁咒施法者', rarity: 'rare',      icon: 'fire',    desc: '在战斗中施放 10 次以上法术' },
  { id: 'killer_500',     name: '百战统帅',   rarity: 'epic',      icon: 'skull',   desc: '累计击杀敌方单位达到 500' },
  { id: 'explorer',       name: '传奇探险家', rarity: 'common',    icon: 'compass', desc: '单局访问 5 座以上地图奇观地标' },
  { id: 'war_engineer',   name: '攻城工程师', rarity: 'common',    icon: 'sword',   desc: '在铁匠铺购置战争器械' },
  { id: 'lucky_strike',   name: '天命所归',   rarity: 'common',    icon: 'star',    desc: '在战斗中触发幸运一击' },
  { id: 'twin_victory',   name: '大陆霸主',   rarity: 'epic',      icon: 'trophy',  desc: '在【双王争霸】或【焦土远征】剧本中获胜' },
  { id: 'campaign_trilogy', name: '王座纪元统帅', rarity: 'legendary', icon: 'crown', desc: '通关剧情战役《王座纪元三部曲》全部三章' },
  { id: 'arena_champion', name: '试炼塔征服者', rarity: 'epic',      icon: 'trophy',  desc: '在【无尽试炼塔】成功突破第 5 层暗影亲王要塞' },
  { id: 'relic_forger',   name: '神匠锻魂',   rarity: 'rare',      icon: 'fire',    desc: '在皇家铁匠铺亲手锻造一件高阶上古神器' },
  { id: 'portal_walker',  name: '星界旅者',   rarity: 'common',    icon: 'compass', desc: '使用双向星界传送门或回城术完成跨大陆跃迁' },
  { id: 'utopia_raider',  name: '龙殿掠夺者', rarity: 'legendary', icon: 'dragon',  desc: '攻破大地图传说秘境【上古龙之圣殿】并夺取龙族重宝' },
  { id: 'cartographer',   name: '大陆测绘大师', rarity: 'rare',    icon: 'compass', desc: '单局踏遍奇幻群岛全部 5 大生态疆域' },
  { id: 'arena_ascended', name: '狂暴试炼霸主', rarity: 'legendary', icon: 'fire',  desc: '开启【狂暴试炼契约】并在无尽试炼塔突破第 5 层' },
  { id: 'spell_archmaster', name: '四系大魔导', rarity: 'epic',    icon: 'book',    desc: '在实战中施放任意 3 阶终极禁咒或【次元之门】' },
  { id: 'dragon_archangel', name: '圣光裁决者', rarity: 'legendary', icon: 'grail', desc: '统率 6 阶圣杯神话兵种【圣殿天使】直面远古黑龙' },
  { id: 'emperor_rich',   name: '帝国大财阀', rarity: 'rare',      icon: 'gold',    desc: '单局国库金币突破 10,000 或建成皇家皇宫' },
  { id: 'lighthouse_keeper', name: '星辰守望者', rarity: 'rare',      icon: 'compass', desc: '点亮海岸奇观【星辰灯塔】，永久提升全英雄行军上限' },
  { id: 'mana_overlord',     name: '超载奥术师', rarity: 'rare',      icon: 'book',    desc: '沐浴【星界魔力漩涡】使英雄魔力突破双倍上限' },
  { id: 'sharpshooter_set',  name: '追风神射手', rarity: 'epic',      icon: 'sword',   desc: '集齐并激活传说套装【神射追风套装】，解锁远程零衰减射击' },
  { id: 'skirmish_victor',   name: '演武大宗师', rarity: 'common',    icon: 'trophy',  desc: '在【自定义战术演武场】中赢得任意一场自由沙盘决战' },
  { id: 'rally_commander',   name: '三军誓师统帅', rarity: 'common',  icon: 'star',    desc: '于【战旗集会坛】誓师或以跨日续行统筹远征军团' },
  { id: 'arena_wave10',      name: '永恒王座主宰', rarity: 'legendary', icon: 'crown', desc: '在【无尽试炼塔】正面攻破第 10 层永恒暗影帝王王座' },
];
