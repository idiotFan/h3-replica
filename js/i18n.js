// ================= Steam 全球发行双语框架（简体中文 / English 无缝切换） =================
// 默认简体中文（zh），可在标题页与设置面板一键切换英文界面（en）面向 Steam 全球玩家

const LANG_KEY = 'homm_lang';
let currentLang = (() => {
  try {
    const q = new URLSearchParams(location.search).get('lang');
    if (q === 'en' || q === 'zh') return q;
    return localStorage.getItem(LANG_KEY) === 'en' ? 'en' : 'zh';
  } catch (e) { return 'zh'; }
})();

const DICT = {
  // 标题画面
  'start.badge':    { zh: 'HEROES OF MIGHT & MAGIC 3D · 王座纪元', en: 'HEROES OF MIGHT & MAGIC 3D · AGE OF THRONES' },
  'start.sub':      { zh: '奇幻大地图探索 · 城镇建设 · 多英雄史诗 · 六边形回合制战术', en: '3D Fantasy Exploration · Town Building · Multi-Hero Epic · Hex Tactical Combat' },
  'start.scen':     { zh: '选择战役剧本', en: 'SELECT CAMPAIGN SCENARIO' },
  'start.hero':     { zh: '选择起始英雄', en: 'SELECT STARTING HERO' },
  'start.diffTip':  { zh: '选择难度 · 启程征战', en: 'CHOOSE DIFFICULTY · EMBARK' },
  'start.easy':     { zh: '简单', en: 'Easy' },
  'start.easySub':  { zh: '轻松探索', en: 'Relaxed' },
  'start.norm':     { zh: '普通', en: 'Normal' },
  'start.normSub':  { zh: '标准体验', en: 'Balanced' },
  'start.hard':     { zh: '困难', en: 'Hard' },
  'start.hardSub':  { zh: '硬核策略', en: 'Hardcore' },
  'start.continue': { zh: '继续上次征程', en: 'Continue Campaign' },
  'start.campaign': { zh: '⚔ 剧情战役', en: '⚔ Campaign' },
  'start.arena':    { zh: '🗼 无尽试炼塔', en: '🗼 Arena Tower' },
  'start.codex':    { zh: '图鉴百科', en: 'Codex' },
  'start.ach':      { zh: '生涯成就', en: 'Achievements' },
  'start.help':     { zh: '玩法指南', en: 'Guide' },
  'start.seed':     { zh: '地图种子', en: 'Map Seed' },

  // 顶部与地图 HUD
  'res.gold':       { zh: '金币', en: 'Gold' },
  'res.wood':       { zh: '木材', en: 'Wood' },
  'res.ore':        { zh: '矿石', en: 'Ore' },
  'top.castle':     { zh: '城堡', en: 'Castle' },
  'top.hero':       { zh: '英雄', en: 'Hero' },
  'top.kingdom':    { zh: '王国', en: 'Kingdom' },
  'top.codex':      { zh: '图鉴', en: 'Codex' },
  'top.ach':        { zh: '成就', en: 'Awards' },
  'top.settings':   { zh: '设置', en: 'Settings' },
  'top.endturn':    { zh: '结束回合 (空格)', en: 'End Turn (Space)' },
  'qt.title':       { zh: '战役目标', en: 'Campaign Goals' },
  'hero.adv':       { zh: '冒险法术 (M)', en: 'Adv. Magic (M)' },
  'hero.center':    { zh: '定位英雄', en: 'Focus Hero' },
  'hero.undo':      { zh: '撤销移动', en: 'Undo Move' },
  'hint.map':       { zh: '左键移动 · WASD平移 · Q/E旋转 · C城堡 H英雄 M魔法 T沙盘 K王国 · 空格结束回合 · F1帮助', en: 'Click Move · WASD Pan · Q/E Orbit · C Castle H Hero M Magic T Map K Kingdom · Space End Turn · F1 Help' },

  // 战场 HUD
  'bat.wait':       { zh: '等待 (W)', en: 'Wait (W)' },
  'bat.defend':     { zh: '防御 (D)', en: 'Defend (D)' },
  'bat.spell':      { zh: '魔法书 (S)', en: 'Spellbook (S)' },
  'bat.ult':        { zh: '绝技 (E)', en: 'Ultimate (E)' },
  'bat.auto':       { zh: '自动 (A)', en: 'Auto (A)' },
  'bat.quick':      { zh: '速战 (Q)', en: 'Quick (Q)' },
  'bat.retreat':    { zh: '撤退 (R)', en: 'Retreat (R)' },
  'bat.log':        { zh: '日志(L)', en: 'Log(L)' },
  'bat.cam':        { zh: '视角(V)', en: 'Cam(V)' },
  'bat.threat':     { zh: '威胁(T)', en: 'Threat(T)' },
  'hero.report':    { zh: '📊 战报', en: '📊 Reports' },
  'hero.sleep':     { zh: '💤 休整', en: '💤 Sleep' },
  'photo.exit':     { zh: '📷 纯净摄影模式 · 按 P / ESC 或点击此处恢复界面', en: '📷 Photo Mode · Press P / ESC or Click to Restore HUD' },
  'adv.title':      { zh: '冒险法术 · 大地图战略魔典', en: 'Adventure Magic · World Map Grimoire' },
  'set.sfxTest':    { zh: '🔊 试听', en: '🔊 Test' },
  'set.export':     { zh: '导出 JSON', en: 'Export JSON' },
  'set.import':     { zh: '导入 JSON', en: 'Import JSON' },
  'set.returnTitle':{ zh: '返回主菜单', en: 'Main Menu' },

  // 动态内容英文映射（剧本 / 英雄 / 词条）
  'scen.classic':      { zh: '翡翠龙岛', en: 'Emerald Isle' },
  'scen.twin_crowns':  { zh: '双王争霸', en: 'Twin Crowns' },
  'scen.ashen':        { zh: '焦土远征', en: 'Ashen Crusade' },
  'scen.skirmish':     { zh: '极速遭遇战', en: 'Blitz Skirmish' },
  'scentag.classic':     { zh: '经典战役', en: 'Classic Saga' },
  'scentag.twin_crowns': { zh: '大规模战争', en: 'Grand War' },
  'scentag.ashen':       { zh: '硬核挑战', en: 'Hardcore' },
  'scentag.skirmish':    { zh: '15分钟快节奏', en: '15-Min Fast' },
  'scendesc.classic':    { zh: '平衡的奇幻群岛：探索森林与矿脉、建设雄城、迎击北方暗影领主并征服东北黑龙巢穴。', en: 'Balanced fantasy archipelago: explore forests & mines, build your citadel, repel shadow lords, and slay the Black Dragon.' },
  'scendesc.twin_crowns':{ zh: '两座敌方城堡南北夹击，资源更为富饶，需要多英雄双线作战才能笑到最后。', en: 'Two enemy citadels besiege from north and east with richer mines — master multi-hero strategy to prevail.' },
  'scendesc.ashen':      { zh: '焦土大陆强敌环伺，守军更强但遍布传奇神器，献给热爱硬核战术的统帅。', en: 'A scorched continent teeming with fierce foes and mythic relics, crafted for veteran tactical commanders.' },
  'scendesc.skirmish':   { zh: '开局坐拥丰厚资源与精锐兵团，直奔高强度攻防对抗，适合一局爽快速战。', en: 'Start rich with elite forces ready for immediate high-tempo siege & tactical showdowns.' },
  'cls.paladin':       { zh: '罗兰德', en: 'Roland' },
  'cls.archmage':      { zh: '索姆拉', en: 'Solmyr' },
  'cls.ranger':        { zh: '格鲁', en: 'Gelu' },
  'cls.warlord':       { zh: '泰泽', en: 'Tazar' },
  'clstag.paladin':    { zh: '圣殿骑士', en: 'Paladin' },
  'clstag.archmage':   { zh: '奥术大法师', en: 'Archmage' },
  'clstag.ranger':     { zh: '翡翠游侠', en: 'Ranger' },
  'clstag.warlord':    { zh: '狮鹫领主', en: 'Warlord' },
  'clsdesc.paladin':   { zh: '枪兵/剑士系攻防 +1，初始习得【领导术 Lv.1】', en: 'Pikeman/Swordsman ATK & DEF +1, starts with Leadership Lv.1' },
  'clsdesc.archmage':  { zh: '初始魔力 +6，法术伤害 +20%，初始习得【魔力 Lv.1】', en: 'Starting MP +6, Spell Power +20%, starts with Sorcery Lv.1' },
  'clsdesc.ranger':    { zh: '每日移动力 +2，弓箭手远程伤害 +20%，初始习得【后勤学 Lv.1】', en: 'Daily Move +2, Archer Ranged DMG +20%, starts with Logistics Lv.1' },
  'clsdesc.warlord':   { zh: '英雄攻击 +2，狮鹫/骑士系伤害 +15%，初始习得【进攻术 Lv.1】', en: 'Hero ATK +2, Griffin & Champion DMG +15%, starts with Offense Lv.1' },
  'ult.holy_rally':    { zh: '圣光号令', en: 'Holy Rally' },
  'ult.arcane_surge':  { zh: '星界涌流', en: 'Arcane Surge' },
  'ult.arrow_rain':    { zh: '穿云箭雨', en: 'Arrow Rain' },
  'ult.iron_charge':   { zh: '铁血冲锋', en: 'Iron Charge' },
  'bat.autoStop':      { zh: '停止自动 (A)', en: 'Stop Auto (A)' },
  'bat.spellShort':    { zh: '魔法书(S)', en: 'Spells(S)' },
  'bat.used':          { zh: '已用', en: 'Used' },
  'bat.ally':          { zh: '我方', en: 'Ally' },
  'bat.enemy':         { zh: '敌方', en: 'Enemy' },
  'bat.form':          { zh: '变阵', en: 'Form' },
  'map.worldmap':      { zh: '沙盘 T', en: 'Map T' },
  'mut.ironman':       { zh: '☠ 铁人模式', en: '☠ Ironman' },
  'mut.blitz_wealth':  { zh: '✦ 黄金时代', en: '✦ Golden Age' },
  'mut.dragon_fury':    { zh: '🔥 巨龙狂潮', en: '🔥 Dragon Fury' },
  'mut.fogless':        { zh: '👁 全图洞察', en: '👁 All-Seeing' },
  'mut.arcane_surge':   { zh: '✨ 法力狂潮', en: '✨ Arcane Surge' },
  'mut.elite_vanguard': { zh: '⚔ 精锐先锋', en: '⚔ Elite Vanguard' },
  'codex.title':       { zh: '英雄无敌百科图鉴', en: 'Encyclopedia Codex' },
  'camp.title':        { zh: '剧情战役 · 《王座纪元三部曲》', en: 'Story Campaign · Age of Thrones Trilogy' },
  'arena.title':       { zh: '无尽试炼塔 · 肉鸽爬塔竞技场', en: 'Endless Arena Tower · Roguelite Gauntlet' },
  'castle.title':      { zh: '王国城堡', en: 'Royal Castle' },
  'kingdom.title':     { zh: '王国总览', en: 'Kingdom Overview' },
  'ach.title':         { zh: '生涯成就与名人堂', en: 'Achievements & Hall of Fame' },
  'hero.move':         { zh: '移动力', en: 'Move' },
  'hero.atk':          { zh: '攻', en: 'ATK' },
  'hero.def':          { zh: '防', en: 'DEF' },
  'hero.mp':           { zh: '魔法', en: 'MP' },
  'hero.arts':         { zh: '宝物', en: 'Relics' },
  'bat.roundFmt':      { zh: '第 {n} 回合', en: 'Round {n}' },
  'spell.title':       { zh: '魔法书', en: 'Spellbook' },
  'school.all':        { zh: '全部', en: 'All' },
  'school.fire':       { zh: '火系', en: 'Fire' },
  'school.water':      { zh: '水系', en: 'Water' },
  'school.air':        { zh: '气系', en: 'Air' },
  'school.earth':      { zh: '土系', en: 'Earth' },

  // 核心弹窗双语支持（城堡 / 英雄 / 设置 / 百科 / 快捷键 / 冒险魔法）
  'castle.tab.recruit': { zh: '招募与升级', en: 'Recruit & Upgrade' },
  'castle.tab.build':   { zh: '城镇建设', en: 'Town Hall' },
  'castle.tab.tavern':  { zh: '酒馆招将', en: 'Tavern' },
  'castle.tab.market':  { zh: '市场与铁匠铺', en: 'Market & Smith' },
  'hero.sec.stats':     { zh: '核心属性', en: 'Core Attributes' },
  'hero.sec.skills':    { zh: '已习得技能', en: 'Learned Skills' },
  'hero.sec.relics':    { zh: '宝物与传奇套装', en: 'Relics & Legendary Sets' },
  'hero.sec.army':      { zh: '麾下军团', en: 'Army Roster' },
  'hero.btn.tidy':      { zh: '一键整编', en: 'Auto-Sort' },
  'codex.tab.units':    { zh: '兵种与特技', en: 'Units & Traits' },
  'codex.tab.spells':   { zh: '魔法典籍', en: 'Spell Grimoire' },
  'codex.tab.arts':     { zh: '传奇宝物', en: 'Relics' },
  'codex.tab.lands':    { zh: '大陆奇观', en: 'Landmarks' },
  'codex.tab.heroes':   { zh: '传奇英雄', en: 'Heroes' },
  'codex.tab.skills':   { zh: '技能宗师', en: 'Skills' },
  'set.title':          { zh: '系统设置', en: 'System Settings' },
  'set.mute':           { zh: '全局静音', en: 'Master Mute' },
  'set.vol':            { zh: '主音量 / 音乐 / 音效', en: 'Master / Music / SFX' },
  'set.quality':        { zh: '画面品质', en: 'Graphics Quality' },
  'set.daylock':        { zh: '昼夜循环', en: 'Day / Night Cycle' },
  'set.cb':             { zh: '无障碍配色（色盲高对比蓝/橙棋盘）', en: 'Colorblind High-Contrast Mode (Blue/Orange)' },
  'set.uiscale':        { zh: '界面缩放（高分屏/掌机适配）', en: 'UI Scale (HiDPI / Steam Deck)' },
  'set.savefile':       { zh: '存档文件', en: 'Save File Export' },
  'hk.title':           { zh: '快捷键与核心机制速查 (F1)', en: 'Controls & Hotkeys Reference (F1)' },
  'ui.close':           { zh: '关闭', en: 'Close' },
  'ui.back':            { zh: '返回主界面', en: 'Back to Title' },
  'castle.leave':       { zh: '离开城堡', en: 'Leave Castle' },
  'skirmish.open':      { zh: '⚔ 自定义战术演武场', en: '⚔ Custom Tactical Skirmish' },
  'skirmish.title':     { zh: '自定义战术演武场 · 自由沙盘对决', en: 'Custom Tactical Skirmish · Free Battle Sandbox' },
  'skirmish.rand':      { zh: '🎲 随机史诗对局', en: '🎲 Random Epic Duel' },
  'skirmish.go':        { zh: '⚔ 立即开战', en: '⚔ Launch Battle' },
  'skirmish.back':      { zh: '返回试炼塔', en: 'Back to Tower' },
  'kingdom.might':      { zh: '帝国总战力', en: 'Empire Total Might' },
  'kingdom.roster':     { zh: '在编英雄军团总览', en: 'Active Hero Legion Roster' },
  'kingdom.advisor':    { zh: '皇家军师建言', en: 'Royal Advisor Counsel' },
  'camp.reset':         { zh: '重置战役进度', en: 'Reset Campaign' },

  // 第三轮 Steam 全球化双语深化（战斗日志/英雄档案/图鉴/成就/续行）
  'bl.all':             { zh: '全部', en: 'All' },
  'bl.combat':          { zh: '交锋', en: 'Combat' },
  'bl.ally':            { zh: '我方', en: 'Ally' },
  'bl.enemy':           { zh: '敌方', en: 'Foe' },
  'bl.spell':           { zh: '法术', en: 'Magic' },
  'hero.stat.atk':      { zh: '攻击', en: 'Attack' },
  'hero.stat.def':      { zh: '防御', en: 'Defense' },
  'hero.stat.mp':       { zh: '魔法值', en: 'Mana' },
  'hero.stat.move':     { zh: '移动力', en: 'Movement' },
  'hero.stat.ml':       { zh: '士气 / 幸运', en: 'Morale / Luck' },
  'hero.stat.sp':       { zh: '法术增幅', en: 'Spell Power' },
  'hero.form.title':    { zh: '战场出阵阵型', en: 'Battle Formation' },
  'hero.next':          { zh: '切换下一位英雄', en: 'Next Hero' },
  'hero.continueRoute': { zh: '🧭 续行 (G)', en: '🧭 Resume (G)' },
  'codex.search':       { zh: '🔍 输入关键词快速检索（如：飞行、次元之门、龙之圣殿、套装…）', en: '🔍 Search codex (e.g. Flying, Portal, Dragon, Set…)' },
  'codex.clear':        { zh: '✕ 清空', en: '✕ Clear' },
  'ach.tab.all':        { zh: '全部', en: 'All' },
  'ach.tab.unlocked':   { zh: '已解锁', en: 'Unlocked' },
  'ach.tab.locked':     { zh: '未解锁', en: 'Locked' },
  'ach.tab.legendary':  { zh: '👑 传说成就', en: '👑 Legendary' },
  'ach.stat.wins':      { zh: '战役通关 / 最快', en: 'Victories / Best' },
  'ach.stat.camp':      { zh: '三部曲剧情', en: 'Campaign' },
  'ach.stat.arena':     { zh: '试炼塔纪录', en: 'Arena Best' },
  'ach.stat.combat':    { zh: '总击杀 / 施法', en: 'Kills / Casts' },

  // 第四轮 Steam 演武场/城堡/战场工具提示深化
  'sk.terrain':         { zh: '战场地形：', en: 'Arena Biome:' },
  'sk.scale':           { zh: '我军规模：', en: 'Army Scale:' },
  'sk.class':           { zh: '统帅职业：', en: 'Commander:' },
  'sk.wm':              { zh: '战争器械：', en: 'War Machines:' },
  'sk.ally':            { zh: '🛡 我方军团', en: '🛡 Your Legion' },
  'sk.foe':             { zh: '☠ 敌方军团', en: '☠ Enemy Legion' },
  'sk.power':           { zh: '战力', en: 'Power' },
  'sk.share':           { zh: '📋 分享码', en: '📋 Share Code' },
  'sk.import':          { zh: '📥 导入', en: '📥 Import' },
  'castle.builtCount':  { zh: '✦ 城镇竣工', en: '✦ Town Built' },
  'hero.revisit':       { zh: '✦ 重访', en: '✦ Revisit' },
  'set.hotkeys':        { zh: '📖 F1 键位指南', en: '📖 F1 Hotkeys' },

  // 第五轮 商业级战术手感、战前布阵、夹击包抄、警戒预警与 Q/E 镜头环绕
  'bat.tactics':        { zh: '战前布阵 / 点友军换位', en: 'Tactics / Click Ally' },
  'bat.tacticsTitle':   { zh: '首回合行动前：点击一键切换阵型（均衡/铁壁护弓/先锋突击），或直接左键点击我方部队自由换位 / 调至前两列', en: 'Pre-battle Tactics (Round 1): Click to cycle formation, or click allied units on the hex grid to swap / reposition in cols 1–2' },
  'tt.tacticsTip':      { zh: '🛡 战前战术布阵：左键点击可自由换位或调整至前两列', en: '🛡 Pre-battle Tactics: Left-click to swap with an ally or reposition to cols 1–2' },
  'tt.tacticsSelected': { zh: '🛡 战前战术布阵（已选中）：点前两列空位调位，或点另一友军互换', en: '🛡 Tactics Selected: Click empty col 1–2 hex to move, or another ally to swap' },
  'tt.tacticsDrop':     { zh: '🛡 战术布阵落位点', en: '🛡 Tactics Deployment Hex' },
  'tt.tacticsDropDesc': { zh: '✔ 点击将【{name}】调整至此格（不消耗行动）', en: '✔ Click to deploy [{name}] here (free action)' },
  'tt.flankBonus':      { zh: '⚔ 夹击包抄+12%：侧翼合围触发战术增伤！', en: '⚔ Flanking +12%: Side/rear pincer tactical bonus!' },
  'bat.flank':          { zh: '夹击包抄+12%', en: 'Flanking +12%' },
  'map.ambushWarn':     { zh: '⚔ 埋伏预警：路线途经【{name}】警戒圈，将被拦截开战！', en: '⚔ Ambush Warning: Path crosses [{name}] guard zone — battle will trigger!' },
  'map.ambushTitle':    { zh: '⚠ 警戒行军路线', en: '⚠ Guarded March Route' },
  'cam.orbitKey':       { zh: 'WASD / Q·E', en: 'WASD / Q·E' },
  'cam.orbitDesc':      { zh: '平滑平移镜头 / Q·E 键丝滑环绕旋转视角', en: 'Smooth Camera Pan / Q & E Orbit Rotation' },
  'hk.tacticsKey':      { zh: '首回合点友军', en: 'R1 Click Ally' },
  'hk.tacticsDesc':     { zh: '战前战术布阵：自由换位或调整至前两列 · 侧翼近战触发夹击+12%', en: 'Pre-battle Tactics: Swap allies or move to cols 1–2 · Flanking +12%' },

  // 第六轮 战场头顶直觉预览、无反击徽章与大地图四档威胁评级
  'threat.easy':        { zh: '🟢 轻松碾压', en: '🟢 Trivial' },
  'threat.even':        { zh: '🟡 旗鼓相当', en: '🟡 Even Match' },
  'threat.hard':        { zh: '🟠 劲敌警示', en: '🟠 Challenging' },
  'threat.deadly':      { zh: '🔴 极度危险', en: '🔴 Deadly' },
  'stk.noRetal':        { zh: '无反', en: 'NoRet' },
  'stk.noRetalTip':     { zh: '本回合已反击', en: 'Retaliation already spent this round' },
  'stk.wipe':           { zh: '💥 全歼!', en: '💥 WIPE!' },
  'stk.flankShort':     { zh: '⚡夹击', en: '⚡Flank' },

  // 第七轮 商业级战报殿堂、MVP 聚焦、行动队列悬停详解与战果呈现
  'br.title':           { zh: '帝国战报详析', en: 'Imperial Battle Report' },
  'br.mvp':             { zh: '👑 全场 MVP', en: '👑 Battle MVP' },
  'br.lossless':        { zh: '🌟 零伤亡完美大捷！', en: '🌟 Flawless Victory!' },
  'br.victory':         { zh: '⚔ 凯旋大捷', en: '⚔ Glorious Victory' },
  'br.defeat':          { zh: '☠ 惜败重整', en: '☠ Valiant Defeat' },
  'br.squadBreakdown':  { zh: '参战军团输出与战损明细', en: 'Squad Damage & Casualty Breakdown' },
  'br.dmgShare':        { zh: '伤害占比', en: 'DMG Share' },
  'br.rounds':          { zh: '回合', en: 'Rounds' },
  'br.kills':           { zh: '歼敌', en: 'Kills' },
  'br.totalDmg':        { zh: '总输出', en: 'Total DMG' },
  'br.goldLoot':        { zh: '金币', en: 'Gold' },
  'br.xpGain':          { zh: '经验', en: 'XP' },
  'q.retalReady':       { zh: '✓ 可反击', en: '✓ Retaliation Ready' },
  'q.retalInf':         { zh: '✓ 无限反击', en: '✓ Unlimited Retaliation' },
  'q.retalSpent':       { zh: '✕ 本回合已消耗反击', en: '✕ Retaliation Spent' },
  'q.buffs':            { zh: '当前状态', en: 'Active Effects' },

  // 第八轮 Wave 5 商业级战前布阵浮带、战术荣誉勋章与丝滑镜头
  'bat.tacticsRibbon':  { zh: '🛡 战前布阵 · 点击友军互换站位或点前两列调位', en: '🛡 Pre-Battle Tactics · Click Allies to Swap or Cols 1–2 to Deploy' },
  'br.medal.flank':     { zh: '⚡ 夹击破敌', en: '⚡ Flanking Strike' },
  'br.medal.joust':     { zh: '🏇 骑枪破阵', en: '🏇 Jousting Charge' },
  'br.medal.smite':     { zh: '✦ 天界裁决', en: '✦ Celestial Smite' },
  'br.medal.siege':     { zh: '🏰 破城先锋', en: '🏰 Siege Breacher' },
  'br.medal.flawless':  { zh: '☀ 零伤亡大捷', en: '☀ Flawless Victory' },
  'br.medalsTitle':     { zh: '战术荣誉勋章', en: 'Tactical Medals' },
  'cam.classic':        { zh: '标准战术视角', en: 'Classic Isometric' },
  'cam.low':            { zh: '电影低空英雄视角', en: 'Dramatic Low Action' },
  'cam.high':           { zh: '高空全局棋盘视角', en: 'High Tactical Overhead' },

  // 第九轮 Wave 6 图鉴筛选/六维条、元素法术书、自动战斗徽章与星象周报
  'cdx.uf.all':         { zh: '全部', en: 'All' },
  'cdx.uf.base':        { zh: '王国基础', en: 'Kingdom Core' },
  'cdx.uf.elite':       { zh: '精锐进阶', en: 'Elite & Mythic' },
  'cdx.uf.wild':        { zh: '野怪首领', en: 'Monsters & Boss' },
  'cdx.stat.hp':        { zh: '生命', en: 'HP' },
  'cdx.stat.atk':       { zh: '攻击', en: 'ATK' },
  'cdx.stat.def':       { zh: '防御', en: 'DEF' },
  'cdx.stat.spd':       { zh: '速度', en: 'SPD' },
  'sp.scope.single':    { zh: '单体', en: 'Single' },
  'sp.scope.blast7':    { zh: '7格爆炸', en: '7-Hex Blast' },
  'sp.scope.ring6':     { zh: '6格冰环', en: '6-Hex Ring' },
  'sp.scope.inferno2':  { zh: '2格火海', en: '2-Hex Inferno' },
  'sp.scope.chain3':    { zh: '3目标连锁', en: '3-Target Chain' },
  'sp.scope.all':       { zh: '全军', en: 'All Allies' },
  'sp.shortfall':       { zh: '缺 {n} MP', en: 'Need +{n} MP' },
  'bat.autoBanner':     { zh: '🤖 AI 自动指挥中 · 按 A 接管', en: '🤖 Auto-Battle Active · Press A to Take Over' },
  'week.kicker':        { zh: '星象宣谕 · 第 {m} 月 第 {w} 周', en: 'ASTROLOGERS PROCLAIM · MONTH {m} WEEK {w}' },

  // 第十轮 Wave 7 战场右键部队战术档案、传奇套装共鸣与交响音画
  'dos.ally':           { zh: '我方战团', en: 'Allied Stack' },
  'dos.enemy':          { zh: '敌方军团', en: 'Enemy Stack' },
  'dos.topHp':          { zh: '顶兵生命', en: 'Top Unit HP' },
  'dos.totalHp':        { zh: '总生命池', en: 'Total Stack HP' },
  'dos.dmg':            { zh: '伤害', en: 'DMG' },
  'dos.retal':          { zh: '剩余反击', en: 'Retaliations' },
  'dos.retalInf':       { zh: '∞ 无限', en: '∞ Unlimited' },
  'dos.ammo':           { zh: '远程弹药', en: 'Ammo' },
  'dos.ammoInf':        { zh: '∞ 无限弹药', en: '∞ Unlimited' },
  'dos.melee':          { zh: '近战单位', en: 'Melee Unit' },
  'dos.battleDmg':      { zh: '本战累计输出', en: 'Battle DMG' },
  'dos.buffsTitle':     { zh: '当前战场状态与增益', en: 'Active Buffs & Debuffs' },
  'dos.noBuffs':        { zh: '当前无活跃法术增益或减益', en: 'No active spell buffs or debuffs' },
  'dos.roundsLeft':     { zh: '剩 {n} 回合', en: '{n} rds left' },
  'dos.traitsTitle':    { zh: '兵种特技与战场协同', en: 'Unit Traits & Synergy' },
  'dos.close':          { zh: '返回战场', en: 'Return to Battle' },
  'hero.set.active':    { zh: '套装共鸣已激活', en: 'Set Resonance Active' },
  'hero.set.partial':   { zh: '缺另一件激活套装', en: '1 Piece Needed for Set' },

  // 第十一轮 Wave 8 疆域发现典藏横幅与战场地形战术提示
  'region.prefix':        { zh: '发现新疆域', en: 'New Region' },
  'region.reward':        { zh: '✦ 探索奖励 +{xp} 经验', en: '✦ Discovery Bonus +{xp} XP' },
  'tt.hexStepClaim':      { zh: '✔ 当前单位可直接进驻占领', en: '✔ Active unit can move here to claim' },
  'tt.wallTitle':         { zh: '🏰 守城城墙 {hp}/2', en: '🏰 Fortress Wall {hp}/2' },
  'tt.wallDesc':          { zh: '坚固城墙阻挡陆军通行；己方投石车每回合自动轰击，2 发即可轰塌缺口（飞行兵种可直越）。', en: 'Blocks ground units; your Catapult breaches it in 2 hits (flyers pass freely).' },
  'tt.wallBreachedTitle': { zh: '🧱 已轰塌城墙缺口', en: '🧱 Breached Wall Gap' },
  'tt.wallBreachedDesc':  { zh: '投石车已轰开缺口，我方陆军可直接长驱直入！', en: 'Breached by Catapult — ground troops can march right through!' },
  'tt.moatTitle':         { zh: '🌊 护城河', en: '🌊 Castle Moat' },
  'tt.moatDesc':          { zh: '非飞行陆军踏入将立即停步并遭暗桩刺伤！飞行兵种可飞越，中路木质吊桥可安全通过。', en: 'Ground units stop and suffer spike damage! Flyers cross freely; central drawbridge is safe.' },

  // 第十二轮 Wave 9 战场施法瞄准条、任务目标镜头飞跃、英雄栏快捷切换胶囊
  'scb.cancel':           { zh: '取消 (右键)', en: 'Cancel (RMB)' },
  'scb.aimEnemy':         { zh: '🎯 点击敌方目标施放', en: '🎯 Click enemy target to cast' },
  'scb.aimAlly':          { zh: '✦ 点击友军目标施放', en: '✦ Click allied target to cast' },
  'scb.aimAoe':           { zh: '🎯 悬停战场预览法术范围，点击施放', en: '🎯 Hover grid to preview AoE, click to cast' },
  'scb.aimAllAllies':     { zh: '☀ 点击任意友军施放全军祈祷 ({n} 支友军)', en: '☀ Click any ally to buff all {n} allies' },
  'scb.aoeHitFoe':        { zh: '🔥 将命中 {n} 支敌军', en: '🔥 Will hit {n} enemy stack(s)' },
  'scb.aoeZeroFoe':       { zh: '🎯 当前范围未覆盖敌军', en: '🎯 No enemies in blast radius' },
  'scb.aoeWarnAlly':      { zh: '⚠ 注意：波及 {n} 支友军!', en: '⚠ Caution: Hits {n} ally stack(s)!' },
  'scb.aoeSafe':          { zh: '✓ 无友军误伤', en: '✓ No friendly fire' },
  'scb.chainHit':         { zh: '⚡ 连锁命中 {n} 支敌军', en: '⚡ Chains across {n} enemy stack(s)' },
  'scb.targetOne':        { zh: '🎯 目标：{name}', en: '🎯 Target: {name}' },
  'scb.immuneDragon':     { zh: '🛡 黑龙魔法免疫！', en: '🛡 Black Dragon: Magic Immune!' },
  'scb.immuneUndead':     { zh: '💀 亡灵免疫失明！', en: '💀 Undead immune to Blind!' },
  'scb.pot.haste':        { zh: '友军速度 +3', en: 'Ally SPD +3' },
  'scb.pot.slow':         { zh: '敌军速度减半 (3回合)', en: 'Halve Enemy SPD (3 rds)' },
  'scb.pot.bless':        { zh: '最大伤害 +20% (4回合)', en: 'Max DMG +20% (4 rds)' },
  'scb.pot.shield':       { zh: '近战减伤 -30% (4回合)', en: 'Melee DMG -30% (4 rds)' },
  'scb.pot.bloodlust':    { zh: '攻击 +4 · 近战 +15% (3回合)', en: 'ATK +4 · Melee +15% (3 rds)' },
  'scb.pot.blind':        { zh: '目标失明禁动 (2回合)', en: 'Blind Target (2 rds)' },
  'qt.flyTip':            { zh: '点击平滑飞跃镜头定位目标', en: 'Click to smoothly fly camera to objective' },
  'qt.castleTip':         { zh: '点击打开城堡建设与招募', en: 'Click to open Castle & Barracks' },
  'qt.fogCompass':        { zh: '🧭 【{name}】尚在【{dir}】迷雾深处，已沿方位微移视野！', en: '🧭 [{name}] lies in unexplored fog to the [{dir}] — camera nudged toward it!' },
  'qt.dir.N':             { zh: '正北', en: 'North' },
  'qt.dir.NE':            { zh: '东北', en: 'Northeast' },
  'qt.dir.E':             { zh: '正东', en: 'East' },
  'qt.dir.SE':            { zh: '东南', en: 'Southeast' },
  'qt.dir.S':             { zh: '正南', en: 'South' },
  'qt.dir.SW':            { zh: '西南', en: 'Southwest' },
  'qt.dir.W':             { zh: '正西', en: 'West' },
  'qt.dir.NW':            { zh: '西北', en: 'Northwest' },
  'hero.rosterTip':       { zh: '点击切换英雄 · 快捷键 Tab / N / 1-3', en: 'Click to switch hero · Keys Tab / N / 1-3' },

  // 第十三轮 Wave 10 技能三晶阶位与宗师质变、史诗战役三部曲进程条、无尽试炼塔与演武场视觉升级
  'skill.tier.basic':     { zh: '初级', en: 'Basic' },
  'skill.tier.adv':       { zh: '高级', en: 'Advanced' },
  'skill.tier.exp':       { zh: '宗师', en: 'Expert' },
  'skill.gmTag':          { zh: '✦ 宗师质变', en: '✦ Grandmaster' },
  'skill.gmReady':        { zh: '✦ 本次解锁宗师质变', en: '✦ Unlocks Grandmaster Perk' },
  'camp.stepper.ch1':     { zh: '第一章 翡翠破晓', en: 'Ch.1 Emerald Dawn' },
  'camp.stepper.ch2':     { zh: '第二章 双王之影', en: 'Ch.2 Twin Crowns' },
  'camp.stepper.ch3':     { zh: '终章 焦土终焉', en: 'Finale Ashen Throne' },
  'camp.decree':          { zh: '✦ 皇室战前诏令（三选一开局赏赐）', en: '✦ Royal Pre-War Decree (Pick 1 Bonus)' },
  'arena.milestones':     { zh: '3/6/9 层突破 · 试炼塔里程碑', en: '3/6/9F Breakthrough · Tower Milestones' },
  'sk.powerBalance':      { zh: '双方实时战力天平', en: 'Live Army Power Balance' },

  // 第十四轮 Wave 11 王国作战室经济总览、酒馆/市场/铁匠铺与战斗日志分类筛选
  'kw.daily':             { zh: '/天', en: '/d' },
  'kw.weekly':            { zh: '/周', en: '/wk' },
  'kw.treasury':          { zh: '国库与周产总览', en: 'Treasury & Weekly Projection' },
  'kw.mines':             { zh: '控制矿脉', en: 'Mines Held' },
  'kw.forts':             { zh: '控制要塞', en: 'Citadels' },
  'kw.garrison':          { zh: '城堡驻军', en: 'Garrison' },
  'kw.activeHero':        { zh: '★ 当前', en: '★ Active' },
  'kw.focus':             { zh: '📍 定位', en: '📍 Focus' },
  'kw.switch':            { zh: '⚔ 切换', en: '⚔ Switch' },

  // 第十五轮 Wave 12 元素魔典、典藏图鉴与 36 成就名人堂蜡封/进度徽章
  'ach.seal.done':        { zh: '✦ 已授勋', en: '✦ EARNED' },
  'ach.seal.lock':        { zh: '未解锁', en: 'LOCKED' },
  'ach.cat.common':       { zh: '精良', en: 'Common' },
  'ach.cat.rare':         { zh: '稀有', en: 'Rare' },
  'ach.cat.epic':         { zh: '史诗', en: 'Epic' },
  'ach.cat.legendary':    { zh: '传说', en: 'Legendary' },
  'adv.emptySchool':      { zh: '该学派暂无战略冒险法术，点击「全部」浏览全集', en: 'No adventure spells in this school — select All' },

  // 第十六轮 Wave 13 设置分组卡片、战报幸运/复苏勋章与 F1 键帽速查
  'set.grp.audio':        { zh: '音频与音量控制', en: 'Audio & Volume' },
  'set.grp.display':      { zh: '画面、语言与无障碍', en: 'Display, Language & Accessibility' },
  'set.grp.saves':        { zh: '皇家档案与多槽位存档', en: 'Royal Archives & Save Slots' },
  'br.medal.luck':        { zh: '🍀 幸运暴击', en: '🍀 Lucky Strike' },
  'br.medal.revive':      { zh: '✚ 圣光复苏', en: '✚ Holy Revival' },

  // 第十七轮 Wave 15 战场斩杀/反击预览、城堡精装卡片与全系统双语收官
  'atk.shoot':            { zh: '射击', en: 'Shoot' },
  'atk.attack':           { zh: '攻击', en: 'Attack' },
  'atk.lethal':           { zh: '✦ 一击全灭', en: '✦ LETHAL' },
  'atk.likelyLethal':     { zh: '✦ 有望全歼', en: '✦ POTENTIAL LETHAL' },
  'atk.estDmg':           { zh: '预估伤害', en: 'Est. DMG' },
  'atk.estKills':         { zh: '预计击杀', en: 'Est. Kills' },
  'atk.noRetal':          { zh: '✓ 无反击', en: '✓ No Retal' },
  'atk.retaliates':       { zh: '⚔ 敌将反击', en: '⚔ Retaliates' },
  'atk.rangedVolley':     { zh: '远程齐射', en: 'Ranged Volley' },
  'atk.lethalWipe':       { zh: '一击全灭', en: 'Lethal Wipe' },
  'atk.blinded':          { zh: '目标失明', en: 'Blinded' },
  'atk.retalSpent':       { zh: '本回合已反击', en: 'Retal Spent' },
  'atk.retalNoLoss':      { zh: '预计无阵亡', en: '0 loss' },
  'atk.meleePenalty':     { zh: '⚠ 近战衰减', en: '⚠ Melee Penalty' },
  'atk.magicImmune':      { zh: '🛡 魔法免疫', en: '🛡 Magic Immune' },
  'castle.built':         { zh: '已建成', en: 'Built' },
  'castle.rec':           { zh: '军师推荐', en: 'Recommended' },
  'castle.ready':         { zh: '可立即建造', en: 'Buildable' },
  'castle.buildBtn':      { zh: '建造', en: 'Build' },
  'castle.doneBtn':       { zh: '已竣工', en: 'Built' },
  'castle.activeBonus':   { zh: '已生效 · 王国增益开启', en: 'Active Kingdom Bonus' },
  'wm.title':             { zh: '战略世界沙盘（点击任意处瞬移镜头）', en: 'Strategic World Atlas (Click Anywhere to Glide Camera)' },
  'wm.f.all':             { zh: '全部标注', en: 'All Markers' },
  'wm.f.mine':            { zh: '矿场', en: 'Mines' },
  'wm.f.landmark':        { zh: '奇观与宝物', en: 'Landmarks & Relics' },
  'wm.f.enemy':           { zh: '敌军与敌堡', en: 'Enemies & Castles' },
  'wm.f.bookmark':        { zh: '仅看书签', en: 'Bookmarks Only' },
  'wm.leg.castle':        { zh: '城堡', en: 'Castle' },
  'wm.leg.gold':          { zh: '金矿', en: 'Gold Mine' },
  'wm.leg.sawmill':       { zh: '伐木场', en: 'Sawmill' },
  'wm.leg.ore':           { zh: '矿石', en: 'Ore Pit' },
  'wm.leg.obelisk':       { zh: '方尖碑', en: 'Obelisk' },
  'wm.leg.hero':          { zh: '英雄', en: 'Hero' },
  'wm.close':             { zh: '关闭沙盘', en: 'Close Atlas' },
  'scout.title':          { zh: '地图目标侦察', en: 'World Target Scout' },
  'scout.close':          { zh: '关闭侦察', en: 'Close Scout' },
  'scout.engage':         { zh: '⚔ 立即强袭迎战', en: '⚔ Engage Now' },
  'scout.enterCastle':    { zh: '🏰 进入城堡', en: '🏰 Enter Castle' },

  // 第十八轮 Wave 16 战略沙盘悬停测绘条、行动队列战术卡片与横幅金丝装饰
  'wm.hoverIdle':         { zh: '🧭 移动鼠标测绘地块 · 点击瞬移镜头', en: '🧭 Hover atlas to survey tile · Click to glide camera' },
  'wm.hoverClick':        { zh: '点击瞬移', en: 'Click to jump' },
  'wm.hoverFog':          { zh: '未探索战争迷雾', en: 'Unexplored Fog of War' },
  'wm.ter.grass':         { zh: '翡翠原野', en: 'Plains' },
  'wm.ter.forest':        { zh: '古老林地', en: 'Woodland' },
  'wm.ter.mountain':      { zh: '险峻山脉', en: 'Mountains' },
  'wm.ter.water':         { zh: '深蓝海域', en: 'Open Sea' },
  'q.clickDossier':       { zh: '点击查阅完整战术档案', en: 'Click for full tactical dossier' },

  // 第十九轮 Wave 17 战前智能布阵、军团战力徽章与整编
  'tac.badge':            { zh: '⚔ 战前布阵', en: '⚔ TACTICS' },
  'tac.hint':             { zh: '点击友军互换或点前两列调位', en: 'Click allies to swap or cols 1–2 to deploy' },
  'tac.smart':            { zh: '✦ 智能布阵', en: '✦ Smart Formation' },
  'tac.start':            { zh: '⚔ 开战', en: '⚔ Start Battle' },
  'army.power':           { zh: '总战力', en: 'Power' },
  'army.garrisonPower':   { zh: '驻防战力', en: 'Garrison' },
  'army.sortedToast':     { zh: '军团已合并同系兵种并按阶位战力整编完成', en: 'Army stacks consolidated & sorted by tier and power' },
};

