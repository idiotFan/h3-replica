// ================= 3 章节联动剧情战役《王座纪元三部曲》（跨章节英雄属性与宝物继承） =================

const CAMPAIGN_KEY = 'homm3d_campaign_v1';

export const CAMPAIGN_CHAPTERS = [
  {
    chapter: 1,
    roman: 'CHAPTER I',
    id: 'ch1_emerald',
    title: '第一章 · 翡翠破晓',
    subtitle: '收复故土与初试锋芒',
    scenario: 'classic',
    seed: 'THRONE-CH1',
    diff: 'normal',
    lore: '暗黑巨龙撕裂百年和平盟约，北方暗影领主趁势筑起要塞。作为王国最后的王室统帅，你必须重整翡翠龙岛的矿脉与雄城，集结皇家禁卫军击溃黑龙先锋，为帝国吹响反攻号角！',
    goal: '征服翡翠龙岛东北角的【黑龙巢穴】',
    rewardTip: '通关解锁第二章，并继承当前英雄等级、攻防属性、技能与全部传奇宝物！',
    bonuses: [
      { id: 'gold_chest', icon: 'gold', title: '皇家军饷', desc: '开局国库额外 +1500 金币，抢占经济先手', eff: { gold: 1500 } },
      { id: 'royal_archers', icon: 'bow', title: '翡翠神射手营', desc: '开局增援 精锐弓箭手 ×6，远程压制全场', eff: { unit: 'archer2', count: 6 } },
      { id: 'ring_haste', icon: 'move', title: '疾风指环', desc: '开局佩戴传奇饰品【疾风指环】，全军速度 +1', eff: { artifact: 'ring_haste' } },
    ],
  },
  {
    chapter: 2,
    roman: 'CHAPTER II',
    id: 'ch2_twins',
    title: '第二章 · 双王之影',
    subtitle: '南北夹击下的双线鏖战',
    scenario: 'twin_crowns',
    seed: 'THRONE-CH2',
    diff: 'normal',
    lore: '翡翠捷报传遍大陆，却惊动了盘踞高原的两大暗影亲王。两座敌方城堡一北一东虎视眈眈。携首章历战归来的传奇统帅与随身神器，你需广招副将、巧用传送阵与攻城投石车逐一光复失地！',
    goal: '顶住双堡夹击，斩杀高原黑龙霸主',
    rewardTip: '通关解锁终章，历战英雄将携全部技能与宝物套装奔赴焦土决战！',
    bonuses: [
      { id: 'timber_ore', icon: 'wood', title: '皇家工兵补给', desc: '开局额外 +12 木材、+12 矿石，速建内城与酒馆', eff: { wood: 12, ore: 12 } },
      { id: 'griffin_wing', icon: 'fly', title: '皇家狮鹫中队', desc: '开局增援 皇家狮鹫 ×4，高空翻墙直捣敌阵', eff: { unit: 'griffin2', count: 4 } },
      { id: 'amulet_mana', icon: 'book', title: '星界护符', desc: '开局佩戴史诗神器【星界护符】，魔力上限 +6 且法伤 +15%', eff: { artifact: 'amulet_mana' } },
    ],
  },
  {
    chapter: 3,
    roman: 'CHAPTER III',
    id: 'ch3_ashen',
    title: '终章 · 焦土终焉',
    subtitle: '熔岩王座的史诗终局',
    scenario: 'ashen',
    seed: 'THRONE-CH3',
    diff: 'hard',
    lore: '历经两战洗礼的传奇英雄踏上了炽热火山笼罩的焦土大陆。此处魔物凶猛异常，却也埋藏着无数上古秘境与神兵。摧毁最后的黑龙熔岩巢穴，让王座纪元的荣耀永载史册！',
    goal: '在硬核焦土决战中终结黑龙千年霸权',
    rewardTip: '通关加冕【王座三部曲永恒统帅】殿堂荣耀！',
    bonuses: [
      { id: 'siege_train', icon: 'castle', title: '帝国攻城辎重', desc: '开局自带【重型攻城弩车】+【战地急救帐篷】', eff: { warMachines: ['ballista', 'tent'] } },
      { id: 'paladin_guard', icon: 'sword', title: '圣殿重骑卫队', desc: '开局增援 圣殿骑士 ×3，骑枪冲锋摧枯拉朽', eff: { unit: 'champion2', count: 3 } },
      { id: 'dragon_blade', icon: 'dragon', title: '屠龙圣剑', desc: '开局佩戴传说神器【屠龙圣剑】，攻击 +3 且屠龙 +25%', eff: { artifact: 'dragon_blade' } },
    ],
  },
];

