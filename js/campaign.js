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