const UNIT_EN = {
  pikeman: 'Pikeman', pikeman2: 'Halberdier',
  archer: 'Archer', archer2: 'Marksman',
  griffin: 'Griffin', griffin2: 'Royal Griffin',
  swordsman: 'Swordsman', swordsman2: 'Crusader',
  champion: 'Champion', champion2: 'Paladin',
  angel: 'Archangel',
  wolf: 'Dire Wolf', skeleton: 'Skeleton', orc: 'Orc', ghost: 'Wraith', dragon: 'Black Dragon',
};

const SPELL_EN = {
  arrow: 'Magic Arrow', bless: 'Bless', shield: 'Stone Shield',
  haste: 'Haste', slow: 'Slow', heal: 'Cure',
  chain: 'Chain Lightning', fireball: 'Fireball', bloodlust: 'Bloodlust',
  frost: 'Frost Ring', blind: 'Blind', meteor: 'Meteor Shower',
  resurrect: 'Resurrection', prayer: 'Prayer', inferno: 'Inferno',
};

const SPELL_DESC_EN = {
  arrow:     'Launches an arcane bolt at a single enemy for scaling magic damage.',
  heal:      'Restores HP to an allied stack and removes Slow/Blind.',
  fireball:  'Detonates a 7-hex fire blast hitting all units in radius.',
  haste:     'Grants an allied stack +3 Speed for this battle.',
  slow:      'Halves an enemy stack’s Speed for 3 rounds.',
  bless:     'Allied stack deals +20% max damage for 4 rounds.',
  chain:     'Lightning arcs across up to 3 enemy stacks with decaying damage.',
  shield:    'Reduces melee damage taken by an ally by 30% for 4 rounds.',
  bloodlust: 'Grants an ally +4 ATK and +15% melee damage for 3 rounds.',
  frost:     'Freezes all 6 hexes around target tile, damaging and slowing foes.',
  blind:     'Incapacitates a non-undead enemy for 2 rounds (breaks on hit).',
  meteor:    'Calls down meteors across 7 hexes for massive earth damage.',
  resurrect: 'Permanently revives fallen allies and restores heavy HP.',
  prayer:    'Blesses all allied stacks with +2 SPD/ATK/DEF and 2 rds of Bless.',
  inferno:   'Engulfs a wide 2-hex radius in flames, burning all enemies (ally-safe).',
};