function defaultCampaign() {
  return {
    unlockedChapter: 1,
    cleared: {},       // chapter -> { day, heroName }
    carryHero: null,   // { classId, name, level, atk, def, mpMax, skills, artifacts, formation }
  };
}

export function loadCampaign() {
  try {
    const raw = localStorage.getItem(CAMPAIGN_KEY);
    if (!raw) return defaultCampaign();
    const p = JSON.parse(raw);
    return {
      unlockedChapter: Math.max(1, Math.min(3, Number(p.unlockedChapter) || 1)),
      cleared: p.cleared || {},
      carryHero: p.carryHero || null,
    };
  } catch (e) {
    return defaultCampaign();
  }
}

export function saveCampaign(data) {
  try { localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(data)); } catch (e) {}
}

export function resetCampaign() {
  const d = defaultCampaign();
  saveCampaign(d);
  return d;
}

/** 完成某一战役章节：解锁下一章并存档继承英雄的等级/攻防/技能/神器 */
export function recordCampaignChapterWin(chapterNum, hero, day) {
  const data = loadCampaign();
  const prev = data.cleared[chapterNum];
  if (!prev || day < prev.day) {
    data.cleared[chapterNum] = { day, heroName: hero.name || '王国英雄' };
  }
  if (chapterNum < 3 && data.unlockedChapter <= chapterNum) {
    data.unlockedChapter = chapterNum + 1;
  }
  // 跨章节继承上限保护（确保第二/三章依然有成长与挑战乐趣）
  data.carryHero = {
    classId: hero.classId || 'paladin',
    name: hero.name || '王国英雄',
    level: Math.min(8, hero.level || 1),
    atk: Math.min(14, hero.atk || 2),
    def: Math.min(14, hero.def || 2),
    mpMax: Math.min(30, hero.mpMax || 12),
    skills: { ...(hero.skills || {}) },
    artifacts: (hero.artifacts || []).slice(0, 6),
    formation: hero.formation || 'balanced',
  };
  saveCampaign(data);
  return data;
}

// ================= 三部曲章节专属中期剧情急电（第 4 天 / 第 9 天破晓触发） =================
function addArmyUnit(state, type, count) {
  const h = state.hero;
  const ex = h.army.find(a => a.type === type);
  if (ex) ex.count += count;
  else if (h.army.length < 7) h.army.push({ type, count });
  else {
    state.garrison = state.garrison || [];
    const gEx = state.garrison.find(g => g.type === type);
    if (gEx) gEx.count += count; else state.garrison.push({ type, count });
  }
}

