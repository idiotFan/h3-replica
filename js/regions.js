// ================= 奇幻大陆生态疆域命名与探索发现系统 =================
// 根据坐标与剧本将整片群岛划分为 5 大主题疆域，首次踏入新疆域时触发电影级发现横幅与探索经验奖励。
import { getLang } from './i18n.js';

export function getRegionAt(x, y, scenario = 'classic', W = 40, H = 40) {
  const rx = x / Math.max(1, W);
  const ry = y / Math.max(1, H);
  const isAshen = scenario === 'ashen';
  const isTwins = scenario === 'twin_crowns';
  const en = getLang() === 'en';

  if (rx < 0.46 && ry >= 0.54) {
    return isAshen
      ? { id: 'royal_heartland', name: en ? 'Ashen Dawn Outpost' : '灰烬黎明前哨', sub: en ? 'The last royal bastion raised along the scorched coast' : '王室远征军在焦土海岸筑起的最后壁垒', color: '#fb923c' }
      : { id: 'royal_heartland', name: en ? 'Royal Emerald Valley' : '王室翡翠河谷', sub: en ? 'Lush meadows beneath the towering blue-and-gold spires of your capital' : '微风拂过丰饶草甸与圣光主城高耸的蓝金塔楼', color: '#4ade80' };
  }
  if (rx >= 0.56 && ry < 0.44) {
    return {
      id: 'dragon_wastes',
      name: isAshen ? (en ? 'Molten Dragon Caldera' : '熔岩焚天龙域') : (en ? 'Ancient Dragon Wastes' : '远古黑龙焦域'),
      sub: en ? 'Scorching volcanic spires where the millennial Black Dragon slumbers' : '焦灼热浪与黑曜尖峰间沉睡着千年巨龙霸主',
      color: '#f87171',
    };
  }
  if (rx < 0.48 && ry < 0.46) {
    return {
      id: 'shadow_marches',
      name: isTwins ? (en ? 'Northern Citadel Marches' : '北境亲王要塞群') : (en ? 'Northern Shadow Marches' : '北方暗影边疆'),
      sub: en ? 'Shadow-patrolled highland passes rich in mines and ancient shrines' : '暗影军团巡弋的高原隘口，蕴藏丰富矿脉与古老秘境',
      color: '#c084fc',
    };
  }
  if (rx >= 0.52 && ry >= 0.52) {
    return isTwins
      ? { id: 'sunlit_coast', name: en ? 'Twin-Crown Highlands' : '双王南疆高地', sub: en ? 'A rugged highland plateau crowned by the second enemy fortress' : '第二座暗影城堡雄踞的险峻高地，战鼓雷鸣不息', color: '#fbbf24' }
      : { id: 'sunlit_coast', name: en ? 'Sunlit Sapphire Peninsula' : '碧海金沙半岛', sub: en ? 'Wind-swept southern coves hiding lost vaults and coastal wonders' : '海鸥盘旋的南境海岸，隐匿着神秘奇观与失落宝库', color: '#38bdf8' };
  }
  return isAshen
    ? { id: 'emerald_heart', name: en ? 'Scorched Rift Heartland' : '焦土裂谷腹地', sub: en ? 'Ancient obelisks and mythic relics scattered across magma rifts' : '上古方尖碑与失落神器散落于熔岩裂缝深处', color: '#f59e0b' }
    : { id: 'emerald_heart', name: en ? 'Whispering Heartwood' : '岛心耳语古林', sub: en ? 'The emerald heart of the archipelago where the Grail awaits awakening' : '幽深密林环抱的群岛心脏，传说圣杯的光芒静候觉醒', color: '#34d399' };
}