const ADV_SPELL_EN = {
  haste_march:    { name: 'Wind March', desc: 'Summons tailwinds to restore +5 Movement Points today (once daily per hero).' },
  view_earth:     { name: 'View Earth', desc: 'Senses ley lines to reveal all Mines, Ancient Obelisks, and Lost Vaults.' },
  view_air:       { name: 'Eagle Eye', desc: 'Dispatches arcane eagles to clear a 12-tile fog radius permanently.' },
  town_portal:    { name: 'Town Portal', desc: 'Opens a rift to teleport directly to your Castle (Guild Lv.2 or Archmage).' },
  summon_guard:   { name: 'Summon Guard', desc: 'Summons 8 Pikemen (or Halberdiers if upgraded) weekly from your Barracks.' },
  dimension_door: { name: 'Dimension Door', desc: 'Ultimate spell: blink up to 6 tiles across obstacles (once daily, Guild Lv.3 or Archmage).' },
};

const BUILDING_EN = {
  city_hall:    { name: 'City Hall', desc: 'Increases daily Kingdom Gold income by +500.' },
  capitol:      { name: 'Royal Capitol', desc: 'Imperial seat adding +1,000 Gold/day (+1,500 total with City Hall).' },
  citadel:      { name: 'Inner Citadel', desc: 'Fortifies walls, boosts weekly troop growth by +35%, and upgrades castle visuals.' },
  castle_keep:  { name: 'Grand Castle', desc: 'Ultimate bastion: +50% more weekly troop growth and +5% army Morale.' },
  mage_guild_2: { name: 'Mage Guild Lv.2', desc: 'Unlocks Tier 2 spells (Frost Ring, Blind, Town Portal) and +3 Max MP for all heroes.' },
  mage_guild_3: { name: 'Mage Guild Lv.3', desc: 'Unlocks Tier 3 ultimate spells & Dimension Door, +15% Spell Power, +4 Max MP.' },
  tavern:       { name: 'Heroes Tavern', desc: 'Recruit up to 3 heroes to explore simultaneously, plus +3% army Morale.' },
  marketplace:  { name: 'Royal Marketplace', desc: 'Enables resource exchange (with bulk & auto-balance) and Relic Merchant.' },
  blacksmith:   { name: 'Royal Blacksmith', desc: 'Purchase Ballista, First Aid Tent & Ammo Cart, and unlock the Relic Forge.' },
  stables_town: { name: 'Royal Stables', desc: '+2 Max Movement for all heroes, -10% Cavalry cost, and Courier Dispatch.' },
  grail_shrine: { name: 'Grail Shrine', desc: 'Houses the Grail: +2,500 Gold/day, 2× growth, +2 all hero stats, unlocks T6 Archangels!' },
};