export const CAMPAIGN_DISPATCHES = [
  {
    id: 'ch1_d4', chapter: 1, day: 4, icon: 'sword',
    title: '【第一章战报】翡翠边境的烽烟',
    desc: '斥候连夜疾驰回城：北方暗影游骑正在骚扰翡翠村镇，而城南的古矿坑刚刚清理出新的矿脉。陛下请决断今日军务重心！',
    choices: [
      {
        label: '驰援边境义勇军（精锐枪兵 ×8 + 500 经验）',
        hint: '立刻扩充前线步兵战力',
        apply: (st, ctx) => { addArmyUnit(st, 'pikeman2', 8); ctx.grantXp(500); return '边境义勇宣誓效忠：精锐枪兵 ×8 加入军团，英雄 +500 经验！'; },
      },
      {
        label: '抢采翡翠古矿脉（+1200 金币、+6 木、+6 矿）',
        hint: '加速议会大厅与核心建筑竣工',
        apply: (st) => { st.res.gold += 1200; st.res.wood += 6; st.res.ore += 6; return '古矿脉大丰收：国库 +1200 金、木材 +6、矿石 +6！'; },
      },
    ],
  },
  {
    id: 'ch1_d9', chapter: 1, day: 9, icon: 'crown',
    title: '【第一章密使】圣光大教堂的赐福',
    desc: '王都圣光大主教派来特使，赞颂你在翡翠龙岛的英勇征伐，并愿在以下两项皇家支援中择一相助：',
    choices: [
      {
        label: '接纳皇家狮鹫中队（皇家狮鹫 ×3 + 魔力全满）',
        hint: '高空飞行突击利器，攻城绝配',
        apply: (st) => { addArmyUnit(st, 'griffin2', 3); st.hero.mp = Math.max(st.hero.mp, st.hero.mpMax); return '皇家狮鹫 ×3 展翅归队，英雄魔力完全充盈！'; },
      },
      {
        label: '启迪星界侦察仪（揭晓黑龙巢穴与敌城迷雾 + 300 经验）',
        hint: '精准掌握终局目标方位',
        apply: (st, ctx) => { ctx.revealBoss(); ctx.grantXp(300); return '星界星盘照亮敌城与黑龙巢穴方位，英雄 +300 经验！'; },
      },
    ],
  },
  {
    id: 'ch2_d4', chapter: 2, day: 4, icon: 'compass',
    title: '【第二章密报】截获双王联军密函',
    desc: '前线哨骑在高原隘口截获了两名暗影亲王往来的密函与一支运粮车队。军情如火，请你即刻定夺！',
    choices: [
      {
        label: '破译双城布防图（揭晓全部敌城与龙巢 + 移动力 +5）',
        hint: '先发制人，抢占双线进攻主动权',
        apply: (st, ctx) => { ctx.revealBoss(); ctx.addMove(5); return '破译暗影布防图：双堡与龙巢全现，今日行军移动力 +5！'; },
      },
      {
        label: '突袭暗影辎重队（+1800 金币、+8 矿石）',
        hint: '大笔军费支持酒馆招将与铁匠铺器械',
        apply: (st) => { st.res.gold += 1800; st.res.ore += 8; return '成功劫获敌军辎重：国库 +1800 金、矿石 +8！'; },
      },
    ],
  },
  {
    id: 'ch2_d9', chapter: 2, day: 9, icon: 'bow',
    title: '【第二章重聚】翡翠旧部千里来投',
    desc: '听闻统帅在双王高原浴血奋战，曾在第一章追随你的翡翠老兵翻山越岭赶赴大营，士气如虹！',
    choices: [
      {
        label: '整编神射手联队（神射手 ×10）',
        hint: '双重连射火力瞬间压制敌军',
        apply: (st) => { addArmyUnit(st, 'archer2', 10); return '翡翠老兵重披战袍：神射手 ×10 编入主力军团！'; },
      },
      {
        label: '全军阅兵授勋（英雄永久 攻+1 防+1 + 400 经验）',
        hint: '历战统帅属性将跨章继承至终章',
        apply: (st, ctx) => { st.hero.atk += 1; st.hero.def += 1; ctx.grantXp(400); return '全军士气鼎沸：英雄永久 攻+1、防+1，并获 +400 经验！'; },
      },
    ],
  },
  {
    id: 'ch3_d4', chapter: 3, day: 4, icon: 'dragon',
    title: '【终章急电】焦土火山前哨的抉择',
    desc: '滚烫的熔岩灰烬席卷焦土大陆，黑龙军团的压迫感扑面而来。工匠与斥候同时呈上紧急方案：',
    choices: [
      {
        label: '熔铸远古龙炎神器（获赠一件稀有/史诗宝物）',
        hint: '快速成型强力传奇套装',
        apply: (st, ctx) => { const n = ctx.grantRandomArtifact(); return n ? `焦土锻炉锻成传奇宝物【${n}】！` : '锻炉经验充盈：英雄获 +500 经验！'; },
      },
      {
        label: '全军星界急行军（今日移动力 +6 + 魔力上限 +3）',
        hint: '抢在黑龙增援前拿下关键矿脉与秘境',
        apply: (st, ctx) => { ctx.addMove(6); st.hero.mpMax += 3; st.hero.mp += 3; return '疾风魔力灌注：今日移动力 +6、魔力上限 +3！'; },
      },
    ],
  },
  {
    id: 'ch3_d9', chapter: 3, day: 9, icon: 'trophy',
    title: '【终章号角】王座纪元的最终决战',
    desc: '帝国议会与圣殿骑士团倾尽最后底蕴驰援焦土前线，全大陆的目光正聚焦在黑龙熔岩王座之上！',
    choices: [
      {
        label: '率领圣殿重骑冲锋（圣殿骑士 ×4 + 英雄攻击 +2）',
        hint: '顶级重骑正面撕裂黑龙防线',
        apply: (st) => { addArmyUnit(st, 'champion2', 4); st.hero.atk += 2; return '圣殿骑士团倾力驰援：圣殿骑士 ×4 加入军团，英雄攻击 +2！'; },
      },
      {
        label: '开启帝国法力洪流（魔力上限 +6、魔力全满 + 2500 金币）',
        hint: '决战禁咒连发与全城终极扩军',
        apply: (st) => { st.hero.mpMax += 6; st.hero.mp = Math.max(st.hero.mp + 6, st.hero.mpMax); st.res.gold += 2500; return '帝国圣泉奔涌：魔力上限 +6、魔力全满、国库 +2500 金！'; },
      },
    ],
  },
];