const LANDMARK_EN = {
  windmill:           { name: 'Windmill', desc: 'Visit weekly to collect a random resource gift.' },
  well:               { name: 'Magic Well', desc: 'Fully restores your hero’s Mana (once daily).' },
  stables:            { name: 'Waystation Stables', desc: 'Grants +4 daily Movement Points for the rest of the week.' },
  arena:              { name: 'Royal Arena', desc: 'Permanently grants +2 Attack or +2 Defense (once per hero).' },
  tower:              { name: 'Watchtower', desc: 'Clears a 10-tile fog of war radius around the tower.' },
  shrine:             { name: 'Arcane Shrine', desc: 'Teaches a powerful spell and permanently increases Max MP by +3.' },
  witch_hut:          { name: 'Hermit Hut', desc: 'Learn a free Level 1 secondary skill from the hermit.' },
  obelisk:            { name: 'Ancient Obelisk', desc: 'Decipher runes — visit all 3 to reveal the Legendary Grail!' },
  dwelling_griffin:   { name: 'Griffin Cliff', desc: 'Flag to recruit additional Griffins each week.' },
  dwelling_archer:    { name: 'Forest Archery Tower', desc: 'Flag to recruit additional Archers each week.' },
  dwelling_swordsman: { name: 'Knight Abbey', desc: 'Flag to recruit additional Swordsmen each week.' },
  mercenary_camp:     { name: 'Shadow Mercenary Camp', desc: 'Hire neutral mercenaries (Dire Wolves, Orcs, Wraiths) weekly with Gold.' },
  portal_a:           { name: 'Astral Gate · South', desc: 'Two-way monolith teleporting freely to Astral Gate · North.' },
  portal_b:           { name: 'Astral Gate · North', desc: 'Two-way monolith teleporting freely back to Astral Gate · South.' },
  vault:              { name: 'Ancient Lost Vault', desc: 'High-risk ruin: defeat Undead guards for 2,500 Gold + an Epic/Legendary Relic!' },
  university:         { name: 'Imperial University', desc: 'Pay 1,500 Gold to learn or advance 1 of 4 curated skills (once per hero).' },
  dragon_utopia:      { name: 'Ancient Dragon Utopia', desc: 'Mythic vault: defeat ancient dragons for 5,000 Gold + 2 Epic/Legendary Relics + 800 EXP!' },
  seer_hut:           { name: 'Seer’s Quest Shrine', desc: 'Accept a dynamic Kingdom bounty and return for elite troops, relics, or resources!' },
  library:            { name: 'Library of Enlightenment', desc: 'Heroes at Lv.4+ gain permanent +2 ATK, +2 DEF, +4 Max MP & +2 Move (once per hero).' },
  rally_flag:         { name: 'Rally Flag', desc: 'Grants +3 Move today plus +12% Morale and +12% Luck in your next battle!' },
  lighthouse:         { name: 'Starlight Lighthouse', desc: 'Clears 10 tiles of coastal fog and grants all heroes +1 permanent Max Move!' },
  mana_vortex:        { name: 'Astral Mana Vortex', desc: 'Weekly supercharge: doubles your hero’s current Mana up to 2× Max MP!' },
  grail_site:         { name: 'Grail Excavation Site', desc: 'Dig here to unearth the Legendary Grail!' },
};

const ARTIFACT_EN = {
  sword:          { name: 'Sword of Might', desc: 'Hero Attack +1' },
  shield:         { name: 'Shield of Defense', desc: 'Hero Defense +1' },
  boots:          { name: 'Boots of Speed', desc: 'Daily Movement +3' },
  book:           { name: 'Tome of Magic', desc: 'Max Mana +4' },
  dragon_blade:   { name: 'Dragonslayer Blade', desc: 'Hero Attack +3, +25% DMG vs Dragons' },
  titan_cuirass:  { name: 'Titan’s Cuirass', desc: 'Hero Defense +3' },
  crown_kings:    { name: 'Crown of Kings', desc: 'ATK & DEF +2, +200 Gold/day' },
  ring_haste:     { name: 'Ring of Haste', desc: 'All allied battle units +1 Speed' },
  amulet_mana:    { name: 'Astral Mana Amulet', desc: 'Max Mana +6, Spell Damage +15%' },
  clover_luck:    { name: 'Four-Leaf Clover', desc: 'Army Lucky Strike chance +8%' },
  lion_banner:    { name: 'Lion’s Courage Banner', desc: 'Army High Morale chance +8%' },
  dragon_scale:   { name: 'Dragonscale Shield', desc: 'Hero Defense +3, -10% battle damage taken' },
  staff_archmage: { name: 'Archmage Starstaff', desc: 'Max Mana +6, Spell Power +20%' },
  wind_cloak:     { name: 'Galewing Cloak', desc: 'Daily Move +3, all battle units +1 Speed' },
  halo_angel:     { name: 'Seraphim Halo', desc: 'Defense +2; army starts every battle with 2 rds of Bless' },
  chalice_dawn:   { name: 'Chalice of Dawn', desc: 'Max Mana +5, +25% Heal & Resurrection power' },
  elven_bow:      { name: 'Emerald Elven Bow', desc: 'Attack +2, +18% allied Ranged damage' },
  quiver_eternal: { name: 'Eternal Starlight Quiver', desc: 'Unlimited allied ammo and +6% Luck' },
};

const ARTIFACT_SET_EN = {
  royal:    { name: 'Royal Alliance Set', desc: '2 pcs: Army +2 ATK/DEF, +10% Morale' },
  dragon:   { name: 'Dragonslayer Set', desc: '2 pcs: Army +15% DMG and armor penetration' },
  arcane:   { name: 'Astral Arcana Set', desc: '2 pcs: +20% Spell Power, -1 MP battle spell cost' },
  wind:     { name: 'Gale Expedition Set', desc: '2 pcs: Army +1 Battle Speed, +10% Luck' },
  divine:   { name: 'Sacred Miracle Set', desc: '2 pcs: Army starts with 2 rds Stone Shield & +12% Morale' },
  marksman: { name: 'Windrunner Marksman Set', desc: '2 pcs: No melee penalty for shooters & +15% Ranged DMG' },
};

const MINE_EN = { gold: 'Gold Mine', sawmill: 'Sawmill', ore: 'Ore Pit' };
const RARITY_EN = { common: 'Common', rare: 'Rare', epic: 'Epic', legendary: 'Legendary' };
const SCHOOL_EN = { fire: 'Fire', water: 'Water', air: 'Air', earth: 'Earth' };
const RES_EN = { gold: 'Gold', wood: 'Wood', ore: 'Ore' };
const RANK_EN = {
  '见习领主': 'Apprentice Lord',
  '银盾统帅': 'Silver-Shield Commander',
  '王国大元帅': 'Grand Marshal',
  '屠龙圣王': 'Dragonslayer King',
  '永恒至尊皇帝': 'Eternal Sovereign',
  '创世神话帝皇': 'Mythic Emperor',
};
const HERO_NAME_EN = {
  '罗兰德': 'Roland', '索姆拉': 'Solmyr', '格鲁': 'Gelu', '泰泽': 'Tazar',
  '艾琳娜': 'Elena', '加里克': 'Garrick', '希尔瓦': 'Sylva', '达里乌斯': 'Darius',
  '维拉': 'Vera', '凯恩': 'Kael', '莉拉': 'Lyra', '德拉科': 'Drako',
};
const TRAIT_EN = {
  brace: 'Pike Brace', ranged: 'Ranged Shot', doubleshot: 'Double Shot',
  fly: 'Flying', retal2: 'Double Retal', retal_inf: 'Unlimited Retal',
  shieldwall: 'Arrow Shield', doublestrike: 'Double Strike', joust: 'Cavalry Joust',
  divine_smite: 'Celestial Smite', angel_revive: 'Holy Revival',
  undead: 'Undead', rage: 'Orc Rage', drain: 'Life Drain',
  breath: 'Dragon Breath', magic_immune: 'Magic Immune',
};

export function unitName(type, fallback = '') {
  if (currentLang === 'en' && UNIT_EN[type]) return UNIT_EN[type];
  return fallback || type;
}

export function spellName(key, fallback = '') {
  if (currentLang === 'en' && SPELL_EN[key]) return SPELL_EN[key];
  return fallback || key;
}

export function spellDesc(key, fallback = '') {
  if (currentLang === 'en' && SPELL_DESC_EN[key]) return SPELL_DESC_EN[key];
  return fallback || '';
}

export function advSpellName(id, fallback = '') {
  if (currentLang === 'en' && ADV_SPELL_EN[id]?.name) return ADV_SPELL_EN[id].name;
  return fallback || id;
}

export function advSpellDesc(id, fallback = '') {
  if (currentLang === 'en' && ADV_SPELL_EN[id]?.desc) return ADV_SPELL_EN[id].desc;
  return fallback || '';
}

export function buildingName(id, fallback = '') {
  if (currentLang === 'en' && BUILDING_EN[id]?.name) return BUILDING_EN[id].name;
  return fallback || id;
}

export function buildingDesc(id, fallback = '') {
  if (currentLang === 'en' && BUILDING_EN[id]?.desc) return BUILDING_EN[id].desc;
  return fallback || '';
}

export function landmarkName(id, fallback = '') {
  if (currentLang === 'en' && LANDMARK_EN[id]?.name) return LANDMARK_EN[id].name;
  return fallback || id;
}

export function landmarkDesc(id, fallback = '') {
  if (currentLang === 'en' && LANDMARK_EN[id]?.desc) return LANDMARK_EN[id].desc;
  return fallback || '';
}

export function artifactName(id, fallback = '') {
  if (currentLang === 'en' && ARTIFACT_EN[id]?.name) return ARTIFACT_EN[id].name;
  return fallback || id;
}

export function artifactDesc(id, fallback = '') {
  if (currentLang === 'en' && ARTIFACT_EN[id]?.desc) return ARTIFACT_EN[id].desc;
  return fallback || '';
}

export function artifactSetName(id, fallback = '') {
  if (currentLang === 'en' && ARTIFACT_SET_EN[id]?.name) return ARTIFACT_SET_EN[id].name;
  return fallback || id;
}

export function artifactSetDesc(id, fallback = '') {
  if (currentLang === 'en' && ARTIFACT_SET_EN[id]?.desc) return ARTIFACT_SET_EN[id].desc;
  return fallback || '';
}

export function mineName(id, fallback = '') {
  if (currentLang === 'en' && MINE_EN[id]) return MINE_EN[id];
  return fallback || id;
}

export function resName(key, fallback = '') {
  if (currentLang === 'en' && RES_EN[key]) return RES_EN[key];
  return fallback || key;
}

export function rarityLabel(rarity, fallback = '') {
  if (currentLang === 'en' && RARITY_EN[rarity]) return RARITY_EN[rarity];
  return fallback || rarity;
}

export function schoolLabel(school, fallback = '') {
  if (currentLang === 'en' && SCHOOL_EN[school]) return SCHOOL_EN[school];
  return fallback || school;
}

export function rankTitle(title) {
  if (currentLang === 'en' && RANK_EN[title]) return RANK_EN[title];
  return title || '';
}

export function heroShortName(hero) {
  const raw = String(hero?.name || '').split(' · ')[0].trim();
  if (currentLang === 'en') {
    if (HERO_NAME_EN[raw]) return HERO_NAME_EN[raw];
    if (hero?.classId && DICT['cls.' + hero.classId]?.en) return DICT['cls.' + hero.classId].en;
    return raw || 'Hero';
  }
  return raw || '英雄';
}

export function traitName(id, fallback = '') {
  if (currentLang === 'en' && TRAIT_EN[id]) return TRAIT_EN[id];
  return fallback || id;
}

const BATTLE_TITLE_EN = {
  '枪兵': 'Pikemen', '精锐枪兵': 'Halberdiers', '弓箭手': 'Archers', '神射手': 'Marksmen',
  '狮鹫': 'Griffins', '皇家狮鹫': 'Royal Griffins', '剑士': 'Swordsmen', '十字军': 'Crusaders',
  '骑士': 'Champions', '精英骑士': 'Paladins', '圣殿天使': 'Archangels',
  '恶狼': 'Dire Wolves', '荒原狼群': 'Dire Wolf Pack', '骷髅兵': 'Skeletons', '兽人': 'Orcs',
  '幽灵': 'Wraiths', '黑龙': 'Black Dragon', '黑龙巢穴': 'Black Dragon Lair',
  '暗影堡垒': 'Shadow Fortress', '暗影领主': 'Shadow Lord', '暗影骑士': 'Shadow Knight',
  '远古失落宝库': 'Ancient Lost Vault', '上古龙之圣殿': 'Ancient Dragon Utopia',
  '遭遇战': 'Skirmish',
};

export function battleTitleLabel(title, fallback = '') {
  const raw = String(title || fallback || '').trim();
  if (currentLang !== 'en') return raw || fallback;
  if (BATTLE_TITLE_EN[raw]) return BATTLE_TITLE_EN[raw];
  let out = raw;
  for (const [zh, en] of Object.entries(BATTLE_TITLE_EN)) {
    if (out.includes(zh)) out = out.replaceAll(zh, en);
  }
  return /[\u4e00-\u9fff]/.test(out) ? (fallback || 'Skirmish') : out;
}

export function combatNoteLabel(note) {
  const s = String(note || '');
  if (currentLang !== 'en') return s;
  if (s.includes('夹击包抄')) return 'Flanking +12%';
  const joustM = s.match(/骑枪冲锋\+(\d+)%/);
  if (joustM) return `Joust +${joustM[1]}%`;
  const shM = s.match(/重盾-(\d+)%/);
  if (shM) return `Arrow Shield -${shM[1]}%`;
  if (s.includes('天界裁决')) return 'Celestial Smite +25%';
  if (s.includes('石肤')) return 'Stone Shield -30%';
  if (s.includes('双重连射')) return 'Double Shot ×2';
  if (s.includes('十字连斩')) return 'Double Strike ×2';
  if (s.includes('迅猛撕咬')) return 'Feral Bite ×1.6';
  if (s.includes('枪阵防御')) return 'Pike Brace +20% DEF';
  if (s.includes('主城守御')) return 'Fortress +2 DEF';
  if (s.includes('战魂符文')) return 'Power Rune +20%';
  if (s.includes('屠龙')) return 'Dragonslayer +25%';
  if (s.includes('战争宗师破甲')) return 'Grandmaster Pierce +8%';
  if (s.includes('苍穹统领')) return 'Sky Lord +20%';
  if (s.includes('林地狙击')) return 'Forest Snipe';
  if (s.includes('专长增伤')) return 'Hero Specialty';
  if (s.includes('天界祈祷')) return 'Prayer +2 ATK';
  if (s.includes('嗜血')) return 'Bloodlust +15%';
  if (s.includes('兽人狂怒')) return 'Orc Rage +25%';
  return s;
}

export function getLang() { return currentLang; }

export function setLang(lang) {
  currentLang = lang === 'en' ? 'en' : 'zh';
  try { localStorage.setItem(LANG_KEY, currentLang); } catch (e) {}
  applyStaticI18n();
  return currentLang;
}

export function t(key, fallback = '') {
  const row = DICT[key];
  if (!row) return fallback || key;
  return row[currentLang] || row.zh || fallback;
}

/** 同步刷新页面静态 DOM 文案（保持中/英无缝热切换，无需刷新） */
export function applyStaticI18n() {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = currentLang === 'en' ? 'en' : 'zh-CN';
  document.title = currentLang === 'en' ? 'Heroes of Might & Magic 3D · Age of Thrones' : '英雄无敌 3D · 王座纪元';
  document.body?.classList.toggle('lang-en', currentLang === 'en');
  const setText = (sel, key) => {
    const el = document.querySelector(sel);
    if (!el) return;
    const dot = el.querySelector('.btn-dot');
    el.textContent = t(key);
    if (dot) el.appendChild(dot);
  };
  setText('.start-badge', 'start.badge');
  const h1 = document.querySelector('#start-screen h1');
  if (h1) h1.innerHTML = currentLang === 'en' ? 'Heroes of Might &amp; Magic <span>3D</span>' : '英雄无敌 <span>3D</span>';
  setText('.start-hero-header .sub', 'start.sub');
  const labels = document.querySelectorAll('#start-screen .setup-label');
  if (labels[0]) labels[0].textContent = t('start.scen');
  if (labels[1]) labels[1].textContent = t('start.hero');
  setText('.diff-tip', 'start.diffTip');
  setText('button[data-diff="easy"] b', 'start.easy');
  setText('button[data-diff="easy"] small', 'start.easySub');
  setText('button[data-diff="normal"] b', 'start.norm');
  setText('button[data-diff="normal"] small', 'start.normSub');
  setText('button[data-diff="hard"] b', 'start.hard');
  setText('button[data-diff="hard"] small', 'start.hardSub');
  setText('#btn-continue-save', 'start.continue');
  setText('#btn-start-campaign', 'start.campaign');
  setText('#btn-start-arena', 'start.arena');
  setText('#btn-start-codex', 'start.codex');
  setText('#btn-start-ach', 'start.ach');
  setText('#btn-start-help', 'start.help');
  setText('label[for="map-seed"]', 'start.seed');
  const seedIn = document.getElementById('map-seed');
  if (seedIn) seedIn.placeholder = currentLang === 'en' ? 'Random' : '随机';
  setText('#photo-exit-pill', 'photo.exit');

  setText('#btn-castle-quick', 'top.castle');
  setText('#btn-hero-sheet', 'top.hero');
  setText('#btn-kingdom', 'top.kingdom');
  setText('#btn-codex', 'top.codex');
  setText('#btn-achievements', 'top.ach');
  setText('#btn-settings', 'top.settings');
  setText('#btn-endturn', 'top.endturn');
  setText('.qt-title', 'qt.title');
  setText('#btn-adv-spell', 'hero.adv');
  setText('#btn-hero-center', 'hero.center');
  setText('#btn-last-report', 'hero.report');
  setText('#btn-hero-sleep', 'hero.sleep');
  setText('#btn-tile-interact', 'hero.revisit');
  setText('#btn-continue-route', 'hero.continueRoute');
  setText('#btn-undo', 'hero.undo');
  setText('#hint', 'hint.map');

  setText('#btn-wait', 'bat.wait');
  setText('#btn-defend', 'bat.defend');
  setText('#btn-spell', 'bat.spell');
  setText('#btn-hero-ult', 'bat.ult');
  setText('#btn-auto', 'bat.auto');
  setText('#btn-quick-resolve', 'bat.quick');
  setText('#btn-retreat', 'bat.retreat');
  setText('#btn-log-toggle', 'bat.log');
  setText('#btn-cam-preset', 'bat.cam');
  setText('#btn-threat-all', 'bat.threat');
  setText('#btn-worldmap', 'map.worldmap');
  document.querySelectorAll('[data-i18n]').forEach(el => {
    el.textContent = t(el.dataset.i18n);
  });

  const langBtn = document.getElementById('btn-lang-toggle');
  if (langBtn) langBtn.textContent = currentLang === 'zh' ? '🌐 EN' : '🌐 中文';
}
