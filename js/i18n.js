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
  'start.entering': { zh: '正在进入…', en: 'Entering…' },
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
  'hint.map':       { zh: '', en: '' },

  // 战场 HUD
  'bat.wait':       { zh: '等待 (W)', en: 'Wait (W)' },
  'bat.defend':     { zh: '防御 (D)', en: 'Defend (D)' },
  'bat.spell':      { zh: '魔法书 (S)', en: 'Spellbook (S)' },
  'bat.ult':        { zh: '绝技 (E)', en: 'Ultimate (E)' },
  'bat.auto':       { zh: '自动 (A)', en: 'Auto (A)' },
  'bat.quick':      { zh: '快速演算 (Q)', en: 'Quick Resolve (Q)' },
  'bat.retreat':    { zh: '撤退 (R)', en: 'Retreat (R)' },
  'bat.log':        { zh: '日志(L)', en: 'Log(L)' },
  'bat.cam':        { zh: '视角(V)', en: 'Cam(V)' },
  'bat.threat':     { zh: '威胁(T)', en: 'Threat(T)' },
  'hero.report':    { zh: '📊 战报', en: '📊 Reports' },
  'hero.sleep':     { zh: '💤 休整', en: '💤 Sleep' },
  'hero.switchToast':   { zh: '🧭 当前英雄：{name} · 移动力 {mp}/{max}{rest}', en: '🧭 Active Hero: {name} · {mp}/{max} MP{rest}' },
  'hero.switchResting': { zh: ' · 💤 休整中', en: ' · 💤 Resting' },
  'photo.exit':     { zh: '📷 摄影模式 · 按 P / ESC 退出', en: '📷 Photo Mode · Press P / ESC to exit' },
  'photo.entered':  { zh: '📷 已进入纯净摄影模式（按 P / ESC 退出）', en: '📷 Photo Mode ON (Press P / ESC to exit)' },
  'photo.exited':   { zh: '📷 已退出纯净摄影模式', en: '📷 Exited Photo Mode' },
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
  'scenchip.classic':    { zh: '翡翠群岛 · 均衡', en: 'Emerald · Balanced' },
  'scenchip.twin_crowns':{ zh: '双敌城 · 富饶', en: '2 Castles · Rich' },
  'scenchip.ashen':      { zh: '焦土 · 神器多', en: 'Volcanic · Relics' },
  'scenchip.skirmish':   { zh: '精锐 · 快节奏', en: 'Elite · Fast' },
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
  'mutdesc.ironman':        { zh: '禁用移动撤销与手动读档，硬核一命征战', en: 'Disables Undo Move & manual reload for true Ironman runs' },
  'mutdesc.blitz_wealth':   { zh: '开局金币 +3000、木材 +15、矿石 +15，畅快爆兵建城', en: 'Start with +3000 Gold, +15 Wood, and +15 Ore for rapid expansion' },
  'mutdesc.dragon_fury':    { zh: '野怪每 2 天增兵且黑龙守军强化 +40%，终极试炼', en: 'Wild monsters grow every 2 days & Black Dragon garrison +40%' },
  'mutdesc.fogless':        { zh: '开局驱散全岛战争迷雾，运筹帷幄纯战略博弈', en: 'Reveal the entire island at start for pure open-board strategy' },
  'mutdesc.arcane_surge':   { zh: '英雄魔力上限翻倍且战斗施法耗魔 -1，但野外魔物 +20%', en: 'Double Hero Max MP & -1 battle spell cost, but wild foes +20%' },
  'mutdesc.elite_vanguard': { zh: '开局解锁精锐兵营并率皇家禁卫军出征，但敌城与黑龙 +25%', en: 'Start with Elite Barracks & Royal Vanguard, but enemy castles & Boss +25%' },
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
  'castle.stockReady':  { zh: '可募 {n}', en: 'Can Hire {n}' },
  'castle.stockShort':  { zh: '资源不足', en: 'Need Res' },
  'castle.stockFull':   { zh: '军团满编 7/7', en: 'Army Full 7/7' },
  'castle.stockReadyTip': { zh: '当前国库资源最多可立即招募 {n} 名该兵种', en: 'Current treasury can immediately recruit up to {n} of this unit' },
  'castle.stockShortTip': { zh: '当前资源不足以招募 1 名该兵种', en: 'Insufficient resources to recruit 1 unit right now' },
  'castle.stockFullTip':  { zh: '英雄部队已满 7 格，请先存入城堡驻防或合并同兵种', en: 'Hero army has all 7 slots full — store a stack in Garrison first' },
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
  'bl.filterAria':      { zh: '战斗日志分类筛选', en: 'Battle Log Filter Tabs' },
  'bl.closeTip':        { zh: '收起战斗日志 (L)', en: 'Hide Battle Log (L)' },
  'bl.tabTip':          { zh: '点击或用 ← / → 切换日志分类', en: 'Click or use ← / → to switch log filter' },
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
  'br.squadBreakdown':  { zh: '参战军团输出与战损明细', en: 'Army Performance & Damage Share' },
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
  'cam.low':            { zh: '电影低空英雄视角', en: 'Cinematic Low-Angle' },
  'cam.high':           { zh: '高空全局棋盘视角', en: 'Overhead Tactical' },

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
  'sp.shortfall':       { zh: '还差 {n} 魔力', en: 'Need +{n} MP' },
  'bat.autoBanner':     { zh: '自动 {sp}× · A 接管', en: 'Auto {sp}× · A to take over' },
  'bat.autoBannerTip':  { zh: '点击或按 A 在当前行动后接管手动指挥。', en: 'Click or press A to take over after the current action.' },
  'bat.autoTakeoverPending': { zh: '当前行动后接管', en: 'Take over after this action' },
  'bat.autoTakeoverPendingTip': { zh: '正在等待当前行动结束，随后自动恢复手动指挥。', en: 'Waiting for the current action to finish before restoring manual control.' },
  'bat.autoPending':    { zh: '接管中…', en: 'Taking over…' },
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
  'scb.cancel':           { zh: '取消 (ESC / 右键)', en: 'Cancel (ESC / RMB)' },
  'scb.aimEnemy':         { zh: '🎯 点击敌方目标施放', en: '🎯 Click enemy stack' },
  'scb.aimAlly':          { zh: '✦ 点击友军目标施放', en: '✦ Click ally stack' },
  'scb.aimAoe':           { zh: '🎯 点击范围中心施放', en: '🎯 Click AoE center' },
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
  'skill.classRec':       { zh: '★ 职业推荐', en: '★ Class Pick' },
  'choice.recBadge':      { zh: '★ 推荐', en: '★ Recommended' },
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
  'kw.castlesTitle':      { zh: '王国城池总览', en: 'Castles & Strongholds' },
  'kw.enterTown':         { zh: '进入 3D 主城', en: 'Enter 3D Town' },
  'kw.taxLabel':          { zh: '日税', en: 'Tax' },
  'kw.tributeLabel':      { zh: '进贡', en: 'Tribute' },
  'kw.recruitDisc':       { zh: '征兵 -5%', en: '-5% Recruit' },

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
  // Phase 18: 远征测绘（世界沙盘路线规划）
  'wm.plan.open':         { zh: '规划路线', en: 'Plan Route' },
  'wm.plan.exit':         { zh: '退出规划', en: 'Exit Planning' },
  'wm.plan.pick':         { zh: '选择目的地', en: 'Choose Destination' },
  'wm.plan.direct':       { zh: '直达', en: 'Direct' },
  'wm.plan.detour':       { zh: '探索绕行', en: 'Scout Detour' },
  'wm.plan.cost':         { zh: '耗{n}', en: 'Cost {n}' },
  'wm.plan.reveal':       { zh: '新探{n}格', en: 'Reveal {n} tiles' },
  'wm.plan.extra':        { zh: '多探{n}格', en: '+{n} tiles' },
  'wm.plan.remaining':    { zh: '余{n}', en: '{n} left' },
  'wm.plan.next':         { zh: '试算下一站', en: 'Check Next Stop' },
  'wm.plan.nextPick':     { zh: '点选下一站', en: 'Pick Next Stop' },
  'wm.plan.nextClear':    { zh: '清除下一站', en: 'Clear Next' },
  'wm.plan.nextOk':       { zh: '下一站可达', en: 'Next stop in reach' },
  'wm.plan.nextShort':    { zh: '下一站差{n}点', en: '{n} short' },
  'wm.plan.nextGuard':    { zh: '下一站有守军', en: 'Next stop guarded' },
  'wm.plan.nextUnknown':  { zh: '下一站待确认', en: 'Next stop uncertain' },
  'wm.plan.guard':        { zh: '路线有守军', en: 'Guarded Route' },
  'wm.plan.unknown':      { zh: '路线待确认', en: 'Route Uncertain' },
  'wm.plan.todayOnly':    { zh: '今日无法抵达', en: 'Out of Reach Today' },
  'wm.plan.queuedLock':   { zh: '已有跨日路线', en: 'Queued route active' },
  'wm.plan.busy':         { zh: '当前无法规划路线', en: 'Planning unavailable right now' },
  'wm.plan.invalid':      { zh: '此目标暂不支持规划', en: 'Target unavailable for planning' },
  'wm.plan.go':           { zh: '按此路线出发', en: 'March' },
  'wm.plan.changed':      { zh: '路况已变，请重新规划', en: 'Route changed. Plan again.' },
  'wm.plan.ariaRoute':    { zh: '切换为{route}路线，{cost}，{reveal}', en: 'Switch to {route} route, {cost}, {reveal}' },
  'scout.title':          { zh: '地图目标侦察', en: 'World Target Scout' },
  'scout.close':          { zh: '关闭侦察', en: 'Close Scout' },
  'scout.engage':         { zh: '⚔ 立即强袭迎战', en: '⚔ Engage Now' },
  'scout.enterCastle':    { zh: '🏰 进入城堡', en: '🏰 Enter Castle' },
  'scout.bossFinalNotice':{ zh: '⚔ 终局决战预告：击败即通关，之后可继续漫游', en: '⚔ Final Battle: Defeating the Black Dragon clears the campaign; you can continue roaming afterward.' },
  'scout.bossStart':      { zh: '⚔ 开始决战', en: '⚔ Begin Final Battle' },
  'scout.bossPrepare':    { zh: '先整军', en: 'Prepare First' },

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
  // Phase 17: 军队编成与兵种管理简练
  'army.smartTidyToast':       { zh: '✦ 一键整编：已合并同系并匹配【{form}】（战力 {pwr}）', en: '✦ Smart Sort: merged duplicates & matched [{form}] (Power {pwr})' },
  'hero.btn.tidyTip':          { zh: '合并同系兵种、按战力阶位智能排槽并匹配推荐阵型', en: 'Merge duplicate stacks, smart-sort by tier & power, and match recommended formation' },
  'army.specBadge':            { zh: '★专长', en: '★Spec' },
  'army.remnantBadge':         { zh: '残兵 {pct}%', en: 'Remnant {pct}%' },
  'army.btn.merge':            { zh: '合并', en: 'Merge' },
  'army.btn.mergeTip':         { zh: '合并所有同名兵种至首个槽位', en: 'Merge all duplicate stacks of this unit into the first slot' },
  'army.btn.garrison':         { zh: '🐎寄驻', en: '🐎Garrison' },
  'army.btn.garrisonTip':      { zh: '0 金币无损寄驻至城堡驻军（皇家马厩）', en: 'Send stack losslessly to Castle Garrison for 0 Gold (Royal Stables)' },
  'army.btn.dismiss':          { zh: '遣散', en: 'Dismiss' },
  'army.btn.dismissTip':       { zh: '再次点击确认永久遣散该编队', en: 'Click again to confirm dismissing this stack permanently' },
  'army.btn.confirmDismiss':   { zh: '确认?', en: 'Confirm?' },
  'army.btn.clearRemnants':    { zh: '🐎驿寄残兵({k})', en: '🐎Send Remnants ({k})' },
  'army.btn.clearRemnantsTip': { zh: '借助皇家马厩将所有残兵无损寄驻至城堡（保留至少 1 队护卫）', en: 'Send all remnant stacks losslessly to Castle Garrison via Royal Stables (keeps at least 1 guard stack)' },
  'army.btn.transferPick':     { zh: '调【{unit}×{n}】给{ally}', en: 'Send [{unit} ×{n}] to {ally}' },
  'army.btn.transferOnlyOne':  { zh: '仅剩1队不可调往{ally}', en: 'Keep 1 stack (cannot send to {ally})' },
  'army.btn.transferFull':     { zh: '{ally}栏位已满', en: '{ally} slots full' },
  'army.btn.evictHire':        { zh: '⇄ 腾退【{weak}×{m}】招募', en: '⇄ Evict [{weak} ×{m}] & Hire' },
  'army.btn.evictHireGarrisonTip': { zh: '皇家马厩：将【{weak}×{m}】无损寄驻城堡驻军并立即招募新兵', en: 'Royal Stables: move [{weak} ×{m}] to Castle Garrison losslessly and hire immediately' },
  'army.btn.evictHireDismissTip':  { zh: '再次点击确认遣散【{weak}×{m}】并招募新兵', en: 'Click again to dismiss [{weak} ×{m}] and hire the new stack' },
  'army.btn.confirmReplace':   { zh: '确认替换?', en: 'Confirm Replace?' },
  'army.btn.rallyTo':          { zh: '⚔ 主力集结至{hero}', en: '⚔ Rally Main Army to {hero}' },
  'army.btn.rallyTip':         { zh: '跨双英雄合并去重，前 7 强栈归主将并智能匹配阵型，副将保留最弱护卫栈', en: 'Merge both armies, give top 7 stacks with matched formation to target hero, and leave weakest guard stack with ally' },
  'army.toast.merged':         { zh: '已合并同名兵种【{unit}】（共 {n} 名）', en: 'Merged duplicate [{unit}] stacks ({n} total)' },
  'army.toast.garrisonedStack':{ zh: '🐎 已将【{unit}×{n}】无损寄驻至城堡驻军', en: '🐎 Sent [{unit} ×{n}] losslessly to Castle Garrison' },
  'army.toast.dismissedStack': { zh: '已遣散【{unit}×{n}】', en: 'Dismissed [{unit} ×{n}]' },
  'army.toast.sentRemnants':   { zh: '🐎 已驿寄 {k} 队残兵至城堡驻军', en: '🐎 Sent {k} remnant stack(s) to Castle Garrison' },
  'army.toast.replaceHire':    { zh: '⇄ 招募 {new}×{n}（已遣散【{old}×{m}】）', en: '⇄ Recruited {new} ×{n} (dismissed [{old} ×{m}])' },
  'army.toast.rallyDone':      { zh: '⚔ 主力已集结至【{hero}】（战力 {p0}→{p1}）', en: '⚔ Main army rallied to [{hero}] (Power {p0}→{p1})' },
  'castle.stockEvict':         { zh: '可腾退募 {n}', en: 'Swap Hire {n}' },
  'castle.stockEvictTip':      { zh: '军团已满 7/7，但新兵强于最弱残兵：招募时自动将残兵转入城防驻军', en: 'Army full (7/7), but new stack beats your weakest remnant: recruiting moves it to Garrison' },
  'castle.btn.evictRemnants':    { zh: '🏰残兵入驻({k})', en: '🏰 Garrison Remnants ({k})' },
  'castle.btn.evictRemnantsTip': { zh: '将残兵一键转入城防驻军以腾出招募槽位（保留至少 1 队护卫）', en: 'Move all remnant stacks to Castle Garrison to free slots (keeps at least 1 guard stack)' },
  'castle.toast.evictedRemnants':{ zh: '🏰 已将 {k} 队残兵转入城防驻军', en: '🏰 Moved {k} remnant stack(s) to Castle Garrison' },
  'castle.toast.evictRecruit':   { zh: '⚔ 招募 {new}×{n}（残兵【{old}×{m}】已转城防驻军）', en: '⚔ Recruited {new} ×{n} (moved [{old} ×{m}] to Garrison)' },

  // 第二十轮 Wave 18 战报军团输出账簿、英雄典藏升级弹窗与全系统 EN 终极清扫
  'br.ledgerTitle':       { zh: '参战军团战绩与输出占比', en: 'Army Performance & Damage Share' },
  'br.flawlessTag':       { zh: '无损', en: 'Flawless' },
  'br.fallenTag':         { zh: '全灭', en: 'Fallen' },
  'br.dmgShort':          { zh: '伤', en: 'DMG' },
  'br.noHistory':         { zh: '暂无历史战役记录', en: 'No battle history recorded yet' },
  'lv.title':             { zh: '英雄升级 · 三选一专精', en: 'Hero Level Up · Choose Mastery' },
  'lv.ascended':          { zh: '晋升至', en: 'Ascended to' },
  'lv.learned':           { zh: '当前已习得', en: 'Learned Skills' },
  'lv.mythicPerk':        { zh: '★ 传奇统帅终极属性突破', en: '★ Mythic Commander Ascension Bonus' },
  'lv.tier.new':          { zh: '未习得', en: 'New' },
  'lv.mastery':           { zh: '精通进阶', en: 'Mastery' },
  'lv.pickAria':          { zh: '英雄升级专精选择', en: 'Hero Level-Up Mastery Choices' },
  'lv.keyHint':           { zh: '按 1 / 2 / 3 或 ← / → + 回车快捷择定专精', en: 'Press 1 / 2 / 3 or ← / → + Enter to pick mastery' },
  'lv.mythicDelta':       { zh: '满级 → ★+1', en: 'MAX → ★+1' },
  'lv.spendTitle':        { zh: '分配技能点 · 剩余{n}', en: 'Spend Points · {n} left' },
  'lv.ptsLeft':           { zh: '剩余 {n}', en: '{n} left' },
  'lv.rec.mastery':       { zh: '解锁宗师', en: 'Unlock Mastery' },
  'lv.rec.deepen':        { zh: '延续专精', en: 'Deepen Build' },
  'lv.rec.class':         { zh: '职业推荐', en: 'Class Pick' },
  'lv.summaryPrefix':     { zh: '成长完成', en: 'Growth complete' },
  'lv.mythicTag':         { zh: '神话进阶 · 永久突破', en: 'Mythic Ascension · Permanent' },
  'lv.forestMastery':     { zh: '森林消耗 2 → 1.3', en: 'Forest Cost 2 → 1.3' },
  'lv.learnSpells':       { zh: '领悟{spells}', en: 'Learn {spells}' },

  // 第二十一轮 Wave 19 战场操作战术悬停提示
  'btip.wait.t':          { zh: '等待回合', en: 'Wait Turn' },
  'btip.wait.d':          { zh: '暂缓本部队行动至本回合末段，按速度逆序后手反制。', en: 'Defer turn to end of round in reverse SPD order for counter-play.' },
  'btip.defend.t':        { zh: '坚盾防御', en: 'Defend Stance' },
  'btip.defend.d':        { zh: '结束本回合行动，防御力临时 +20% 直到下次行动。', en: "End turn with +20% DEF until this stack's next action." },
  'btip.auto.t':          { zh: 'AI 自动指挥', en: 'Auto-Battle AI' },
  'btip.auto.d':          { zh: '开启 AI 自动战斗（默认 2×），按 A 在当前行动后接管手动指挥。', en: 'Toggle AI auto-battle (2× default); press A to take over after the current action.' },
  'btip.speed.t':         { zh: '战斗动画倍速', en: 'Combat Speed' },
  'btip.speed.d':         { zh: '在 1x / 2x / 3x 战斗动画倍速间循环切换。', en: 'Cycle battle animation speed between 1x, 2x, and 3x.' },
  'btip.cam.t':           { zh: '战场镜头视角', en: 'Battle Camera' },
  'btip.cam.d':           { zh: '循环切换标准战术、电影低空与高空全局三大视角。', en: 'Cycle Classic Isometric, Dramatic Low, and High Tactical cameras.' },
  'btip.threat.t':        { zh: '敌军威胁范围', en: 'Enemy Threat Zones' },
  'btip.threat.d':        { zh: '高亮展示全部敌军可移动与打击覆盖格，精准规避走位风险。', en: 'Highlight movement & strike zones for all enemy stacks on the grid.' },
  'btip.log.t':           { zh: '战斗详尽日志', en: 'Combat Log' },
  'btip.log.d':           { zh: '展开或收起战场交锋记录，支持按全部/交锋/法术快速筛选。', en: 'Toggle the categorized combat log (All / Combat / Magic).' },
  'btip.spell.t':         { zh: '元素魔法书', en: 'Spellbook' },
  'btip.spell.d':         { zh: '展开四系元素法术书（1–6 键快速施放，ESC 或右键取消瞄准）。', en: 'Open the 4-school grimoire (Keys 1–6 quick-cast, ESC or RMB to cancel).' },
  'btip.quick.t':         { zh: '快速演算', en: 'Quick Resolve' },
  'btip.quick.d':         { zh: '简化模拟，战损可能不同（最多模拟 80 轮，跳过走位）。', en: 'Simplified simulation. Losses may differ (up to 80 rounds, skips positioning).' },
  'btip.retreat.t':       { zh: '战术撤退', en: 'Tactical Retreat' },
  'btip.retreat.d':       { zh: '损失 25% 兵力安全撤回己方主城，完整保留英雄、技能与宝物。', en: 'Withdraw to your castle (-25% troops) while keeping your Hero, skills, and relics.' },
  'otip.dayPhase.t':      { zh: '昼夜天时日晷', en: 'Day / Night Sundial' },
  'otip.castle.t':        { zh: '皇家城堡', en: 'Royal Castle' },
  'otip.hero.t':          { zh: '英雄档案', en: 'Hero Sheet' },
  'otip.kingdom.t':       { zh: '王国总览', en: 'Kingdom Overview' },
  'otip.codex.t':         { zh: '帝国图鉴', en: 'Royal Codex' },
  'otip.ach.t':           { zh: '生涯成就', en: 'Career Hall' },
  'otip.mute.t':          { zh: '音频开关', en: 'Audio Toggle' },
  'otip.settings.t':      { zh: '系统设置', en: 'System Settings' },
  'otip.endturn.t':       { zh: '结束回合', en: 'End Turn' },
  'otip.qtToggle.t':      { zh: '战役目标面板', en: 'Campaign Goals' },
  'otip.advSpell.t':      { zh: '大地图冒险魔法', en: 'Adventure Magic' },
  'otip.heroCenter.t':    { zh: '镜头定位英雄', en: 'Focus Active Hero' },
  'otip.tileInteract.t':  { zh: '脚下奇观地标', en: 'Revisit Landmark' },
  'otip.continueRoute.t': { zh: '续行远征路线', en: 'Resume March' },
  'otip.lastReport.t':    { zh: '战役详析战报', en: 'Battle Reports' },
  'otip.heroSleep.t':     { zh: '营地休整 / 唤醒', en: 'Rest / Wake Hero' },
  'otip.undo.t':          { zh: '撤销移动', en: 'Undo Movement' },
  'otip.worldmap.t':      { zh: '战略世界沙盘', en: 'Strategic World Atlas' },

  // 第二十二轮 Wave 20 魔法书 1-6 快施徽章、元素瞄准徽章、神器套装进度条与续档元数据胶囊
  'gr.hkHint':            { zh: '⌨ 1–6 快施 · ESC 取消', en: '⌨ 1–6 Quick-Cast · ESC Cancel' },
  'scb.school.fire':      { zh: '火系', en: 'Fire' },
  'scb.school.water':     { zh: '水系', en: 'Water' },
  'scb.school.air':       { zh: '气系', en: 'Air' },
  'scb.school.earth':     { zh: '土系', en: 'Earth' },
  'scb.school.holy':      { zh: '圣光', en: 'Holy' },
  'hero.set.stripEmpty':  { zh: '◇ 装备 2 件同系传奇神器即可激活套装共鸣', en: '◇ Equip 2 matching relics to activate Legendary Set Resonance' },
  'hero.set.activeShort': { zh: '已激活', en: 'Active' },
  'hero.set.missing':     { zh: '缺', en: 'Need' },
  // Phase 15: 宝物套装装备
  'hero.set.inKingdom':   { zh: '在行囊/副将 · 按 H 凑齐', en: 'in Stash/Ally · Press H' },
  'hero.set.completes':   { zh: '拾取即激活', en: 'Completes' },
  'hero.set.pull':        { zh: '调来凑套', en: 'Pull' },
  'hero.set.equipOne':    { zh: '✦ 一键凑齐【{set}】', en: '✦ Complete [{set}]' },
  'hero.set.equipMany':   { zh: '✦ 一键激活 {n} 套', en: '✦ Activate {n} Sets' },
  'hero.set.activeBadge': { zh: '★{n}套', en: '★{n} Sets' },
  'hero.set.activeBadgeOne': { zh: '★{n}套', en: '★{n} Set' },
  'hero.set.stashTag':    { zh: '行囊', en: 'Stash' },
  'hero.bagActive':       { zh: '随身生效', en: 'Active' },
  'hero.stashSetBadge':   { zh: '凑套', en: 'Set!' },
  'market.sellStashTag':  { zh: '行囊', en: 'Stash' },
  'market.breaksSet':     { zh: '拆套', en: 'Breaks Set' },

  // 第二十三轮 Wave 21 多英雄快捷队列、攻城投石车城防完整度悬停卡与仪式音效
  'hero.rosterTabHint':   { zh: '点击切换或按 Tab / N / 1–3 轮换英雄', en: 'Click or press Tab / N / 1–3 to cycle heroes' },
  'siege.cat.title':      { zh: '攻城投石车指令', en: 'Siege Catapult Targeting' },
  'siege.cat.auto':       { zh: '智能寻隙：自动优先轰击最薄弱城墙段，迅速撕开突击缺口。', en: 'Smart Breach: Auto-targets the weakest intact wall to open a breach fast.' },
  'siege.cat.north':      { zh: '北段城墙：集中火力轰击北翼 1–3 排城墙，掩护北路突进。', en: 'North Wall: Focuses fire on northern ramparts (Rows 1–3) for a north flank breach.' },
  'siege.cat.south':      { zh: '南段城墙：集中火力轰击南翼 5–7 排城墙，打开南路奇袭通道。', en: 'South Wall: Focuses fire on southern ramparts (Rows 5–7) for a south flank breach.' },
  'siege.cat.manual':     { zh: '精准锁定：持续轰击指定第 {row} 段城墙，直至彻底坍塌。', en: 'Manual Lock: Sustained barrage on Wall #{row} until breached.' },
  'siege.cat.hint':       { zh: '点击按钮循环切换模式 · 点击战场完好城墙可精准锁定', en: 'Click pill to cycle mode · Click any intact wall hex to lock' },
  'siege.wall.north':     { zh: '北段城墙', en: 'North Wall' },
  'siege.wall.gate':      { zh: '城门拱道', en: 'Gatehouse' },
  'siege.wall.south':     { zh: '南段城墙', en: 'South Wall' },
  'siege.gate.open':      { zh: '吊桥通路', en: 'Drawbridge Open' },
  'siege.wall.summary':   { zh: '已破 {b}/{tot} 段 · 完好 {i} 段', en: 'Breached {b}/{tot} · Intact {i}' },

  // 第二十四轮 Wave 22 王国作战室经济细分与五域跳转、自定义演武场战力天平与徽章、战斗飘字排版
  'kw.src.castle':        { zh: '城堡', en: 'Castle' },
  'kw.src.mines':         { zh: '矿脉', en: 'Mines' },
  'kw.src.grail':         { zh: '圣杯', en: 'Grail' },
  'kw.src.estates':       { zh: '理财/专长', en: 'Estates' },
  'kw.src.relic':         { zh: '神器', en: 'Relic' },
  'kw.src.week':          { zh: '周天象', en: 'Week' },
  'kw.regionsTitle':      { zh: '大陆五大疆域探索', en: 'Five Realms Mastery' },
  'kw.regionJumpHint':    { zh: '点击镜头飞跃至此疆域', en: 'Click to glide camera to this realm' },
  'kw.regionFogHint':     { zh: '尚未探明，派遣英雄探索对应方位解锁', en: 'Unexplored — send a hero to uncover this realm' },
  'kw.unexplored':        { zh: '未探明', en: 'Unexplored' },
  'sk.bal.even':          { zh: '势均力敌', en: 'Balanced Duel' },
  'sk.bal.ally':          { zh: '我军占优', en: 'Allied Advantage' },
  'sk.bal.enemy':         { zh: '敌军占优', en: 'Enemy Advantage' },
  'sk.scale.75':          { zh: '硬核 75%', en: 'Hardcore 75%' },
  'sk.scale.100':         { zh: '标准 100%', en: 'Standard 100%' },
  'sk.scale.125':         { zh: '精锐 125%', en: 'Elite 125%' },
  'sk.wm.ballista':       { zh: '🏹 弩车', en: '🏹 Ballista' },
  'sk.wm.tent':           { zh: '✚ 帐篷', en: '✚ First Aid Tent' },
  'sk.wm.ammo':           { zh: '📦 弹药车', en: '📦 Ammo Cart' },
  'sk.addFull':           { zh: '已满 6 编队（点击 × 可腾出编制）', en: 'Max 6 squads reached (click × to remove one)' },
  'sk.importPh':          { zh: '粘贴 SK1:... 演武分享码', en: 'Paste SK1:... skirmish share code' },
  'sk.importApply':       { zh: '载入对局', en: 'Load Match' },
  'sk.copied':            { zh: '✔ 已复制', en: '✔ Copied' },
  'sk.randTitle':         { zh: '随机史诗沙盘对局', en: 'Random Epic Sandbox Match' },
  'sk.importTitle':       { zh: '导入好友演武对局', en: 'Imported Skirmish Match' },
  'sk.wildLegion':        { zh: '野外军团', en: 'Wild Legion' },
  'sk.specTip':           { zh: '开启后双方均由战术 AI 自动决战（战中可随时按 A 接管）', en: 'Both sides fought by tactical AI (press A anytime to take over)' },

  // 第二十五轮 Wave 23 图鉴法术学派筛选、全双语三部曲与战场活跃单位徽章/状态提示
  'cdx.sf.all':           { zh: '全部法术', en: 'All' },
  'cdx.sf.fire':          { zh: '火系', en: 'Fire' },
  'cdx.sf.water':         { zh: '水系', en: 'Water' },
  'cdx.sf.air':           { zh: '气系', en: 'Air' },
  'cdx.sf.earth_holy':    { zh: '土系 / 圣光', en: 'Earth / Holy' },
  'cdx.sf.adventure':     { zh: '冒险魔法', en: 'Adventure' },
  'cdx.empty':            { zh: '未检索到匹配的图鉴条目，请尝试其他关键词', en: 'No matching codex entries found — try another keyword' },

  // 第二十六轮 Wave 24 沙盘城堡/矿场归属徽章、全模式 EN 终极零汉字清扫与摄影模式静谧提示
  'wm.own.player':        { zh: '👑 我方', en: '👑 Allied' },
  'wm.own.enemy':         { zh: '☠ 敌方', en: '☠ Enemy' },
  'wm.own.neutral':       { zh: '✦ 中立', en: '✦ Neutral' },

  // 第二十七轮 Wave 25 战斗日志回合分隔条与语义边轨、高对比无障碍升级
  'bl.roundDivider':      { zh: '— 第 {n} 回合 —', en: '— Round {n} —' },

  // 第二十八轮 Wave 27 经典 H3 英雄休整/唤醒 (Z)、圣杯沙盘脉冲与战场按钮悬停详解
  'hero.restShort':       { zh: '休整', en: 'Rest' },
  'hero.sleepBtn':        { zh: '💤 休整 (Z)', en: '💤 Rest (Z)' },
  'hero.wakeBtn':         { zh: '☀ 唤醒 (Z)', en: '☀ Wake (Z)' },
  'qt.grailAtlas':        { zh: '圣杯坐标已破译 · 沙盘定位 [T]', en: 'Grail Revealed · View Atlas [T]' },
  'qt.grailAtlasTip':     { zh: '点击直达战略沙盘查看八芒鎏金圣杯印记', en: 'Click to open Strategic Atlas spotlighting the Grail Seal' },
  'qt.stageBoss':         { zh: '黑龙决战 · 战力就绪', en: 'Final Battle · Ready' },
  'qt.stageSiege':        { zh: '夺取据点 · 攻占{name}', en: 'Seize Fort · {name}' },
  'qt.stageHard':         { zh: '黑龙：劲敌 · 建议整军', en: 'Dragon: Rival · Build Army' },
  'qt.stageDeadly':       { zh: '黑龙：极危 · 优先补兵', en: 'Dragon: Deadly · Reinforce' },
  'qt.stageScout':        { zh: '向{dir}探路 · 搜寻黑龙巢穴', en: 'Scout {dir} · Find Dragon Lair' },
  'qt.stageBuildup':      { zh: '整军推进 · 集结备战', en: 'Build Up · Rally Forces' },
  'qt.stageRoam':         { zh: '已通关 · 自由探索', en: 'Cleared · Free Roam' },
  'qt.sideShow':          { zh: '支线目标 ({done}/{total})', en: 'Side Goals ({done}/{total})' },
  'qt.sideHide':          { zh: '收起支线 ({done}/{total})', en: 'Hide Side ({done}/{total})' },
  'qt.locateOnlyTip':     { zh: '点击仅定位目标（左下主行动负责执行）', en: 'Click to locate only (bottom-left action executes)' },
  'bat.tip.wait':         { zh: '等待 (W)：暂缓行动至本回合后段，按速度逆序后手反制', en: 'Wait (W): Defer action until later this round in reverse SPD order' },
  'bat.tip.defend':       { zh: '防御 (D)：结束本回合行动，防御力 +20% 直至下次行动', en: 'Defend (D): End turn early and gain +20% DEF until next action' },
  'bat.tip.spell':        { zh: '魔法书 (S)：展开四系元素法术书（1–6 键快速施放）', en: 'Spells (S): Open 4-school spellbook (Keys 1–6 quick-cast)' },
  'bat.tip.ult':          { zh: '英雄绝技 (E)：释放当前职业专属战场王牌（每战一次）', en: 'Hero Ultimate (E): Unleash class signature trump card (1/battle)' },
  'bat.tip.auto':         { zh: '自动战斗 (A)：切换 AI 自动战斗，按 A 在当前行动后接管', en: 'Auto (A): Toggle AI auto-battle (press A to take over after this action)' },
  'bat.tip.quick':        { zh: '快速演算 (Q)：简化模拟，战损可能不同', en: 'Quick Resolve (Q): Simplified simulation. Losses may differ.' },
  'bat.tip.speed':        { zh: '战斗倍速 (F)：在 1x / 2x / 3x 动画速度间循环切换', en: 'Speed (F): Cycle 1x / 2x / 3x combat animation speed' },
  'bat.tip.retreat':      { zh: '战术撤退 (R)：损失 25% 兵力撤回城堡（保留英雄与宝物）', en: 'Retreat (R): Withdraw to castle (-25% troops, keeps Hero & relics)' },
  'bat.tip.log':          { zh: '战斗日志 (L)：展开或收起分类战术交锋记录', en: 'Combat Log (L): Toggle categorized battle log' },
  'bat.tip.cam':          { zh: '战场视角 (V)：循环切换标准 / 低空电影 / 高空全局视角', en: 'Camera (V): Cycle Classic / Low Cinematic / Overhead view' },
  'bat.tip.threat':       { zh: '敌军威胁 (T)：高亮全部敌军移动与攻击覆盖格', en: 'Threat (T): Highlight all enemy movement & attack ranges' },
  'bat.spellCancelled':   { zh: '已取消施法瞄准', en: 'Spell targeting cancelled' },
  'wm.travelSameDay':     { zh: '当日可达', en: 'Same day' },
  'wm.travelTilesDays':   { zh: '约 {d} 格 · {days} 天', en: '~{d} tiles · {days}d' },
  'wm.travelTilesSame':   { zh: '约 {d} 格 · 当日可达', en: '~{d} tiles · Same day' },
  'kw.obeliskTitle':      { zh: '远古方尖碑与圣杯线索', en: 'Ancient Obelisk & Grail Expedition' },
  'kw.grailRevealedBtn':  { zh: '圣杯坐标已破译 · 沙盘定位', en: 'Grail Revealed · View Atlas' },
  'kw.grailFound':        { zh: '传说圣杯已掘出', en: 'Holy Grail Unearthed' },
  'kw.atlasJump':         { zh: '战略沙盘 [T]', en: 'Atlas [T]' },
  'modal.returnMapHint':  { zh: '按回车或空格键返回大地图', en: 'Press Enter / Space to return to World Map' },
  'br.ribbonRounds':      { zh: '回合', en: 'Rounds' },
  'br.ribbonFlawless':    { zh: '零伤亡完胜', en: 'Flawless' },
  'br.ribbonQuick':       { zh: '速胜奔袭', en: 'Blitz' },
  'br.ribbonTactical':    { zh: '凯旋授勋', en: 'Tactical Win' },
  'br.ribbonDefiant':     { zh: '虽败犹荣', en: 'Defiant Stand' },
  'adv.needMp':           { zh: '还差 {n} 魔力', en: 'Need +{n} MP' },
  'adv.quickHint':        { zh: '快捷施法', en: 'Quick Cast' },
  'adv.overcharged':      { zh: '⚡ 超载魔力', en: '⚡ Overcharged' },
  'hero.relicTotal':      { zh: '宝物总加成', en: 'Relic Total' },
  'hero.relicNone':       { zh: '暂未装备宝物 · 探索奇观或宝物商行获取', en: 'None equipped · Explore Landmarks & Market' },
  'hero.setActiveCount':  { zh: '{n} 套共鸣激活', en: '{n} Set Active' },
  'slot.savedBadge':      { zh: '✔ 已保存', en: '✔ Saved' },
  'slot.quickSaveTip':    { zh: '快速保存当前战局到此槽位', en: 'Quick-save current campaign to this slot' },
  'slot.quickLoadTip':    { zh: '读取此存档槽位并继续征战', en: 'Load this saved campaign slot' },
  'tip.dayPhase':         { zh: '当前昼夜天时 · 点击切换「动态昼夜 / 常昼晴空」', en: 'Day/Night phase · Click to toggle Dynamic Cycle or Clear Day' },
  'tip.weekBadge':        { zh: '本周天象事件', en: 'Weekly Astrology Event' },
  'tip.battlePower':      { zh: '实时战场战力天平（随双方伤亡、治疗与复活实时动态演算）', en: 'Live Battle Power Balance (updates dynamically with casualties, heals & revives)' },
  'tip.castle':           { zh: '打开城堡建设与招募 (C)', en: 'Open Castle Construction & Recruitment (C)' },
  'tip.hero':             { zh: '英雄属性、宝物装备与部队编排 (H)', en: 'Hero Attributes, Relics & Army Roster (H)' },
  'tip.kingdom':          { zh: '王国经济、矿脉与圣杯线索 (K)', en: 'Kingdom Economy, Mines & Grail Progress (K)' },
  'tip.codex':            { zh: '兵种特技、法术与奇观图鉴 (B)', en: 'Units, Spells, Relics & Landmarks Codex (B)' },
  'tip.ach':              { zh: '生涯战绩与 Steam 成就', en: 'Career Records & Steam Achievements' },
  'tip.mute':             { zh: '一键切换静音 / 恢复声音', en: 'Toggle Master Audio Mute' },
  'tip.settings':         { zh: '音量、画质与多槽位存档 (Esc)', en: 'Audio, Graphics, Language & Save Slots (Esc)' },
  'tip.qtToggle':         { zh: '折叠 / 展开目标追踪面板', en: 'Collapse or expand Campaign Goals tracker' },
  'tip.advSpell':         { zh: '施放大地图战略魔法：回城术 / 苍鹰视野 / 疾风行军 (M · 1–6 速施)', en: 'Cast Adventure Magic: Town Portal / Eagle Eye / Wind March (M · Keys 1–6)' },
  'tip.heroCenter':       { zh: '镜头平滑定位到当前英雄 (F)', en: 'Smoothly focus camera on active Hero (F)' },
  'tip.tileInteract':     { zh: '重访当前脚下奇观地标', en: 'Revisit landmark on current tile' },
  'tip.continueRoute':    { zh: '继续沿预设跨日远征路线前进 (快捷键 G)', en: 'Resume queued multi-day march route (Key G)' },
  'tip.lastReport':       { zh: '查阅最近 8 场战役详细输出与战损分析', en: 'Inspect recent 8 battle damage & casualty reports' },
  'tip.heroSleep':        { zh: '英雄营地休整 / 唤醒 (快捷键 Z) — 点亮暖琥珀营地灯环并在 Tab / N 切换时自动跳过', en: 'Rest / Wake Hero (Key Z) — lights warm camp lantern ring and skips hero on Tab / N' },
  'tip.undo':             { zh: '撤销上一步移动 (Ctrl+Z)', en: 'Undo last movement step (Ctrl+Z)' },
  'tip.langToggle':       { zh: '切换简体中文 / English', en: 'Switch language: English / Chinese' },
  'tip.seedRow':          { zh: '留空为每次随机生成新大陆；输入相同种子可复现同款地形', en: 'Leave blank for a random archipelago, or enter a shared seed to replay the same map' },
  'tip.randSeed':         { zh: '生成随机地图种子', en: 'Generate random map seed' },
  'map.worldmapTip':      { zh: '打开全屏交互式战略世界沙盘 (T)', en: 'Open Fullscreen Strategic World Atlas (T)' },
  'map.minimapTip':       { zh: '全屏战略沙盘 (T) · 点击平移镜头', en: 'Strategic World Atlas (T) · Click to pan' },
  'tac.ribbonAria':       { zh: '首回合战前布阵栏', en: 'Round 1 Pre-Battle Tactics Bar' },
  'tac.badgeTip':         { zh: '首回合未行动前可免费调整己方站位，侧翼近战可触发 +12% 夹击加成', en: 'Free pre-battle positioning before Round 1 actions · Flanking melee grants +12% DMG' },
  'tac.hintTip':          { zh: '点击友军选中，再点前两列空六角格或另一友军互换站位', en: 'Click any ally, then click cols 1–2 or another ally to reposition or swap' },
  'tac.smartTip':         { zh: '智能布阵：自动将远程置于安全后排、重装步兵镇守中路、飞兵与骑兵部署两翼', en: 'Smart Formation: Auto-places ranged rear, heavy infantry center, and flyers/cavalry on flanks' },
  'tac.startTip':         { zh: '锁定当前阵型并立即开启战斗交锋', en: 'Lock current formation and begin combat immediately' },
  'tab.kbdHint':          { zh: '使用 ← / → 方向键快捷切换页签', en: 'Use ← / → Arrow keys to switch tabs' },
  'tab.castleAria':       { zh: '城堡功能页签', en: 'Castle Tabs' },
  'tab.codexAria':        { zh: '百科图鉴分类页签', en: 'Codex Categories' },
  'tab.helpAria':         { zh: '征战指南章节页签', en: 'Field Guide Sections' },
  'tab.atlasAria':        { zh: '战略沙盘图层筛选', en: 'Strategic Atlas Filters' },
  'tab.advAria':          { zh: '冒险法术学派筛选', en: 'Adventure Magic Schools' },
  'tab.achAria':          { zh: '生涯成就分类筛选', en: 'Achievement Filters' },
  'tab.campStepAria':     { zh: '三部曲战役章节导航', en: 'Campaign Trilogy Chapters' },
  'tab.campDecreeAria':   { zh: '皇室战前诏令选择', en: 'Royal Pre-Battle Decrees' },
  'help.tab.all':         { zh: '✦ 全景总览', en: '✦ Full Overview' },
  'help.tab.strategy':    { zh: '🏰 模式与大地图', en: '🏰 Modes & World' },
  'help.tab.town':        { zh: '🏛 3D主城与性能', en: '🏛 3D Town & Perf' },
  'help.tab.combat':      { zh: '⚔ 战术与快捷键', en: '⚔ Combat & Keys' },
  'wm.activeRouteDays':   { zh: '🧭 远征路线 · {n} 格 · {d} 天', en: '🧭 Active Route · {n} steps · {d}d' },
  'wm.activeRouteSame':   { zh: '🧭 远征路线 · {n} 格 · 当日', en: '🧭 Active Route · {n} steps · Same day' },
  'tab.arenaFormAria':    { zh: '下战阵型选择', en: 'Next Floor Formation' },
  'tab.arenaLadderAria':  { zh: '试炼塔里程碑阶梯', en: 'Arena Tower Milestone Ladder' },
  'tab.eventChoiceAria':  { zh: '王国事件抉择', en: 'Kingdom Event Choices' },
  'tab.spellSchoolAria':  { zh: '战斗魔法学派筛选', en: 'Combat Spellbook Schools' },
  'tab.heroFormAria':     { zh: '战场出阵阵型选择', en: 'Battlefield Formation Selection' },
  'tab.chestAria':        { zh: '古代宝箱奖励选择', en: 'Ancient Chest Reward Choice' },
  'tab.arenaChoiceAria':  { zh: '皇家角斗场训练选择', en: 'Royal Arena Discipline Choice' },
  'tab.diplomacyAria':    { zh: '外交交涉抉择', en: 'Diplomacy Encounter Choice' },
  'tab.tpAria':           { zh: '时空门城堡目的地选择', en: 'Town Portal Castle Destination' },
  'tab.vaultAria':        { zh: '远古宝库行动抉择', en: 'Ancient Vault Action Choice' },
  'tab.utopiaAria':       { zh: '龙之圣殿行动抉择', en: 'Dragon Utopia Action Choice' },
  'tab.arenaDraftAria':   { zh: '战后肉鸽赏赐三选一', en: 'Post-Wave Roguelite Boon Choices' },
  'tab.kwRosterAria':     { zh: '在编英雄军团快速切换', en: 'Active Hero Legion Roster' },
  'wm.canvasAria':        { zh: '交互式战略世界沙盘画布：点击任意地块平滑飞跃镜头', en: 'Interactive Strategic World Atlas canvas: click any tile to glide camera' },
  'castle.advisorRec':    { zh: '军师智荐', en: 'Advisor Pick' },
  'castle.advisorBuild':  { zh: '✦ 一键建造', en: '✦ Build Now' },
  'castle.advisorBalance':{ zh: '⚖ 市场配平', en: '⚖ Balance Mats' },
  'castle.advisorAllDone':{ zh: '👑 全部城镇设施已圆满竣工！', en: '👑 All Town Structures Complete!' },
  'castle.stablesExpress':{ zh: '🐎 皇家马厩特快：圣骑士征募 -10% 金 · 全英雄移 +2 · 野外驻防驿递就绪', en: '🐎 Royal Stables Express: -10% Champion Gold · +2 Move · Field Caravan Ready' },
  'castle.panoAria':      { zh: '城镇全景交互建筑导航', en: 'Interactive Town Panorama Buildings' },
  'dim.barTitle':         { zh: '次元之门', en: 'Dimension Door' },
  'dim.barHint':          { zh: '点击紫环内 6 格可通行陆地穿障瞬移', en: 'Click any passable tile within 6 hexes to blink' },
  'dim.barCancel':        { zh: '取消 (ESC)', en: 'Cancel (ESC)' },
  'modal.eventHint':      { zh: '按 1–3 或 ← / → + 回车抉择', en: 'Press 1–3 or ← / → + Enter to decide' },
  'modal.mustPickChoice': { zh: '请择定一项奖励（按 1/2/3）', en: 'Choose a reward first (press 1/2/3)' },
  'choice.keyHint':       { zh: '1–{n} 选择 · ← / → + 回车', en: '1–{n} Choose · ← / → + Enter' },
  'choice.keyHintOne':    { zh: '1 选择 · 回车确认', en: '1 Choose · Enter to confirm' },
  'choice.mustPickRange': { zh: '请先择定一项（按 1–{n}）', en: 'Choose an option first (press 1–{n})' },
  'ev.free':              { zh: '免费', en: 'Free' },
  'ev.armyFull':          { zh: '军团已满', en: 'Army full' },
  'ev.needGold':          { zh: '还差{n}金', en: 'Need {n} more Gold' },
  'ev.needWood':          { zh: '还差{n}木材', en: 'Need {n} more Wood' },
  'ev.needOre':           { zh: '还差{n}矿石', en: 'Need {n} more Ore' },
  'ev.unavailable':       { zh: '条件不足', en: 'Unavailable' },
  'dip.recruit':          { zh: '招安', en: 'Recruit' },
  'dip.flee':             { zh: '放行', en: 'Let Flee' },
  'dip.fight':            { zh: '开战', en: 'Fight' },
  'dip.noFight':          { zh: '免战、0经验', en: 'No fight, 0 XP' },
  'dip.casualtyRisk':     { zh: '可能战损', en: 'Casualty risk' },
  'br.relicLoot':         { zh: '宝物', en: 'Relic' },
  'modal.retryHint':      { zh: '按回车键重战本场', en: 'Press Enter to Retry Battle' },
  'modal.restartHint':    { zh: '按回车键重新启程', en: 'Press Enter for New Campaign' },
  'modal.defeatBackHint': { zh: '按回车或 ESC 退回战前地图', en: 'Press Enter or Esc to Return to Map' },
  'end.backPrebattle':    { zh: '↩ 退回战前地图', en: '↩ Return to Map' },
  'end.retryShort':       { zh: '⚔ 再战本场', en: '⚔ Retry Battle' },
  'end.returnedMapToast': { zh: '已退回战前地图，兵力与魔力已完全恢复。', en: 'Returned to map before battle — army & mana restored.' },
  'tavern.ready':         { zh: '可立即招募', en: 'Can Hire' },
  'tavern.needGold':      { zh: '还差 {n} 金', en: 'Need +{n}g' },
  'tavern.full':          { zh: '英雄满编 3/3', en: 'Roster Full 3/3' },
  'tavern.hired':         { zh: '✔ 已在麾下', en: '✔ Hired' },
  'seer.statusReady':     { zh: '✔ 已达标 · 可立即领奖', en: '✔ Complete · Ready to Claim' },
  'seer.statusActive':    { zh: '进行中 · {cur}/{tgt}', en: 'In Progress · {cur}/{tgt}' },
  'start.scenAria':       { zh: '选择战役剧本', en: 'Campaign Scenario Selection' },
  'start.heroAria':       { zh: '选择起始英雄职业', en: 'Starting Hero Class Selection' },
  'start.mutAria':        { zh: 'Steam 挑战词条开关', en: 'Challenge Mutator Toggles' },
  'start.seedAria':       { zh: '自定义地图种子', en: 'Custom Map Seed Input' },
  'q.active':             { zh: '当前行动', en: 'Acting Now' },
  'q.waited':             { zh: '等待中', en: 'Waited' },
  'q.nextRd':             { zh: '下回合', en: 'Next Round' },
  'sk.presetsAria':       { zh: '演武场史诗预设', en: 'Skirmish Battle Presets' },
  'sk.terrainAria':       { zh: '战场地形选择', en: 'Arena Biome Selection' },
  'sk.scaleAria':         { zh: '我军规模选择', en: 'Army Scale Selection' },
  'sk.classAria':         { zh: '统帅职业选择', en: 'Commander Class Selection' },
  'sk.wmAria':            { zh: '战争器械与观战开关', en: 'War Machines & Spectator Toggles' },
  'sk.addUnitAria':       { zh: '选择要增编的兵种', en: 'Select unit to add to army' },

  // 全屏 3D 典藏版主城界面（Town Screen）与性能画质设置
  'town.screenAria':      { zh: '王国主城全景界面', en: 'Full-Screen Royal Town Screen' },
  'town.capitalRoyal':    { zh: '翡翠王都圣城', en: 'Emerald Royal Capital' },
  'town.fortDread':       { zh: '光复暗影要塞', en: 'Liberated Dread Keep' },
  'town.fortLv1':         { zh: '城防 Lv.1', en: 'Fort Lv.1' },
  'town.fortLv2':         { zh: '内城 Lv.2', en: 'Citadel Lv.2' },
  'town.fortLv3':         { zh: '巨城 Lv.3', en: 'Castle Lv.3' },
  'town.leaveEsc':        { zh: '离开主城 (ESC)', en: 'Leave (ESC)' },
  'town.cam.overview':    { zh: '全景', en: 'Overview' },
  'town.cam.citadel':     { zh: '主堡', en: 'Citadel' },
  'town.cam.barracks':    { zh: '兵营', en: 'Barracks' },
  'town.cam.arcane':      { zh: '魔法塔', en: 'Arcane' },
  'town.cam.market':      { zh: '商行', en: 'Market' },
  'town.cam.orbit':       { zh: '环绕', en: 'Orbit' },
  'town.camAria':         { zh: '3D 主城镜头预设视角', en: '3D Town Camera Presets' },
  'town.screenAria':      { zh: '王国主城全景', en: 'Full-Screen 3D Royal Town' },
  'town.drawerAria':      { zh: '主城功能面板', en: 'Town Building Panel' },
  'town.view.bp':         { zh: '2D 蓝图', en: '2D Map' },
  'town.view.3d':         { zh: '3D 全景', en: '3D View' },
  'town.viewTip':         { zh: '切换 3D 实景主城与 2D 交互式建筑蓝图全景 (B / 手柄 Start)', en: 'Toggle between 3D Town Panorama and 2D Interactive Blueprint (B / Gamepad Start)' },
  'town.drawer.hide':     { zh: '收起面板', en: 'Hide Panel' },
  'town.drawer.show':     { zh: '展开面板', en: 'Open Panel' },
  'town.drawer.hideTip':  { zh: '收起右侧功能抽屉，无遮挡纵览 3D 主城全景', en: 'Collapse drawer for an unobstructed 3D Town Panorama view' },
  'town.drawer.showTip':  { zh: '展开当前主城功能面板', en: 'Expand active Town building panel' },
  'town.tab.recruit':     { zh: '兵营', en: 'Barracks' },
  'town.tab.build':       { zh: '建设', en: 'Build' },
  'town.tab.mage':        { zh: '魔法塔', en: 'Mage' },
  'town.tab.tavern':      { zh: '酒馆', en: 'Tavern' },
  'town.tab.market':      { zh: '商行', en: 'Market' },
  'town.tab.garrison':    { zh: '驻防', en: 'Garrison' },
  'town.sub.recruit':     { zh: '皇家兵营 · 招募与进阶', en: 'Royal Barracks · Recruit & Promote' },
  'town.sub.build':       { zh: '市政厅 · 城镇建设树', en: 'Town Hall · Construction Grid' },
  'town.sub.mage':        { zh: '魔法高塔 · 奥术法术神殿', en: 'Mage Guild · Arcane Spell Shrine' },
  'town.sub.tavern':      { zh: '英雄酒馆 · 招募与密报', en: 'Hero Tavern · Recruit & Rumors' },
  'town.sub.market':      { zh: '王国商行 · 交易与铁匠铺', en: 'Marketplace · Trade & Forge' },
  'town.sub.garrison':    { zh: '城防驻军 · 编队与驿站', en: 'Castle Garrison · Army & Caravan' },
  'town.mage.lv':         { zh: '当前等级', en: 'Guild Level' },
  'town.mage.mpBonus':    { zh: '全英雄魔力上限', en: 'Hero Max MP Bonus' },
  'town.mage.spBonus':    { zh: '法术威力增幅', en: 'Spell Power' },
  'town.mage.heroMp':     { zh: '当前英雄魔力', en: 'Active Hero MP' },
  'town.mage.tier1':      { zh: '一阶奥术 · 基础法术与冒险魔法', en: 'Tier 1 · Core Combat & Adventure Spells' },
  'town.mage.tier2':      { zh: '二阶秘法 · 需魔法塔 II 级', en: 'Tier 2 · Requires Mage Guild Lv.2' },
  'town.mage.tier3':      { zh: '三阶终极禁咒 · 需魔法塔 III 级', en: 'Tier 3 · Requires Mage Guild Lv.3' },
  'town.mage.unlocked':   { zh: '✔ 已研习', en: '✔ Unlocked' },
  'town.mage.locked':     { zh: '🔒 需升级魔法塔', en: '🔒 Upgrade Guild' },
  'town.mage.advTag':     { zh: '冒险', en: 'Adv.' },
  'town.mage.combatTag':  { zh: '战斗', en: 'Combat' },
  'town.mage.up2':        { zh: '✦ 升级魔法塔 II', en: '✦ Upgrade to Lv.2' },
  'town.mage.up3':        { zh: '✦ 升级魔法塔 III', en: '✦ Upgrade to Lv.3' },
  'town.mage.maxed':      { zh: '👑 魔法高塔 III 级圆满 · 全系奥术与终极禁咒已开放研习', en: '👑 Mage Guild Lv.3 Mastered · All 4 Schools & Ultimate Spells Unlocked' },
  'town.buildBanner':     { zh: '✦ 竣工落成：{name}', en: '✦ CONSTRUCTED: {name}' },
  'town.focusBtn':        { zh: '聚焦', en: 'Focus' },
  'town.focusTip':        { zh: '聚焦 3D 镜头近距离欣赏此建筑', en: 'Focus 3D camera up close on this building' },
  'town.dock.splitBtn':   { zh: '✂ 拆分', en: '✂ Split' },
  'town.dock.splitTip':   { zh: '将已选中的部队一分为二（快捷键：Shift+点击）', en: 'Split selected stack 50/50 (Shortcut: Shift+Click)' },
  'town.hotkeys':         { zh: '⌨ 1–6 视角 · B 2D蓝图 · R 招募 · A 魔法塔 · T 酒馆 · M 商行 · G 驻防 · O 环绕 · H 纯景 · Tab 切城 · ESC 逐级返回', en: '⌨ 1–6 Views · B Blueprint · R Recruit · A Mage · T Tavern · M Market · G Garrison · O Orbit · H Clean · Tab Castle · ESC Back' },
  'town.showcase.btn':    { zh: '纯景', en: 'Clean' },
  'town.showcase.tip':    { zh: '纯景观赏模式 (H) — 隐藏界面沉浸欣赏全屏 3D 主城', en: 'Clean Showcase Mode (H) — Hide UI to admire full-screen 3D Citadel' },
  'town.showcase.exit':   { zh: '👁 纯景观赏模式 · 按 H 或点击恢复主城界面', en: '👁 Clean Showcase Mode · Press H or Click to Restore Town UI' },
  'town.qty.hire':        { zh: '募 ×{n}', en: 'Hire ×{n}' },
  'town.qty.pwr':         { zh: '+{n} 战力', en: '+{n} PWR' },
  'town.mkt.targetTag':   { zh: '⚡ 军师目标建筑缺口配平', en: '⚡ Advisor Target Material Balance' },
  'town.mkt.readyGo':     { zh: '✦ 建材已齐 · 前往建造', en: '✦ Ready · Build Now' },
  'town.tav.power':       { zh: '初始军力', en: 'Legion PWR' },
  'town.tav.spec':        { zh: '个人专长', en: 'Specialty' },
  'town.qpill.aria':      { zh: '3D 主城建筑快捷导览', en: '3D Town Building Quick-Jump' },
  'town.qpill.citadel':   { zh: '主堡', en: 'Citadel' },
  'town.qpill.barracks':  { zh: '兵营', en: 'Barracks' },
  'town.qpill.mage':      { zh: '魔法塔', en: 'Mage' },
  'town.qpill.tavern':    { zh: '酒馆', en: 'Tavern' },
  'town.qpill.market':    { zh: '商行', en: 'Market' },
  'town.qpill.stables':   { zh: '马厩', en: 'Stables' },
  'town.qpill.grail':     { zh: '圣杯', en: 'Grail' },
  'town.qpill.tipBuilt':  { zh: '{name}（已建成）· 点击聚焦 3D 镜头并打开面板', en: '{name} (Built) · Click to focus 3D camera & open panel' },
  'town.qpill.tipReady':  { zh: '{name}（资源已备 · 可立即建造/升级）· 点击聚焦前往', en: '{name} (Ready to Build/Upgrade) · Click to focus & act' },
  'town.qpill.tipGhost':  { zh: '{name}（尚未建造）· 点击聚焦空地并查看需求', en: '{name} (Unbuilt) · Click to focus plot & inspect' },
  'town.dot.buildAdvisor':{ zh: '军师推荐建筑已备齐资源，可立即建造！', en: 'Advisor recommended building is affordable now!' },
  'town.dot.buildReady':  { zh: '有新城镇建筑可立即兴建！', en: 'New town building ready to construct!' },
  'town.dot.recruitReady':{ zh: '兵营有可立即招募的兵力或精锐升级！', en: 'Troops or Elite upgrade ready to recruit!' },
  'town.dot.mageReady':   { zh: '魔法高塔可立即升级解锁更高阶奥术！', en: 'Mage Guild ready to upgrade for higher-tier spells!' },
  'town.focusActive':     { zh: '已聚焦', en: 'Focused' },
  'town.threat.title':    { zh: '驻防 vs 来袭威胁对比', en: 'Garrison vs Realm Threat' },
  'town.threat.def':      { zh: '城防总战力', en: 'Defense PWR' },
  'town.threat.foe':      { zh: '预估来袭', en: 'Est. Raid' },
  'town.threat.win':      { zh: '🛡 压制来袭', en: '🛡 Dominating Raid' },
  'town.threat.even':     { zh: '⚔ 势均力敌', en: '⚔ Evenly Matched' },
  'town.threat.warn':     { zh: '⚠ 城防告急', en: '⚠ Vulnerable' },
  'town.gar.touchHint':   { zh: '📱 触屏 / 鼠标快操：轻点槽位 A → 轻点槽位 B 即刻互换、合并或移入驻防！', en: '📱 Touch / Click: Tap Slot A → Tap Slot B to swap, merge, or transfer instantly!' },
  'town.rec.summary':     { zh: '满募预估 +{pwr} 战力 · 需 {cost}', en: 'Recruit All: +{pwr} PWR · {cost}' },
  'town.rec.summaryEmpty':{ zh: '军团满编 7/7 或国库暂不足以继续征募', en: 'Army full (7/7) or insufficient treasury' },
  'town.rec.weeklyLine':  { zh: '每周免费增援：枪兵×{p} · 弓手×{a}', en: 'Weekly Free Growth: Pike×{p} · Arch×{a}' },
  'town.inc.goldTitle':   { zh: '每日金币收入明细 (+{n}/天)', en: 'Daily Gold Income Breakdown (+{n}/day)' },
  'town.inc.woodTitle':   { zh: '每日木材产出来源 (+{n}/天)', en: 'Daily Wood Income Breakdown (+{n}/day)' },
  'town.inc.oreTitle':    { zh: '每日矿石产出来源 (+{n}/天)', en: 'Daily Ore Income Breakdown (+{n}/day)' },
  'town.inc.noMat':       { zh: '当前暂无矿脉日产 · 占领矿场或在商行兑换', en: 'No daily mine income yet · Flag mines or trade in Marketplace' },
  'town.inc.clickMarket': { zh: '点击直达王国商行调配建材或市政厅升级', en: 'Click to open Marketplace exchange or Town Hall' },
  'town.dock.garrison':   { zh: '城防驻军', en: 'Garrison' },
  'town.dock.visiting':   { zh: '拜访英雄', en: 'Visiting' },
  'town.dock.takeAll':    { zh: '移入英雄', en: 'Take All' },
  'town.dock.sort':       { zh: '整编', en: 'Sort' },
  'town.dock.quickGrow':  { zh: '快捷征募', en: 'Quick Hire' },
  'town.dock.swapHint':   { zh: '左键点击两格互换 / 合并 / 转移 · 双击快转 · Shift+点击拆分', en: 'Click 2 slots to swap / merge / transfer · Double-click quick move · Shift+Click split' },
  'town.dock.selected':   { zh: '已选中【{name} ×{n}】— 点击另一格互换、合并或转移', en: 'Selected [{name} ×{n}] — click another slot to swap, merge, or move' },
  'town.dock.splitOk':    { zh: '已将【{name}】一分为二编队', en: 'Split [{name}] stack into two squads' },
  'town.dock.splitFull':  { zh: '该军团 7 格已满，无法继续拆分', en: 'All 7 army slots are full — cannot split' },
  'town.dock.swapped':    { zh: '已完成部队换位编排', en: 'Troop slots swapped' },
  'town.dock.merged':     { zh: '已合并同系【{name}】部队', en: 'Merged [{name}] stacks' },
  'town.dock.moved':      { zh: '已调遣【{name} ×{n}】', en: 'Transferred [{name} ×{n}]' },
  'town.dock.keepOne':    { zh: '拜访英雄至少保留 1 支护卫部队', en: 'Visiting Hero must keep at least 1 escort stack' },
  'town.pin.built':       { zh: '✔ 已建成', en: '✔ Built' },
  'town.pin.unbuilt':     { zh: '◇ 未建造', en: '◇ Unbuilt' },
  'town.pin.enter':       { zh: '✦ 点击进入功能面板', en: '✦ Click to open panel' },
  'town.pin.build':       { zh: '⚒ 点击前往建造', en: '⚒ Click to construct' },
  'town.bp.title':        { zh: '2D 交互式建筑蓝图全景', en: '2D Interactive Town Blueprint' },
  'town.bp.close':        { zh: '返回 3D', en: 'Back to 3D' },
  'town.caravan.title':   { zh: '皇家马厩 · 驻防驿车调度', en: 'Royal Stables · Garrison Caravan' },
  'town.caravan.ready':   { zh: '🐎 皇家马厩已竣工：全军英雄每日移动力 +2，骑士征募 -10%，驻防兵团可随时一键增援在阵英雄！', en: '🐎 Royal Stables Active: +2 Daily Move for all heroes, -10% Champion cost, and instant garrison reinforcement!' },
  'town.caravan.locked':  { zh: '尚未修建【皇家马厩】。建成后所有英雄每日移速 +2，骑士招募九折，并开启驿车远程补给！', en: 'Royal Stables not built yet. Construct it in Town Hall for +2 daily movement, -10% Champion cost, and Caravan supply!' },
  'town.recruitAll':      { zh: '⚔ 一键满募', en: '⚔ Recruit All' },
  'town.recruitAllTip':   { zh: '优先招募高阶精锐与当前主力兵种，尽可能补满兵力', en: 'Recruit highest-tier available troops to maximize army strength' },
  'town.switchCastle':    { zh: '切换城堡', en: 'Switch Castle' },
  'town.3dHint':          { zh: '悬停或点击 3D 主城建筑直达功能 · 右侧可随时收起抽屉', en: 'Hover or click any 3D citadel building · Collapse drawer to admire panorama' },
  'town.wing.civic':      { zh: '🏛 政务与城防', en: '🏛 Civic & Fortification' },
  'town.wing.arcane':     { zh: '🔮 魔法与奇观', en: '🔮 Arcane & Wonders' },
  'town.wing.logistics':  { zh: '⚒ 军需与后勤', en: '⚒ Economy & Logistics' },
  'town.prog.title':      { zh: '王城繁盛度', en: 'Town Prosperity' },
  'town.prog.sovereign':  { zh: '👑 皇家鼎盛盛世 · 12/12 圆满竣工', en: '👑 Royal Prosperity Sovereign · 12/12 Complete' },
  'town.req.prefix':      { zh: '前置：', en: 'Req: ' },
  'town.req.jumpTip':     { zh: '点击定位前置建筑【{name}】并高亮 3D 地块', en: 'Jump to prerequisite [{name}] & highlight 3D plot' },
  'town.dock.heroSheet':  { zh: '⚔ 装备', en: '⚔ Relics' },
  'town.dock.heroSheetTip': { zh: '打开【{name}】英雄面板查看技能与更换神器装备', en: 'Open [{name}] Hero Sheet to manage Relics & Skills' },
  'town.leave.todoBuild':    { zh: '{n} 座建筑资源已备', en: '{n} structure(s) ready to build' },
  'town.leave.todoBarracks': { zh: '兵营可升级精锐', en: 'Elite Barracks ready to upgrade' },
  'town.leave.todoRecruit':  { zh: '兵营有兵力可招募', en: 'Troops ready to hire' },
  'town.leave.tipTodo':      { zh: '离开主城返回大地图 (ESC)\n✦ 城内待办：{items}', en: 'Leave Town to World Map (ESC)\n✦ Ready in Town: {items}' },
  'town.leave.tipClean':     { zh: '离开主城返回大地图 (ESC)\n✔ 城务妥善，随时可率军出征！', en: 'Leave Town to World Map (ESC)\n✔ Town affairs are in order — ready to march!' },
  'town.whisper.text':       { zh: '✦ 直接点击 3D 建筑进入功能 · 拖拽环绕 · 滚轮缩放 · 点击底部双排兵槽互换驻防', en: '✦ Click 3D buildings to open panels · Drag to orbit · Scroll to zoom · Click army slots to swap garrison' },
  'town.whisper.dismiss':    { zh: '知道了，不再提示', en: 'Dismiss tip' },
  'town.impact.city_hall':    { zh: '+500 金/天', en: '+500g/day' },
  'town.impact.capitol':      { zh: '+1000 金/天', en: '+1000g/day' },
  'town.impact.citadel':      { zh: '+35% 兵力 · 城防 Lv.2', en: '+35% Growth · Fort Lv.2' },
  'town.impact.castle_keep':  { zh: '+50% 兵力 · +5% 士气', en: '+50% Growth · +5% Morale' },
  'town.impact.tavern':       { zh: '3 英雄上限 · +3% 士气', en: '3 Heroes · +3% Morale' },
  'town.impact.mage_guild_2': { zh: '2阶法术 · 回城术', en: 'Lv.2 Spells · Portal' },
  'town.impact.mage_guild_3': { zh: '3阶禁咒 · +15% 法伤', en: 'Lv.3 Spells · +15% DMG' },
  'town.impact.marketplace':  { zh: '资源配平 · 宝物商行', en: 'Trade · Relic Shop' },
  'town.impact.blacksmith':   { zh: '战争器械 · 神器锻造', en: 'War Machines · Forge' },
  'town.impact.stables_town': { zh: '+2 移速 · 骑士 -10% 金', en: '+2 Move · -10% Knight' },
  'town.impact.grail_shrine': { zh: '圣殿天使 · +100% 产量', en: 'Archangels · +100% Growth' },
  'town.heroSwitch':      { zh: '拜访英雄', en: 'Switch Hero' },
  'town.siege.title':     { zh: '🛡 城防战备总览', en: '🛡 Siege Defense Readiness' },
  'town.siege.lv1':       { zh: '木栅营寨', en: 'Timber Fort' },
  'town.siege.lv2':       { zh: '内城要塞 · +护城河', en: 'Citadel · +Moat' },
  'town.siege.lv3':       { zh: '宏伟巨城 · +双箭塔', en: 'Grand Castle · +Towers' },
  'town.siege.garPow':    { zh: '驻防总战力', en: 'Garrison Power' },
  'town.siege.growth':    { zh: '每周兵力倍率', en: 'Weekly Growth' },
  'town.siege.defBonus':  { zh: '守城工事增益', en: 'Fortification Bonus' },
  'town.siege.bonus1':    { zh: '基础城垣防御', en: 'Base Curtain Wall' },
  'town.siege.bonus2':    { zh: '护城河防线 · 产量 +35%', en: 'Moat Defense · +35% Growth' },
  'town.siege.bonus3':    { zh: '双箭塔齐射 · 士气 +5% · +85%', en: 'Twin Towers · +5% Morale · +85%' },
  'town.siege.upCitadel': { zh: '🏰 建造内城堡垒', en: '🏰 Build Citadel' },
  'town.siege.upKeep':    { zh: '👑 升级皇家巨城', en: '👑 Upgrade to Grand Castle' },
  'town.siege.maxed':     { zh: '👑 终极雄城防线已圆满竣工 · 护城河与双箭塔严阵以待', en: '👑 Ultimate Fortress Complete · Moat & Twin Watchtowers Active' },
  'town.siege.readyHigh': { zh: '坚如磐石', en: 'Fortified' },
  'town.siege.readyMid':  { zh: '具备防卫', en: 'Defended' },
  'town.siege.readyLow':  { zh: '亟待驻防', en: 'Unguarded' },
  'set.q.auto':           { zh: '自动（智能稳帧）', en: 'Auto (Adaptive)' },
  'set.q.hint.auto':      { zh: '智能稳帧：高画质起步，按帧耗时动态调节泛光与分辨率，自动兼顾清晰与流畅。', en: 'Adaptive: Starts High and dynamically tunes Bloom & resolution scaling for smooth FPS.' },
  'set.q.hint.high':      { zh: '高画质：最高 1.5× 分辨率、PCF 柔和阴影与半分辨率泛光，适合独显桌面端。', en: 'High: Up to 1.5× DPR, PCF soft shadows & half-res Bloom — ideal for desktop GPUs.' },
  'set.q.hint.medium':    { zh: '中画质：1.25× 分辨率与 1024 阴影，关闭泛光直出渲染，大幅降低 GPU 负载。', en: 'Medium: 1.25× DPR & 1024 shadows with Bloom bypassed for fast, crisp gameplay.' },
  'set.q.hint.low':       { zh: '省电流畅：1.0× 原生分辨率，关闭实时阴影与泛光，轻薄本与移动端极致流畅。', en: 'Low: 1.0× native DPR with shadows & Bloom disabled for maximum FPS & battery.' },
  'set.perf.live':        { zh: '⚡ 当前有效档位 {tier} · {fps} FPS ({ms}ms) · {calls} Calls · {tris}k Tris', en: '⚡ Effective {tier} · {fps} FPS ({ms}ms) · {calls} Calls · {tris}k Tris' },
  'set.perfHud':          { zh: '显示帧率 / 性能监控 HUD (F9)', en: 'Show FPS / Performance HUD (F9)' },
  'set.perfHudOn':        { zh: '已开启 (F9)', en: 'Shown (F9)' },
  'set.perfHudOff':       { zh: '已关闭 (F9)', en: 'Hidden (F9)' },

  // 首日双丰收（①+②）& 极简 HUD / 开始页双语词条
  'start.recSub':         { zh: '翡翠龙岛 · 普通 · 圣殿骑士', en: 'Emerald Isle · Normal · Paladin' },
  'start.startRec':       { zh: '开始征程', en: 'Start Campaign' },
  'start.continueShort':  { zh: '继续征程', en: 'Continue' },
  'start.custom':         { zh: '自定义', en: 'Custom' },
  'start.more':           { zh: '其他玩法', en: 'More Modes' },
  'start.langShort':      { zh: 'EN', en: '中文' },
  'pa.fight':             { zh: '迎战 {name}', en: 'Fight {name}' },
  'pa.capture':           { zh: '占领 {name}', en: 'Capture {name}' },
  'pa.loot':              { zh: '拾取 {name}', en: 'Loot {name}' },
  'pa.visit':             { zh: '探索 {name}', en: 'Visit {name}' },
  'pa.raid':              { zh: '趁夜突袭 · {name}', en: 'Night Raid · {name}' },
  'pa.invest':            { zh: '王国首投 · 建城募兵', en: 'First Invest · Castle' },
  'pa.investSub':         { zh: '0 步 · 建议会/升兵营', en: '0 MP · Build & Recruit' },
  'pa.march':             { zh: '疾风行军 · {name}', en: 'Wind March · {name}' },
  'pa.marchNoTarget':     { zh: '疾风行军', en: 'Wind March' },
  'pa.continue':          { zh: '续行', en: 'Resume' },
  'pa.nextHero':          { zh: '切换 {name}', en: 'Next: {name}' },
  'pa.endTurn':           { zh: '结束回合', en: 'End Turn' },
  'pa.mineSub':           { zh: '+{n} 金/天', en: '+{n}g/day' },
  'pa.chestSub':          { zh: '金币或经验', en: 'Gold or XP' },
  'pa.goldSub':           { zh: '移动 {cost} · +{n} 金', en: 'Cost {cost} · +{n}g' },
  'pa.towerSub':          { zh: '移动 {cost} · 驱散迷雾', en: 'Cost {cost} · Clear Fog' },
  'pa.towerSubNow':       { zh: '立即登塔 · 驱散迷雾', en: 'Ascend · Clear Fog' },
  'pa.raidSub':           { zh: '移动 {cost} · 明日 +{pct}%', en: 'Cost {cost} · +{pct}% tmrw' },
  'pa.raidSubNow':        { zh: '立即开战 · 明日 +{pct}%', en: 'Engage · +{pct}% tmrw' },
  'pa.bootsSub':          { zh: '移动 {cost} · 每日 +3 步', en: 'Cost {cost} · +3 Move/d' },
  'pa.windmillSub':       { zh: '移动 {cost} · 周常补给', en: 'Cost {cost} · Weekly Loot' },
  'pa.windmillSubNow':    { zh: '立即领取每周补给', en: 'Claim Weekly Loot' },
  'pa.marchSub':          { zh: '移动 {cost}', en: 'Cost {cost}' },
  'pa.shortFmt':          { zh: '还差 {n}', en: '{n} short' },
  'pa.moveFmt':           { zh: '移动 {mp}/{max}', en: 'Move {mp}/{max}' },
  'pa.heroesLeft':        { zh: '{n} 位英雄可动', en: '{n} hero(es) left' },
  'pa.incomeFmt':         { zh: '+{n}g', en: '+{n}g' },
  'pa.boss':              { zh: '决战黑龙巢穴', en: 'Face Black Dragon' },
  'pa.bossSub':           { zh: '移动 {cost} · 击败即通关', en: 'Move {cost} · Final Battle' },
  'pa.bossSubNow':        { zh: '立即接战 · 击败即通关', en: 'Engage · Final Battle' },
  'pa.siege':             { zh: '攻占{name}', en: 'Siege {name}' },
  'pa.siegeDefault':      { zh: '暗黑堡垒', en: 'Enemy Fort' },
  'pa.siegeSub':          { zh: '移动 {cost} · 日增500金', en: 'Move {cost} · +500g/d' },
  'pa.siegeSubNow':       { zh: '立即攻城 · 日增500金', en: 'Siege Now · +500g/d' },
  'pa.reinforce':         { zh: '回城整军补兵', en: 'Reinforce Army' },
  'pa.reinforceSub':      { zh: '0 步 · 城堡招兵增援', en: '0 MP · Recruit Troops' },
  'pa.threatHardSub':     { zh: '劲敌 · 建议整军', en: 'Rival · Build Army' },
  'pa.threatDeadlySub':   { zh: '极危 · 优先补兵', en: 'Deadly · Reinforce' },
  'pa.clearGuard':        { zh: '清除沿途守军', en: 'Clear Route Guard' },
  'pa.clearGuardSub':     { zh: '移动 {cost} · 战利+{n}金', en: 'Move {cost} · +{n}g' },
  'pa.clearGuardBuildSub':{ zh: '移动 {cost} · 整军练兵', en: 'Move {cost} · Build Army' },
  'pa.scoutLair':         { zh: '向{dir}探路龙巢', en: 'Scout {dir} · Lair' },
  'pa.scoutSub':          { zh: '移动 {cost} · 探索迷雾', en: 'Move {cost} · Clear Fog' },
  'bat.firstTip':         { zh: '圣光号令 E · 全军祝福 2 回合，留 4 魔力', en: 'Light Command E · Bless for 2 rounds, save 4 MP' },
  'bat.firstAttackTip':   { zh: '点击敌人攻击', en: 'Click an enemy to attack' },
  'set.grp.quick':        { zh: '快捷入口', en: 'Quick Access' },
  'set.quick.hero':       { zh: '英雄', en: 'Hero' },
  'set.quick.kingdom':    { zh: '王国', en: 'Kingdom' },
  'set.quick.codex':      { zh: '图鉴', en: 'Codex' },
  'set.quick.ach':        { zh: '成就', en: 'Awards' },
  'chest.levelUp':        { zh: 'Lv.{from} → Lv.{to} (+{sp} 技能点)', en: 'Lv.{from} → Lv.{to} (+{sp} Skill Pt)' },
  'adv.recommended':      { zh: '推荐补救', en: 'Recommended' },
  'br.shareMeta':         { zh: '剧本 {scen} · {diff} · 种子 {seed}', en: '{scen} · {diff} · Seed {seed}' },
  'br.challengeIsle673':  { zh: '挑战同款种子：你能不靠疾风行军双收金矿与宝箱吗？', en: 'Same seed challenge: Can you take both Gold Mine & Chest without Wind March?' },
  'br.copyBtn':           { zh: '📋 复制战报与同图链接', en: '📋 Copy Report & Map Link' },
  'br.shareLink':         { zh: '👉 同图开战：{url}', en: '👉 Play same map: {url}' },
  'share.victoryTpl':     { zh: '🏆【英雄无敌3D·王座纪元】{day}天通关《{scen}》· {score}分（{rank}）\n👉 挑战同款种子 {seed}：{url}', en: '🏆 [HoMM 3D · Age of Thrones] Cleared {scen} in {day}d · Score {score} ({rank})\n👉 Beat my seed {seed}: {url}' },
  'share.kingdomSeed':    { zh: '🎲《王座纪元》同图种子 {seed}（{scen}·{diff}）：{url}', en: '🎲 [HoMM 3D] Map Seed {seed} ({scen} · {diff}): {url}' },
  'start.inboundSub':     { zh: '🎲 同种挑战：{seed} · {scen} · {diff} · {hero}', en: '🎲 Seed Challenge: {seed} · {scen} · {diff} · {hero}' },
  'start.inboundNote':    { zh: '🎲 已载入好友种子 {seed}，点下方难度即刻开战', en: "🎲 Friend's seed {seed} loaded — pick difficulty below to start" },
  'bat.aux':              { zh: '辅助', en: 'More' },
  'bat.auxAuto':          { zh: '自动接管中', en: 'AI Active' },
  'bat.auxPending':       { zh: '接管中', en: 'Taking over' },
  'bat.auxTip':           { zh: '展开/收起辅助战斗操作（自动/快速演算/倍速/撤退）', en: 'Toggle auxiliary combat actions (Auto / Quick Resolve / Speed / Retreat)' },
  'town.pillsToggle':     { zh: '建筑导览', en: 'Buildings' },
  'town.pillsToggleTip':  { zh: '展开/收起 3D 建筑快捷导览、镜头预设与纯景模式', en: 'Toggle 3D building guide, camera presets & showcase mode' },

  // Phase 4: 城镇决策简练（专长推荐 / 折叠基础兵 / 智能补兵 / 建造队列）
  'town.rec.specialtyTag':      { zh: '主将专长', en: 'Specialty' },
  'town.rec.showBase':          { zh: '▸ 展开基础兵种 (5)', en: '▸ Show Base Units (5)' },
  'town.rec.hideBase':          { zh: '▾ 收起基础兵种 (5)', en: '▾ Hide Base Units (5)' },
  'town.rec.smartBtn':          { zh: '⚡ 一键补兵', en: '⚡ Smart Reinforce' },
  'town.rec.smartTipQueue':     { zh: '智能补兵（保留【{head}】所需资源，专长加权）· 预计 +{pwr} 战力 · 耗 {cost}', en: 'Smart Reinforce (reserves [{head}], favors specialty) · Est. +{pwr} PWR · Cost {cost}' },
  'town.rec.smartTipHalf':      { zh: '智能补兵（最多动用 50% 库存，专长加权）· 预计 +{pwr} 战力 · 耗 {cost}', en: 'Smart Reinforce (spends up to 50% stock, favors specialty) · Est. +{pwr} PWR · Cost {cost}' },
  'town.rec.smartDisQueue':     { zh: '剩余资源已全部预留给队列【{head}】', en: 'Remaining resources reserved for queue [{head}]' },
  'town.rec.smartDisFull':      { zh: '军团 7/7 已满编，请先存入驻防或进阶现有兵种', en: 'Army full (7/7) — garrison a stack or upgrade existing troops' },
  'town.rec.smartDisRes':       { zh: '当前可用预算不足以招募 1 名兵种', en: 'Available budget insufficient for 1 unit' },
  'town.rec.smartPreviewQueue': { zh: '⚡ 补兵 +{pwr}战力 · 耗{cost}（已留【{head}】）', en: '⚡ Reinforce +{pwr} PWR · {cost} (Reserved [{head}])' },
  'town.rec.smartPreviewHalf':  { zh: '⚡ 补兵 +{pwr}战力 · 耗{cost}（留 50% 库存）', en: '⚡ Reinforce +{pwr} PWR · {cost} (50% kept)' },
  'town.rec.smartDone':         { zh: '⚡ 智能补兵完成：{items}（+{pwr} 战力）', en: '⚡ Smart Reinforce: {items} (+{pwr} PWR)' },
  'town.rec.reserveWarn':       { zh: '（将动用队列预留）', en: '(Uses queue reserve)' },
  'town.queue.title':           { zh: '建造队列', en: 'Build Queue' },
  'town.queue.autoHint':        { zh: '破晓达标自动建成队首', en: 'Auto-builds #1 at dawn when ready' },
  'town.queue.add':             { zh: '+ 排入队列', en: '+ Queue' },
  'town.queue.queuedAt':        { zh: '已排 #{n} ×', en: 'Queued #{n} ×' },
  'town.queue.addTip':          { zh: '将【{name}】排入建造队列，破晓资源达标自动建成', en: 'Queue [{name}] — auto-builds at dawn once affordable' },
  'town.queue.addChainTip':     { zh: '将自动按序排入前置：{chain}', en: 'Queues prerequisites in order: {chain}' },
  'town.queue.rmTip':           { zh: '将【{name}】移出建造队列（连同依赖项）', en: 'Remove [{name}] from Build Queue (with dependents)' },
  'town.queue.fullTip':         { zh: '建造队列容量不足（需 {need} 格，剩 {free} 格）', en: 'Queue full (needs {need} slot(s), {free} free)' },
  'town.queue.fullToast':       { zh: '队列已满（需 {need} 格，剩 {free} 格），请先移出已有项目', en: 'Build Queue full (needs {need} slot(s), {free} free) — remove an item first' },
  'town.queue.cantAddToast':    { zh: '当前项目无法排入建造队列', en: 'Cannot add this item to the Build Queue' },
  'town.queue.addedToast':      { zh: '已排入建造队列：{chain}', en: 'Queued for construction: {chain}' },
  'town.queue.removedToast':    { zh: '已从队列移出：{items}', en: 'Removed from queue: {items}' },
  'town.queue.removedCascadeToast': { zh: '已移出队列（含依赖项）：{items}', en: 'Removed from queue (with dependents): {items}' },
  'town.queue.readyNow':        { zh: '资源已备 · 可立即建造', en: 'Ready · Build now' },
  'town.queue.eta':             { zh: '缺 {short} · 约 {d} 天可建', en: 'Need {short} · ~{d}d ETA' },
  'town.queue.noIncome':        { zh: '缺 {short}（暂无日产）', en: 'Need {short} (no daily income)' },
  'town.queue.blockedMat':      { zh: '⚠ 缺{short}（无日产，需市场配平或占矿）', en: '⚠ Need {short} (no daily income — balance in Market or flag mines)' },
  'town.queue.barracks':        { zh: '升级兵营', en: 'Upgrade Barracks' },

  // Wave 2: ⑤ 趁夜突袭成长预警 & ④ 第一笔王国投资
  'growth.tomorrow':      { zh: '🌙 趁夜突袭：明日成长 +{n} 兵（战力 {now}→{next}，+{pct}%）', en: '🌙 Night Raid: Tomorrow +{n} troops (Power {now}→{next}, +{pct}%)' },
  'growth.upcoming':      { zh: '⏳ {days} 天后成长：+{n} 兵（战力 {now}→{next}）', en: '⏳ Grows in {days}d: +{n} troops (Power {now}→{next})' },
  'growth.tierUp':        { zh: ' · 威胁升级', en: ' · Tier Up' },
  'growth.atCap':         { zh: '✔ 守军已达成长上限', en: '✔ Garrison at growth cap' },
  'invest.title':         { zh: '第一笔王国投资', en: 'First Kingdom Investment' },
  'invest.sub':           { zh: '开局二选一：长线经济 vs 即时战力', en: 'Opening Choice: Economy vs Instant Power' },
  'invest.cityHall':      { zh: '议会大厅', en: 'City Hall' },
  'invest.cityHallMeta':  { zh: '+500 金/天 · 4 天回本', en: '+500g/d · 4d payback' },
  'invest.barracks':      { zh: '升级兵营', en: 'Upgrade Barracks' },
  'invest.barracksMeta':  { zh: '解锁精锐 · 即时战力', en: 'Unlock Elites · Instant Power' },
  'invest.buildNow':      { zh: '立即建造', en: 'Build Now' },
  'invest.upgradeNow':    { zh: '立即升级', en: 'Upgrade Now' },

  // Phase 5: 顺路拾取 / 周常地标状态 / 第3天+探索建议
  'map.enRoute':          { zh: '顺路 {items}', en: 'En route: {items}' },
  'map.enRouteGold':      { zh: '+{n}金', en: '+{n}g' },
  'map.enRouteWood':      { zh: '+{n}木', en: '+{n} Wood' },
  'map.enRouteOre':       { zh: '+{n}矿', en: '+{n} Ore' },
  'map.enRouteChest':     { zh: '宝箱×{n}', en: 'Chest ×{n}' },
  'map.weeklyUsed':       { zh: '本周已用', en: 'Used this week' },
  'map.windmillReady':    { zh: '✦ 本周可领：+250金 · +1木 · +1矿', en: '✦ Available: +250g · +1 Wood · +1 Ore' },
  'map.stablesReady':     { zh: '✦ 本周可用：今日移动力 +4', en: '✦ Available this week: +4 Move today' },
  'map.stablesMultiDay':  { zh: '本周可用（抵达当日 +4 移动力）', en: 'Available this week (+4 Move on arrival day)' },
  'map.stablesNetGain':   { zh: '耗{cost} · 今日净赚{net}移动力', en: 'Cost {cost} · Net +{net} Move today' },
  'map.stablesNetEven':   { zh: '耗{cost} · 今日移动持平', en: 'Cost {cost} · Break-even Move today' },
  'map.stablesNetLoss':   { zh: '耗{cost} · 今日净亏{loss}移动力', en: 'Cost {cost} · Net -{loss} Move today' },
  'pa.exploreEnRouteSub': { zh: '耗{cost} · 顺收{n}处', en: 'Cost {cost} · +{n} en route' },
  'pa.exploreGoldSub':    { zh: '耗{cost} · +{n}金', en: 'Cost {cost} · +{n}g' },
  'pa.exploreWoodSub':    { zh: '耗{cost} · +{n}木', en: 'Cost {cost} · +{n} Wood' },
  'pa.exploreOreSub':     { zh: '耗{cost} · +{n}矿', en: 'Cost {cost} · +{n} Ore' },
  'pa.exploreChestSub':   { zh: '耗{cost} · 金/经验', en: 'Cost {cost} · Gold/XP' },
  'pa.exploreMineSub':    { zh: '耗{cost} · {inc}', en: 'Cost {cost} · {inc}' },
  'pa.exploreWindmillSub':{ zh: '耗{cost} · +250金+1木+1矿', en: 'Cost {cost} · +250g +1W +1O' },
  'pa.exploreTowerSub':   { zh: '耗{cost} · 驱散迷雾', en: 'Cost {cost} · Clear Fog' },

  // Phase 8: 启动阶段进度与离线缓存自检
  'boot.models':                  { zh: '准备模型 {done}/{total}', en: 'Preparing models {done}/{total}' },
  'boot.world':                   { zh: '准备模型 {ok}/{total} → 构建地图', en: 'Models {ok}/{total} → Building map' },
  'boot.ready':                   { zh: '准备模型 {ok}/{total} → 构建地图 → 就绪', en: 'Models {ok}/{total} → Map Built → Ready' },
  'boot.readyDegraded':           { zh: '就绪 · 部分模型使用简化外观', en: 'Ready · Some models use simplified visuals' },
  'boot.degradedToast':           { zh: '部分模型使用简化外观', en: 'Some models use simplified visuals' },
  'set.grp.offline':              { zh: '离线游玩与缓存自检', en: 'Offline Play & Cache Check' },
  'set.offline.status':           { zh: '离线核心状态', en: 'Offline Core Status' },
  'set.offline.prepare':          { zh: '准备离线游戏', en: 'Prepare Offline' },
  'set.offline.retry':            { zh: '重试准备', en: 'Retry Prepare' },
  'set.offline.recheck':          { zh: '自检', en: 'Check' },
  'set.offline.optNote':          { zh: '音乐、音效与在线字体为可选，不计入核心就绪', en: 'Music, SFX & web fonts are optional and excluded from core readiness' },
  'set.offline.st.uncontrolled':  { zh: '未接管', en: 'Not Controlled' },
  'set.offline.st.preparing':     { zh: '准备中', en: 'Preparing' },
  'set.offline.st.ready':         { zh: '已就绪', en: 'Ready' },
  'set.offline.st.missing':       { zh: '缺少资源', en: 'Missing Assets' },
  'set.offline.desc.uncontrolled':{ zh: 'Service Worker 未接管（需 HTTPS 或 localhost?sw=1 后刷新）', en: 'Service Worker not active (requires HTTPS or localhost?sw=1, then reload)' },
  'set.offline.desc.waitingSw':   { zh: '正在等待 Service Worker 接管…', en: 'Waiting for Service Worker control…' },
  'set.offline.desc.checking':    { zh: '正在核验当前版本离线缓存…', en: 'Verifying current version cache…' },
  'set.offline.desc.fetching':    { zh: '正在补齐缺失资源 {done}/{total}…', en: 'Caching missing assets {done}/{total}…' },
  'set.offline.desc.verifying':   { zh: '正在复查离线缓存完整性…', en: 'Re-verifying offline cache…' },
  'set.offline.desc.ready':       { zh: '核心已就绪：外壳 {shellOk}/{shellTotal} · 引擎 {cdnOk}/{cdnTotal} · 模型 {glbOk}/{glbTotal}', en: 'Core ready: Shell {shellOk}/{shellTotal} · Engine {cdnOk}/{cdnTotal} · Models {glbOk}/{glbTotal}' },
  'set.offline.desc.missing':     { zh: '缺少 {missing} 项（外壳 {shellOk}/{shellTotal} · 引擎 {cdnOk}/{cdnTotal} · 模型 {glbOk}/{glbTotal}）', en: 'Missing {missing} (Shell {shellOk}/{shellTotal} · Engine {cdnOk}/{cdnTotal} · Models {glbOk}/{glbTotal})' },
  'set.offline.desc.noCache':     { zh: '无法读取当前 SW 缓存版本，请稍后重试', en: 'Could not read active SW cache version — please retry' },
  'set.offline.toastReady':       { zh: '✔ 离线核心资源已全部就绪', en: '✔ All offline core assets are ready' },
  'set.offline.toastMissing':     { zh: '⚠ 仍有 {missing} 项离线资源缺失，可联网后重试', en: '⚠ {missing} offline assets still missing — retry when online' },
  'set.offline.toastUncontrolled':{ zh: '⚠ Service Worker 尚未接管当前页面', en: '⚠ Service Worker is not controlling this page yet' },

  // Phase 10 Astra High ④: 可预判的威胁（敌军意图与边防警报）
  'enemy.intent.engage':          { zh: '⚔ 下回合可接战', en: '⚔ Can Engage Next Turn' },
  'enemy.intent.hold':            { zh: '🛡 暂缓进攻', en: '🛡 Holding Attack' },
  'enemy.alert.engage':           { zh: '⚠ 边防警报：敌将【{name}】下回合可接战！', en: '⚠ Border Alert: [{name}] can engage next turn!' },
  'enemy.alert.approach':         { zh: '⚠ 边防警报：敌将【{name}】已逼近我方防线！', en: '⚠ Border Alert: Enemy commander [{name}] approaching!' },

  // Phase 19: 敌方英雄与 AI 压力可读性
  'enemy.intent.chase':           { zh: '⚔ 追击中 · 约 {n} 回合接战', en: '⚔ Chasing · ETA {n} turns' },
  'enemy.intent.defend':          { zh: '🛡 回防要塞 · 约 {n} 回合', en: '🛡 Returning to Fort · ETA {n}t' },
  'enemy.intent.raid1':           { zh: '⛏ 下回合劫掠【{mine}】', en: '⛏ Raiding [{mine}] next turn' },
  'enemy.intent.raidN':           { zh: '⛏ 劫掠【{mine}】· 约 {n} 回合', en: '⛏ Raiding [{mine}] · ETA {n}t' },
  'enemy.intent.standby':         { zh: '⏳ 新援待命（下回合解除）', en: '⏳ New Garrison Standby (1t)' },
  'enemy.intent.patrol':          { zh: '🧭 巡逻游荡', en: '🧭 Patrolling' },
  'enemy.short.engage':           { zh: '下回合接战', en: 'Engage Next' },
  'enemy.short.chase':            { zh: '追击 {n} 回合', en: 'Chase {n}t' },
  'enemy.short.defend':           { zh: '回防 {n} 回合', en: 'Defend {n}t' },
  'enemy.short.raid1':            { zh: '下回合劫{mine}', en: 'Raid {mine} 1t' },
  'enemy.short.raidN':            { zh: '劫{mine} {n}回合', en: 'Raid {mine} {n}t' },
  'enemy.short.standby':          { zh: '新援待命', en: 'Standby' },
  'enemy.short.hold':             { zh: '暂缓进攻', en: 'Holding' },
  'enemy.short.patrol':           { zh: '巡逻', en: 'Patrol' },
  'enemy.cmd.line':               { zh: '统帅 攻{atk} 防{def} · 魔{mp}（会施法）', en: 'Lord ATK {atk} DEF {def} · MP {mp} (Casts)' },
  'enemy.exposure.title':         { zh: '⚠ 停驻暴露预警', en: '⚠ Exposure Warning' },
  'enemy.exposure.catch':         { zh: '⚠ 今日停驻此格：下回合将被【{name}】追上接战', en: '⚠ Ending turn here: [{name}] can engage next turn' },
  'enemy.exposure.wake':          { zh: '⚠ 今日停驻此格：将惊动【{name}】回防接战', en: '⚠ Ending turn here: wakes [{name}] to engage' },
  'enemy.castle.tomorrow':        { zh: '⏳ 明日破晓派援（第 {day} 天 · 预计战力 {pow}）', en: '⏳ Reinforces tomorrow (Day {day} · Est. Power {pow})' },
  'enemy.castle.inDays':          { zh: '⏳ {days} 天后派援（第 {day} 天 · 预计战力 {pow}）', en: '⏳ Reinforces in {days}d (Day {day} · Est. Power {pow})' },
  'enemy.castle.unlockGhost':     { zh: ' · 解锁幽灵', en: ' · Unlocks Ghosts' },
  'enemy.castle.unlockDragon':    { zh: ' · 解锁黑龙', en: ' · Unlocks Black Dragon' },
  'enemy.castle.atCap':           { zh: '🛡 在场敌将已满 ({vis}/{max}) · 暂缓派援', en: '🛡 Enemy lords at cap ({vis}/{max}) · Hold spawn' },
  'enemy.alert.raid':             { zh: '⚠ 边防警报：敌将【{name}】正突袭我方【{mine}】！', en: '⚠ Border Alert: [{name}] raiding your [{mine}]!' },
  'qt.enemy.engage':              { zh: '敌将：{name} · 下回合接战', en: 'Enemy: {name} · Engage next' },
  'qt.enemy.raid1':               { zh: '护矿：{name} · 下回合劫{mine}', en: 'Guard: {name} · Raids {mine} 1t' },
  'qt.enemy.raidN':               { zh: '护矿：{name} · {n}回合劫{mine}', en: 'Guard: {name} · {mine} in {n}t' },
  'qt.enemy.defend':              { zh: '敌将：{name} · {n}回合回防', en: 'Enemy: {name} · Defends in {n}t' },
  'qt.enemy.chase':               { zh: '敌将：{name} · {n}回合追击', en: 'Enemy: {name} · Chases in {n}t' },
  'qt.enemy.standby':             { zh: '敌将：{name} · 新援待命', en: 'Enemy: {name} · Standby' },
  'qt.enemy.hold':                { zh: '敌将：{name} · 暂缓进攻', en: 'Enemy: {name} · Holding' },
  'qt.enemy.patrol':              { zh: '敌将：{name} · 巡逻中', en: 'Enemy: {name} · Patrolling' },
  'pa.intercept':                 { zh: '拦截 {name}', en: 'Intercept {name}' },
  'pa.interceptRaidSub':          { zh: '移动 {cost} · 护住{mine}', en: 'Move {cost} · Guard {mine}' },
  'pa.interceptRaidNow':          { zh: '立即接战 · 护住{mine}', en: 'Engage · Guard {mine}' },
  'pa.interceptStandbySub':       { zh: '移动 {cost} · 趁待命先手', en: 'Move {cost} · First Strike' },
  'pa.interceptStandbyNow':       { zh: '立即接战 · 趁待命先手', en: 'Engage · First Strike' },
  'pa.interceptSub':              { zh: '移动 {cost} · 先手歼敌', en: 'Move {cost} · Strike First' },
  'pa.interceptNow':              { zh: '立即接战 · 先手歼敌', en: 'Engage · Strike First' },

  // Phase 20: 兵临城下 · 攻城前最后一眼
  'siege.title':                  { zh: '攻城军议', en: 'Siege Briefing' },
  'siege.verdict.easy':           { zh: '兵力压倒', en: 'Overwhelming Force' },
  'siege.verdict.even':           { zh: '兵力占优', en: 'Troop Advantage' },
  'siege.verdict.hard':           { zh: '有战损风险', en: 'Risk of Losses' },
  'siege.verdict.deadly':         { zh: '建议先整军', en: 'Reinforce First' },
  'siege.gapShort':               { zh: '距参考线 {n}', en: '{n} Power Short' },
  'siege.targetMet':              { zh: '兵力已达参考线', en: 'Power Target Met' },
  'siege.powerNote':              { zh: '仅比较兵力 · 守将攻3 防3 · 有箭塔', en: 'Troop Power Only · Defender 3 ATK / 3 DEF · Tower' },
  'siege.readyNoWait':            { zh: '兵力已达参考线 · 无需为补兵等待', en: 'Power target met · No need to wait for troops' },
  'siege.sameAsToday':            { zh: '等一天不会增加可补兵力', en: 'Waiting adds no extra reinforcements' },
  'siege.today':                  { zh: '今日补兵', en: 'Reinforce Today' },
  'siege.tomorrow':               { zh: '明早补兵', en: 'Reinforce Tomorrow' },
  'siege.powerDelta':             { zh: '+{n} 战力', en: '+{n} Power' },
  'siege.stillShort':             { zh: '仍差 {n}', en: '{n} Short' },
  'siege.reachesTarget':          { zh: '可达参考线', en: 'Reaches Target' },
  'siege.tomorrowReaches':        { zh: '再等一天可达线', en: 'Target Within Reach Tomorrow' },
  'siege.reason.reserved':        { zh: '资源已预留', en: 'Resources Reserved' },
  'siege.reason.budget':          { zh: '可用预算不足', en: 'Insufficient Budget' },
  'siege.reason.full':            { zh: '无可用编队位', en: 'No Available Army Slot' },
  'siege.newWeek':                { zh: '明早新周 · 收入与援军待定', en: 'New Week · Income & Reinforcements May Change' },
  'siege.holdOff':                { zh: '暂缓', en: 'Hold Off' },
  'siege.recruit':                { zh: '去补兵', en: 'Recruit' },
  'siege.attack':                 { zh: '攻城', en: 'Attack' },
  'siege.spell.manaTomorrow':     { zh: '明早魔力 {now} → {next}', en: 'Mana Tomorrow {now} → {next}' },
  'siege.spell.needsMp':          { zh: '{spell}还差 {n} 魔力', en: '{spell} Needs {n} More MP' },
  'siege.spell.availableTomorrow':{ zh: '明早可施放{spell}', en: '{spell} Available Tomorrow' },
  'siege.spell.unlocksTomorrow':  { zh: '明早解锁{spell}', en: '{spell} Unlocks Tomorrow' },
  'siege.spell.ready':            { zh: '魔力已充足', en: 'Mana Ready' },
  'siege.detailsTitle':           { zh: '守军编成与战场规则', en: 'Garrison & Siege Rules' },
  'siege.defenderLine':           { zh: '守将 攻3 防3 · 魔14（会施法）', en: 'Defender ATK 3 DEF 3 · MP 14 (Casts)' },
  'siege.rules.round2':           { zh: '第 2 回合起，箭塔与投石车开始运作', en: 'Tower and Catapult Fire from Round 2' },
  'siege.rules.moatFly':          { zh: '飞行部队可避开护城河伤害', en: 'Flying Troops Avoid Moat Damage' },
  'siege.rules.moatGround':       { zh: '地面部队涉入护城河会受伤', en: 'Ground Troops Take Moat Damage' },
  'siege.rules.targetNote':       { zh: '参考线按现有攻城兵力条件计算，未计入英雄、法术、城防与实际战损', en: 'Target compares troop power only; hero stats, spells, walls, and actual losses are excluded' },
  'siege.reward':                 { zh: '攻占 +{gold} 金 · 每日 +500 金', en: 'Capture +{gold} Gold · +500/day' },
  'siege.hover.short':            { zh: '⚔ 距攻城参考线 {n} · 箭塔与护城河', en: '⚔ {n} power short of target · Tower & Moat' },
  'siege.hover.ready':            { zh: '⚔ 兵力已占优 · 留意守城箭塔', en: '⚔ Troop advantage · Watch the defense tower' },
  'siege.castle.tomorrowShort':   { zh: '明日可能派援', en: 'Reinforcements May Arrive Tomorrow' },

  // Phase 13: 存档可靠与重玩
  'save.restoredBackup':          { zh: '🛡 主存档异常，已自动恢复至上一安全存档（第 {day} 天）', en: '🛡 Save corrupted — auto-restored last safe backup (Day {day})' },
  'save.corruptedReset':          { zh: '⚠ 自动存档已损坏，已安全重置（手动槽位不受影响）', en: '⚠ Auto-save corrupted — safely reset (manual slots intact)' },
  'save.importedLoaded':          { zh: '📥 存档已导入并载入（第 {day} 天）', en: '📥 Save imported & loaded (Day {day})' },
  'save.townMapOnly':             { zh: '仅可在大地图或主城模式下保存', en: 'Saving is only available on the World Map or in Castle' },
  'start.saveBriefActive':        { zh: '🏰 {scen} · {diff} · {hero} · 💰{gold}金', en: '🏰 {scen} · {diff} · {hero} · 💰{gold}g' },
  'start.saveBriefWon':           { zh: '👑 本局已凯旋（{scen} · {day}天）· 点「自定义」或「其他玩法」开启新征程', en: '👑 Run Cleared ({scen} · {day}d) · Open Custom or More Modes for a new run' },
  'start.savesBtn':               { zh: '💾 存档档案 ({n}/3)', en: '💾 Save Archives ({n}/3)' },
  'start.crownSummary':           { zh: '👑 大陆 {s}/4 · 统帅 {c}/4', en: '👑 Realms {s}/4 · Heroes {c}/4' },
  'start.overwriteTitle':         { zh: '开启新征程前备份当前进度？', en: 'Backup current progress before starting?' },
  'start.overwriteDesc':          { zh: '当前存档为《{scen}》第 {day} 天（{diff} · 胜 {wins} 场）。开启新局将覆盖自动存档，建议先转存至手动槽位 {slot}。', en: 'Current run: [{scen}] Day {day} ({diff} · {wins} wins). Starting a new run overwrites the auto-save — back it up to Slot {slot} first?' },
  'start.overwriteIronDesc':      { zh: '当前处于☠铁人模式（《{scen}》第 {day} 天），不支持转存手动槽位。开启新局将直接放弃并覆盖当前自动存档。', en: '☠ Ironman run active ([{scen}] Day {day}). Manual backup is locked — starting a new run will permanently replace this save.' },
  'start.overwriteBackupBtn':     { zh: '💾 备份至槽位 {slot} 并开局', en: '💾 Backup to Slot {slot} & Start' },
  'start.overwriteDirectBtn':     { zh: '⚔ 直接开启新局', en: '⚔ Start New Run' },
  'start.overwriteCancelBtn':     { zh: '保留当前存档', en: 'Keep Current Save' },
  'start.archiveTitle':           { zh: '存档档案与导入导出', en: 'Save Archives & Transfer' },
  'start.archiveSub':             { zh: '点击任意手动槽位直接载入，或导入 JSON 文件立即进入大地图。', en: 'Load any manual slot directly, or import a JSON save to jump right into the map.' },
  'start.archiveEmpty':           { zh: '空存档槽位', en: 'Empty Archive' },
  'cg.nextRecScen':               { zh: '🎯 下一战推荐：征服《{scen}》（大陆皇冠 {done}/4）', en: '🎯 Next Goal: Conquer [{scen}] (Realms {done}/4)' },
  'cg.nextRecHard':               { zh: '🎯 下一战推荐：进阶【困难】难度（大陆皇冠 4/4）', en: '🎯 Next Goal: Conquer [Hard] Difficulty (Realms 4/4)' },
  'cg.nextRecDragon':             { zh: '🎯 下一战推荐：挑战【巨龙狂潮】词条（大陆皇冠 4/4）', en: '🎯 Next Goal: Beat [Dragon Fury] Mutator (Realms 4/4)' },
  'cg.restartScen':               { zh: '⚔ 挑战《{scen}》（{hero}）', en: '⚔ Play {scen} ({hero})' },
  'cg.restartHard':               { zh: '🔥 进阶【困难】新征程', en: '🔥 New Hard Campaign' },
  'cg.restartDragon':             { zh: '⚡ 挑战【巨龙狂潮】', en: '⚡ Dragon Fury Run' },
  'cg.badgeFirst':                { zh: '👑 首次征服《{scen}》（{done}/4）', en: '👑 First Conquest of [{scen}] ({done}/4)' },
  'cg.badgeSpeedrun':             { zh: '⚡ 新速通纪录！提前 {delta} 天（原 {prev} 天）', en: '⚡ New Speedrun Record! -{delta}d faster (was {prev}d)' },
};

const UNIT_EN = {
  pikeman: 'Pikeman', pikeman2: 'Halberdier',
  archer: 'Archer', archer2: 'Marksman',
  griffin: 'Griffin', griffin2: 'Royal Griffin',
  swordsman: 'Swordsman', swordsman2: 'Crusader',
  champion: 'Champion', champion2: 'Paladin',
  angel: 'Archangel',
  wolf: 'Dire Wolf', skeleton: 'Skeleton', orc: 'Orc', ghost: 'Wraith', dragon: 'Black Dragon', black_dragon: 'Black Dragon',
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
  slow:      "Halves an enemy stack's Speed for 3 rounds.",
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

const LANDMARK_DESC_ZH = {
  windmill: '每周一次，固定补给 +250 金币、+1 木材、+1 矿石',
  stables:  '每周一次，今日移动力 +4',
};

const LANDMARK_EN = {
  windmill:           { name: 'Windmill', desc: 'Once per week: collect +250 Gold, +1 Wood, and +1 Ore.' },
  well:               { name: 'Magic Well', desc: "Fully restores your hero's Mana (once daily)." },
  stables:            { name: 'Waystation Stables', desc: 'Once per week: +4 Movement Points today.' },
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
  seer_hut:           { name: "Seer's Quest Shrine", desc: 'Accept a dynamic Kingdom bounty and return for elite troops, relics, or resources!' },
  library:            { name: 'Library of Enlightenment', desc: 'Heroes at Lv.4+ gain permanent +2 ATK, +2 DEF, +4 Max MP & +2 Move (once per hero).' },
  rally_flag:         { name: 'Rally Flag', desc: 'Grants +3 Move today plus +12% Morale and +12% Luck in your next battle!' },
  lighthouse:         { name: 'Starlight Lighthouse', desc: 'Clears 10 tiles of coastal fog and grants all heroes +1 permanent Max Move!' },
  mana_vortex:        { name: 'Astral Mana Vortex', desc: "Weekly supercharge: doubles your hero's current Mana up to 2× Max MP!" },
  grail_site:         { name: 'Grail Excavation Site', desc: 'Dig here to unearth the Legendary Grail!' },
};

const ARTIFACT_EN = {
  sword:          { name: 'Sword of Might', desc: 'Hero Attack +1' },
  shield:         { name: 'Shield of Defense', desc: 'Hero Defense +1' },
  boots:          { name: 'Boots of Speed', desc: 'Daily Movement +3' },
  book:           { name: 'Tome of Magic', desc: 'Max Mana +4' },
  dragon_blade:   { name: 'Dragonslayer Blade', desc: 'Hero Attack +3, +25% DMG vs Dragons' },
  titan_cuirass:  { name: "Titan's Cuirass", desc: 'Hero Defense +3' },
  crown_kings:    { name: 'Crown of Kings', desc: 'ATK & DEF +2, +200 Gold/day' },
  ring_haste:     { name: 'Ring of Haste', desc: 'All allied battle units +1 Speed' },
  amulet_mana:    { name: 'Astral Mana Amulet', desc: 'Max Mana +6, Spell Damage +15%' },
  clover_luck:    { name: 'Four-Leaf Clover', desc: 'Army Lucky Strike chance +8%' },
  lion_banner:    { name: "Lion's Courage Banner", desc: 'Army High Morale chance +8%' },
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
const TRAIT_DESC_EN = {
  brace:        'Immune to Cavalry Joust; +20% DEF vs high-speed attackers.',
  ranged:       'Fires ranged volleys without triggering melee retaliation (halved in melee).',
  doubleshot:   'Fires two consecutive ranged volleys each attack!',
  fly:          'Flies effortlessly over battlefield obstacles and siege walls.',
  retal2:       'Retaliates up to 2 times per round against melee attacks.',
  retal_inf:    'Retaliates unlimited times per round against all melee attacks!',
  shieldwall:   'Reduces incoming ranged arrow damage by 20%–25%.',
  doublestrike: 'Strikes twice in melee (enemy only retaliates after the first hit).',
  joust:        'Gains +6%–8% bonus damage per hex moved before striking!',
  divine_smite: 'Deals +25% bonus holy damage against Undead and Black Dragons!',
  angel_revive: 'Automatically heals & revives the most wounded ally on first action each battle.',
  undead:       'Immune to Morale swings and mind-affecting spells like Blind.',
  rage:         'Deals +25% bonus damage when stack strength falls below 50%.',
  drain:        'Converts 25% of damage dealt into self-healing and resurrection.',
  breath:       'Scorching flame breath pierces 1 hex behind the primary target!',
  magic_immune: 'Completely blocks all hostile damage and control spells.',
};
const BATTLE_STATUS_EN = {
  defending: { name: 'Defending',   desc: "+25%–35% DEF until this stack's next action." },
  bless:     { name: 'Bless',       desc: 'Deals +20% maximum damage on every attack.' },
  prayer:    { name: 'Prayer',      desc: '+2 SPD, +2 ATK, and +2 DEF from celestial blessing.' },
  shield:    { name: 'Stone Shield', desc: 'Reduces incoming melee damage taken by 30%.' },
  bloodlust: { name: 'Bloodlust',   desc: '+4 ATK and +15% bonus melee attack damage.' },
  haste:     { name: 'Haste',       desc: 'Increased battlefield movement speed and initiative.' },
  slow:      { name: 'Slow',        desc: 'Movement speed halved (-50% SPD).' },
  blind:     { name: 'Blind',       desc: 'Incapacitated until duration ends or struck by an attack.' },
  enraged:   { name: 'Dragon Rage', desc: 'Frenzied boss aura boosting speed and attack power!' },
};
const BATTLE_STATUS_ZH = {
  defending: { name: '防御姿态', desc: '防御力临时提升 +25%~35%，持续至下次行动。' },
  bless:     { name: '圣光祝福', desc: '每次攻击打出 +20% 最大伤害。' },
  prayer:    { name: '天界祈祷', desc: '全军速度/攻击/防御 +2，士气高昂。' },
  shield:    { name: '石肤护盾', desc: '所受近战物理伤害降低 30%。' },
  bloodlust: { name: '嗜血狂暴', desc: '攻击 +4 且近战伤害额外提升 +15%。' },
  haste:     { name: '疾风加速', desc: '战场机动速度大幅提升，先手抢攻。' },
  slow:      { name: '迟缓减速', desc: '战场移动速度减半（-50% 速度）。' },
  blind:     { name: '致盲失明', desc: '无法行动，受到攻击后立即苏醒解除。' },
  enraged:   { name: '龙血狂怒', desc: '黑龙首领二阶段狂怒光环，攻速与伤害激增！' },
};
const HERO_CLASS_CODEX_EN = {
  paladin:  { title: 'Realm Guardian',     specialty: 'Pikeman & Swordsman ATK/DEF +1; starts with Leadership Lv.1.', ultName: 'Holy Rally',   ultDesc: 'Restores 20% HP to all allies and grants 2 rds of Bless (1/battle).' },
  archmage: { title: 'Astral Archmaster',  specialty: 'Max Mana +6, Spell DMG +20%; starts with Sorcery Lv.1.',       ultName: 'Arcane Surge', ultDesc: 'Instantly restores +10 MP and resets round spellcast limit (1/battle).' },
  ranger:   { title: 'Sylvan Marksman',    specialty: 'Daily Move +2, Archer Ranged DMG +20%; starts with Logistics Lv.1.', ultName: 'Arrow Rain', ultDesc: 'Piercing arrow volley hitting all foes, bypassing Magic Immunity (1/battle).' },
  warlord:  { title: 'Iron Vanguard',      specialty: 'ATK +2, Griffin & Cavalry DMG +15%; starts with Offense Lv.1.', ultName: 'Iron Charge',  ultDesc: 'Grants all allies +2 SPD and 2 rds of Bloodlust (1/battle).' },
};
const TAVERN_HERO_EN = {
  elena:   { role: 'Light Priestess',  specialty: '[High Cleric] Heal & Resurrection power +25%; starts with Sorcery Lv.1.' },
  garrick: { role: 'Ironshield Knight', specialty: '[Iron Bastion] Personal DEF +2; starts with Armorer Lv.1.' },
  sylva:   { role: 'Gale Scout',       specialty: '[Wind Strider] Daily Move +3; starts with Logistics Lv.1.' },
  darius:  { role: 'Griffin Captain',  specialty: '[Sky Marshal] Allied Griffin damage +20%; starts with Leadership Lv.1.' },
  vera:    { role: 'Frost Witch',      specialty: '[Frost Scholar] Max MP +5 and starts knowing Tier-2 Frost Ring!' },
  kael:    { role: 'Templar Lord',     specialty: '[Royal Treasurer] +300 daily Kingdom Gold; starts with Estates Lv.1.' },
  lyra:    { role: 'Astral Ranger',    specialty: '[Starlight Volley] Allied ranged damage +15%; starts with Luck & Logistics Lv.1.' },
  drako:   { role: 'Dragonslayer',     specialty: '[Wyrm Bane] ATK +2 & +25% army damage vs Black Dragons; starts with Offense Lv.1.' },
};
const CAMPAIGN_CHAPTER_EN = {
  1: {
    title: 'Chapter I · Emerald Dawn',
    subtitle: 'Reclaiming the Homeland',
    lore: "The Ancient Black Dragon shattered a century-old peace while Shadow Lords raised fortresses to the north. As the realm's last royal commander, rebuild the Emerald Isle mines and citadel, rally the royal guard, and crush the dragon vanguard!",
    goal: 'Conquer the [Black Dragon Lair] in the northeast of Emerald Isle',
    rewardTip: 'Unlocks Chapter II and carries over Hero Level, Stats, Skills & Legendary Relics!',
  },
  2: {
    title: 'Chapter II · Twin-Crown Shadows',
    subtitle: 'Two-Front War Under Siege',
    lore: 'Word of your triumph roused two Shadow Princes atop the highlands, commanding twin enemy citadels to the north and east. With your veteran commander and inherited relics, recruit lieutenants and wield portals & siegecraft to reclaim the plateau!',
    goal: 'Withstand twin citadels and slay the Highland Black Dragon',
    rewardTip: 'Unlocks the Finale — your veteran hero marches into the Ashen Crusade with all sets!',
  },
  3: {
    title: 'Finale · Ashen End',
    subtitle: 'Epic Reckoning at the Molten Throne',
    lore: 'Tempered by two wars, your legendary commander steps onto the volcanic Ashen Reach. Fierce beasts guard ancient vaults and relics across scorched cliffs. Destroy the final Dragon Lair and etch the Age of Thrones into eternity!',
    goal: "End the Black Dragon's millennial dominion in the Hardcore Ashen Crusade",
    rewardTip: 'Crowns you [Eternal Sovereign of the Age of Thrones] in the Hall of Fame!',
  },
};
const CAMPAIGN_BONUS_EN = {
  gold_chest:    { title: 'Royal War Chest',      desc: 'Start with +1,500 bonus Gold to accelerate early construction.' },
  royal_archers: { title: 'Marksman Regiment',    desc: 'Start with +6 Marksmen for overwhelming ranged superiority.' },
  ring_haste:    { title: 'Ring of Swiftness',    desc: 'Start equipped with [Ring of Swiftness] (+1 Speed to all units).' },
  timber_ore:    { title: 'Royal Engineers',      desc: 'Start with +12 Wood & +12 Ore to rush Citadel and Tavern.' },
  griffin_wing:  { title: 'Royal Griffin Wing',   desc: 'Start with +4 Royal Griffins to vault walls and strike deep.' },
  amulet_mana:   { title: 'Astral Amulet',        desc: 'Start equipped with [Astral Amulet] (+6 Max MP & +15% Spell Power).' },
  siege_train:   { title: 'Imperial Siege Train', desc: 'Start equipped with [Heavy Ballista] & [First Aid Tent].' },
  paladin_guard: { title: 'Paladin Vanguard',     desc: 'Start with +3 Paladins for devastating jousting charges.' },
  dragon_blade:  { title: 'Dragonslayer Blade',   desc: 'Start equipped with [Dragonslayer Blade] (+3 ATK & +25% vs Dragons).' },
};

const SKILL_EN = {
  offense:    { name: 'Offense',    desc: 'Allied melee damage +10% per level', perkTitle: 'Warlord Strike',    perkDesc: 'Master (Lv.3): Melee attacks gain +8% armor-piercing damage' },
  armorer:    { name: 'Armorer',    desc: 'Allied damage taken -7% per level',  perkTitle: 'Iron Bulwark',      perkDesc: 'Master (Lv.3): Whole army starts battle with 2 rds of Stone Shield' },
  sorcery:    { name: 'Sorcery',    desc: 'Spell damage +15% per level',        perkTitle: 'Arcane Archmaster', perkDesc: 'Master (Lv.3): All battle spells cost -1 MP (min 1)' },
  logistics:  { name: 'Logistics',  desc: 'Daily movement +2/lv (instant)',     perkTitle: 'Gale Scout',        perkDesc: 'Master (Lv.2): Forest march cost reduced from 2 to 1.3' },
  wisdom:     { name: 'Wisdom',     desc: 'Max Mana +4/lv (instant)',           perkTitle: 'Sage Wellspring',   perkDesc: 'Master (Lv.3): Automatically learns all Tier-2 spells' },
  estates:    { name: 'Estates',    desc: 'Daily Gold income +250 per level',   perkTitle: 'Imperial Treasury', perkDesc: 'Master (Lv.2): Daily +1 Wood and +1 Ore bonus income' },
  luck:       { name: 'Luck',       desc: '+5%/lv chance for 2× Lucky Strike',  perkTitle: 'Fated Grace',       perkDesc: 'Master (Lv.2): Lucky Strikes heal attacker for 10% HP' },
  leadership: { name: 'Leadership', desc: '+5%/lv chance for High Morale',      perkTitle: 'Iron Marshal',      perkDesc: 'Master (Lv.2): All allied battle stacks gain +1 Speed' },
  archery:    { name: 'Archery',    desc: 'Allied ranged damage +10% per level', perkTitle: 'Deadeye Volley',   perkDesc: 'Master (Lv.3): Ranged units ignore half range penalty' },
  diplomacy:  { name: 'Diplomacy',  desc: 'Increases neutral army join chance',  perkTitle: 'Royal Envoy',      perkDesc: 'Master (Lv.3): Higher bloodless surrender odds' },
  tactics:    { name: 'Tactics',    desc: 'Expands pre-battle deployment zone',  perkTitle: 'Grand Tactician',  perkDesc: 'Master (Lv.3): Full frontline repositioning' },
};
const SKILL_ZH = {
  offense: '进攻术', armorer: '防御术', sorcery: '魔力', logistics: '后勤学',
  wisdom: '智慧', estates: '理财术', luck: '幸运', leadership: '领导术',
  archery: '箭术', diplomacy: '外交术', tactics: '战术学',
};
const SKILL_KEY_ALIAS = {
  armor: 'armorer',
  defense: 'armorer',
  armory: 'armorer',
  intelligence: 'wisdom',
  arcane: 'wisdom',
  marksmanship: 'archery',
};
export function normalizeSkillKey(key) {
  const k = String(key || '').trim().toLowerCase();
  return SKILL_KEY_ALIAS[k] || k;
}

const WEEK_EVENT_EN = {
  harvest:   { name: 'Week of Harvest',    desc: 'Bountiful crops! Daily Gold income +25% this week.' },
  griffin:   { name: 'Week of the Griffin', desc: 'Griffins soar! -20% Griffin cost and +3 free Griffins at Castle.' },
  arcane:    { name: 'Week of Arcane Tide', desc: 'Astral surge! All heroes gain +5 temporary Max Mana this week.' },
  valor:     { name: 'Week of Valor',       desc: 'Spirits rise! Allied High Morale chance +8% this week.' },
  fortune:   { name: 'Week of Fortune',     desc: 'Lucky stars! Allied Lucky Strike chance +8% this week.' },
  march:     { name: 'Week of Swift March', desc: 'Clear roads! All heroes gain +3 daily Movement Points this week.' },
  conscript: { name: 'Week of Conscription', desc: 'Loyal levy! +12 Pikemen and +6 Archers reinforce your Castle.' },
  archangel: { name: 'Week of Radiance',    desc: 'Divine grace! +12% Morale, +25% Heal/Revive, and +2 Crusaders.' },
  alchemy:   { name: 'Week of Alchemy',     desc: 'Artisans gather! +2 Wood and +2 Ore daily income this week.' },
};

const WAR_MACHINE_EN = {
  ballista:  { name: 'Heavy Ballista',  desc: 'Automatically fires armor-piercing bolts at high-threat enemies each round.' },
  tent:      { name: 'First Aid Tent',  desc: 'Automatically heals your most wounded allied stack every round.' },
  ammo_cart: { name: 'Ammo Cart',       desc: 'Grants unlimited ammunition to all allied ranged units in battle.' },
};

const FORMATION_EN = {
  balanced: { name: 'Balanced',   desc: 'Classic spread balancing flank defense and central advance.' },
  box:      { name: 'Archer Box', desc: 'Protects ranged units in the rear corner behind heavy infantry.' },
  vanguard: { name: 'Vanguard',   desc: 'Pushes frontline troops forward for rapid Round-1 charges.' },
};

const CAMPAIGN_CH_EN = {
  1: 'Ch. I · Emerald Dawn',
  2: 'Ch. II · Twin Crowns',
  3: 'Finale · Ashen Throne',
};

const ENEMY_NAME_EN = {
  '远古黑龙 · 熔岩霸主': 'Ancient Black Dragon · Molten Sovereign',
  '黑龙霸主': 'Black Dragon Overlord',
  '暗影守城统领': 'Shadow Garrison Commander',
  '暗影领主': 'Shadow Lord',
  '暗影骑士': 'Shadow Knight',
  '暗影亲王': 'Shadow Prince',
  '焦土领主': 'Ashen Warlord',
  '暗影堡垒': 'Shadow Fortress',
  '暗影要塞': 'Shadow Keep',
  '暗黑堡垒': 'Dark Fortress',
  '血棘堡垒': 'Bloodthorn Keep',
  '黑暗骑士': 'Dark Knight',
  '亡灵巫师': 'Necromancer',
  '野蛮人王': 'Barbarian King',
  '敌方城堡': 'Enemy Castle',
  '光复要塞': 'Liberated Bastion',
  '远古宝库守护军团': 'Ancient Vault Guardians',
  '上古龙之圣殿 · 守殿龙群': 'Ancient Dragon Utopia Guardians',
};

const BATTLE_QUOTE_EN = {
  '「渺小的凡人，竟敢踏足焦土王座？在黑龙吐息中化作灰烬吧！」':
    '"Insolent mortals—you dare trespass on the Ashen Throne? Turn to ash beneath my breath!"',
  '「全军登城！箭塔满弦、死守城垣，叫王室余孽有来无回！」':
    '"Man the ramparts! Draw every bow—let no royal invader leave these walls alive!"',
  '「这片大陆容不下两位王者，拔剑领死吧！」':
    '"This realm is too small for two crowns—draw steel and meet your end!"',
  '「你的军队不过是待宰羔羊，准备迎接毁灭！」':
    '"Your legions are lambs for the slaughter—brace for annihilation!"',
  '「在绝对的暗影军威面前，任何阵型都是徒劳！」':
    '"Before the might of the Shadow Host, every formation crumbles!"',
  '尔等激怒了远古龙血！烈焰狂怒降临战场！':
    'You have awakened ancient dragonblood! Molten Fury engulfs the field!',
};

export function skillName(key, fallback = '') {
  const nk = normalizeSkillKey(key);
  if (currentLang === 'en') {
    if (SKILL_EN[nk]?.name) return SKILL_EN[nk].name;
    const raw = String(fallback || nk || '');
    if (raw && !/[\u4e00-\u9fff]/.test(raw)) {
      return raw.replace(/[_-]+/g, ' ').replace(/\b[a-z]/g, ch => ch.toUpperCase());
    }
    return nk ? nk.replace(/[_-]+/g, ' ').replace(/\b[a-z]/g, ch => ch.toUpperCase()) : '';
  }
  if (fallback && /[\u4e00-\u9fff]/.test(fallback)) return fallback;
  return SKILL_ZH[nk] || fallback || key;
}
export function skillDesc(key, fallback = '') {
  const nk = normalizeSkillKey(key);
  if (currentLang === 'en' && SKILL_EN[nk]?.desc) return SKILL_EN[nk].desc;
  return fallback || '';
}
export function skillPerkTitle(key, fallback = '') {
  const nk = normalizeSkillKey(key);
  if (currentLang === 'en' && SKILL_EN[nk]?.perkTitle) return SKILL_EN[nk].perkTitle;
  return fallback || '';
}
export function skillPerkDesc(key, fallback = '') {
  const nk = normalizeSkillKey(key);
  if (currentLang === 'en' && SKILL_EN[nk]?.perkDesc) return SKILL_EN[nk].perkDesc;
  return fallback || '';
}
export function weekEventName(ev) {
  if (!ev) return '';
  if (currentLang === 'en' && WEEK_EVENT_EN[ev.id]?.name) return WEEK_EVENT_EN[ev.id].name;
  return ev.name || '';
}
export function weekEventDesc(ev) {
  if (!ev) return '';
  if (currentLang === 'en' && WEEK_EVENT_EN[ev.id]?.desc) return WEEK_EVENT_EN[ev.id].desc;
  return ev.desc || '';
}
export function warMachineName(id, fallback = '') {
  if (currentLang === 'en' && WAR_MACHINE_EN[id]?.name) return WAR_MACHINE_EN[id].name;
  return fallback || id;
}
export function warMachineDesc(id, fallback = '') {
  if (currentLang === 'en' && WAR_MACHINE_EN[id]?.desc) return WAR_MACHINE_EN[id].desc;
  return fallback || '';
}
export function formationName(idOrName, fallback = '') {
  if (currentLang !== 'en') return fallback || idOrName || '';
  if (FORMATION_EN[idOrName]?.name) return FORMATION_EN[idOrName].name;
  const byZh = { '均衡阵型': 'Balanced', '铁壁护弓阵': 'Archer Box', '先锋突击阵': 'Vanguard' };
  return byZh[idOrName] || fallback || idOrName || 'Balanced';
}
export function formationDesc(id, fallback = '') {
  if (currentLang === 'en' && FORMATION_EN[id]?.desc) return FORMATION_EN[id].desc;
  return fallback || '';
}
export function campaignChapterTitle(chNum, fallback = '') {
  if (currentLang === 'en' && CAMPAIGN_CH_EN[chNum]) return CAMPAIGN_CH_EN[chNum];
  return fallback || '';
}
export function enemyNameLabel(name, fallback = '') {
  const raw = String(name || fallback || '').trim();
  if (currentLang !== 'en') return raw || fallback;
  if (ENEMY_NAME_EN[raw]) return ENEMY_NAME_EN[raw];
  let out = raw;
  for (const [zh, en] of Object.entries(ENEMY_NAME_EN)) {
    if (out.includes(zh)) out = out.replaceAll(zh, en);
  }
  for (const [zh, en] of Object.entries(HERO_NAME_EN)) {
    if (out.includes(zh)) out = out.replaceAll(zh, en);
  }
  if (out.includes('暗影')) out = out.replaceAll('暗影', 'Shadow ');
  if (out.includes('领主')) out = out.replaceAll('领主', 'Lord');
  if (out.includes('骑士')) out = out.replaceAll('骑士', 'Knight');
  if (out.includes('城堡')) out = out.replaceAll('城堡', 'Castle');
  if (out.includes('要塞')) out = out.replaceAll('要塞', 'Fortress');
  out = out.replace(/\s+/g, ' ').trim();
  return /[\u4e00-\u9fff]/.test(out) ? (fallback || 'Shadow Lord') : out;
}
export function battleTerrainLabel(tag) {
  const s = String(tag || '');
  if (currentLang !== 'en' || !s) return s;
  if (s.includes('林地主场')) return '🌲 Woodland Home (+1 SPD · +10% Ranged)';
  if (s.includes('圣光主场')) return '🛡 Radiant Home (+1 DEF · +5% Morale)';
  if (s.includes('焦土战意')) return '🔥 Ashen Fury (+1 ATK · +8% DMG)';
  if (s.includes('星界共鸣')) return '✦ Astral Resonance (+15% Spell)';
  if (s.includes('翡翠故土')) return '🌿 Emerald Homeland (+1 Morale)';
  if (/[\u4e00-\u9fff]/.test(s)) return '✦ Native Terrain Bonus';
  return s;
}
export function battleSetTagLabel(tag) {
  const s = String(tag || '');
  if (currentLang !== 'en' || !s) return s;
  if (s.includes('战旗誓师')) return 'Rally Flag (+12% Morale/Luck)';
  const zhToSetId = {
    '皇家同盟套装': 'royal', '屠龙圣骑士套装': 'dragon', '星界奥术套装': 'arcane',
    '疾风远征套装': 'wind', '神圣奇迹套装': 'divine', '逐风神射套装': 'marksman',
  };
  for (const [zh, id] of Object.entries(zhToSetId)) {
    if (s.includes(zh)) return ARTIFACT_SET_EN[id]?.name || s;
  }
  if (/[\u4e00-\u9fff]/.test(s)) return s.replace(/[\u4e00-\u9fff]+/g, 'Tactical Buff').trim();
  return s;
}
export function catapultModeEn(lbl) {
  const s = String(lbl || '');
  if (currentLang !== 'en' || !s) return s;
  if (s.includes('智能寻隙')) return 'Smart Breach';
  if (s.includes('北段')) return 'North Wall';
  if (s.includes('南段')) return 'South Wall';
  const m = s.match(/锁定第(\d+)段/);
  if (m) return `Wall #${m[1]}`;
  return s;
}

const SKIRMISH_THEME_EN = {
  grass:  'Emerald Plains',
  forest: 'Ancient Woodland',
  waste:  'Ashen Wasteland',
  siege:  'Fortress Siege',
  dragon: 'Black Dragon Lair',
};
const SKIRMISH_PRESET_EN = {
  angel_vs_dragon: {
    title: 'Archangels vs Black Dragons',
    badge: 'Tier-6 Epic',
    desc: 'Lead Tier-6 Archangels & the Sacred Miracle Set against 3 Volcanic Black Dragons — test +25% Celestial Smite & Holy Revival!',
  },
  siege_breach: {
    title: 'Citadel Breach · Siege Drill',
    badge: 'Siege Craft',
    desc: 'Command Catapult, Ballista, First Aid Tent & Ammo Cart — vault the ramparts with Royal Griffins and storm the keep!',
  },
  arcane_duel: {
    title: 'Astral Arcana · Grand Spell Duel',
    badge: 'All 15 Spells',
    desc: 'Wield the Astral Arcana Set with all 4 schools & 15 ultimate spells (Meteor Shower, Inferno, Chain Lightning, Prayer)!',
  },
  tactical_chess: {
    title: 'Mirror Match · Rune Chess',
    badge: 'Pure Tactics',
    desc: 'Balanced mirror clash! Win purely via Battlefield Runes, Wait (W)/Defend (D) initiative tempo, flanking & ranged positioning.',
  },
  cavalry_blitz: {
    title: 'Iron Cavalry · Lightning Charge',
    badge: 'High Mobility',
    desc: 'Equip the Gale Expedition Set with 8 Paladins & 12 Royal Griffins for devastating +8%/hex Jousting Charges across the plains!',
  },
  dragon_siege: {
    title: 'Twin-Dragon Siege · Final Storm',
    badge: 'Siege × Dragon',
    desc: 'Ultimate combined assault! Moat, watchtowers & Twin Black Dragons behind fortress walls — strike with Dragonslayer Set & Angels!',
  },
};
export function skirmishThemeLabel(tm) {
  if (!tm) return '';
  if (currentLang === 'en') return SKIRMISH_THEME_EN[tm.id] || tm.name || tm.id;
  return tm.name || tm.id;
}
export function skirmishPresetLabel(pr) {
  if (!pr) return { title: '', badge: '', desc: '' };
  if (currentLang === 'en') {
    const row = SKIRMISH_PRESET_EN[pr.id];
    if (row) return row;
  }
  return { title: pr.title || '', badge: pr.badge || '', desc: pr.desc || '' };
}
export function battleQuoteLabel(speaker, quote) {
  if (currentLang !== 'en') return { speaker, quote };
  const spk = enemyNameLabel(speaker, 'Enemy Commander');
  const q = BATTLE_QUOTE_EN[quote] || (
    /[\u4e00-\u9fff]/.test(String(quote || ''))
      ? '"Raise your banners—let steel decide the fate of this realm!"'
      : String(quote || '')
  );
  return { speaker: spk, quote: q };
}

const ART_NAME_ZH_EN = {
  '攻击之剑': ARTIFACT_EN.sword.name,
  '防御之盾': ARTIFACT_EN.shield.name,
  '速度之靴': ARTIFACT_EN.boots.name,
  '魔法之书': ARTIFACT_EN.book.name,
  '屠龙圣剑': ARTIFACT_EN.dragon_blade.name,
  '泰坦胸甲': ARTIFACT_EN.titan_cuirass.name,
  '王者金冠': ARTIFACT_EN.crown_kings.name,
  '疾风指环': ARTIFACT_EN.ring_haste.name,
  '星界护符': ARTIFACT_EN.amulet_mana.name,
  '四叶幸运草': ARTIFACT_EN.clover_luck.name,
  '雄狮勇气旗': ARTIFACT_EN.lion_banner.name,
  '龙鳞宝盾': ARTIFACT_EN.dragon_scale.name,
  '大法师星杖': ARTIFACT_EN.staff_archmage.name,
  '疾风羽翼披风': ARTIFACT_EN.wind_cloak.name,
  '炽天使光环': ARTIFACT_EN.halo_angel.name,
  '破晓圣杯': ARTIFACT_EN.chalice_dawn.name,
  '翡翠精灵长弓': ARTIFACT_EN.elven_bow.name,
  '永恒星羽箭袋': ARTIFACT_EN.quiver_eternal.name,
};
const SET_NAME_ZH_EN = {
  '皇室联盟套装': ARTIFACT_SET_EN.royal.name,
  '屠龙尊者套装': ARTIFACT_SET_EN.dragon.name,
  '星界秘法套装': ARTIFACT_SET_EN.arcane.name,
  '疾风远征套装': ARTIFACT_SET_EN.wind.name,
  '圣光奇迹套装': ARTIFACT_SET_EN.divine.name,
  '神射追风套装': ARTIFACT_SET_EN.marksman.name,
};
const WM_NAME_ZH_EN = {
  '重型攻城弩车': 'Heavy Ballista',
  '重型弩车': 'Heavy Ballista',
  '战地急救帐篷': 'First Aid Tent',
  '急救帐篷': 'First Aid Tent',
  '军需弹药车': 'Ammo Cart',
  '弹药车': 'Ammo Cart',
};
const EVENT_SPELL_ZH_EN = {
  '寒冰之环': SPELL_EN.frost,
  '失明术': SPELL_EN.blind,
  '天界祈祷': SPELL_EN.prayer,
  '神圣复活': SPELL_EN.resurrect,
  '地狱火海': SPELL_EN.inferno,
  '陨石风暴': SPELL_EN.meteor,
};
const UNIT_NAME_ZH_EN = {
  '枪兵': UNIT_EN.pikeman,
  '精锐枪兵': UNIT_EN.pikeman2,
  '弓箭手': UNIT_EN.archer,
  '神射手': UNIT_EN.archer2,
  '狮鹫': UNIT_EN.griffin,
  '皇家狮鹫': UNIT_EN.griffin2,
  '剑士': UNIT_EN.swordsman,
  '十字军': UNIT_EN.swordsman2,
  '骑士': UNIT_EN.champion,
  '精英骑士': UNIT_EN.champion2,
  '圣殿天使': UNIT_EN.angel,
  '恶狼': UNIT_EN.wolf,
  '骷髅兵': UNIT_EN.skeleton,
  '兽人': UNIT_EN.orc,
  '幽灵': UNIT_EN.ghost,
  '黑龙': UNIT_EN.dragon,
};
const resolveArtifactNameEn = (raw) => {
  const txt = String(raw || '').trim();
  if (!txt) return '';
  if (ART_NAME_ZH_EN[txt]) return ART_NAME_ZH_EN[txt];
  if (ARTIFACT_EN[txt]?.name) return ARTIFACT_EN[txt].name;
  const hit = Object.values(ARTIFACT_EN).find(v => v?.name === txt);
  if (hit) return hit.name;
  return /[\u4e00-\u9fff]/.test(txt) ? '' : txt;
};
const translateEventDeficitToast = (raw) => {
  const parts = String(raw || '').split(/\s*·\s*/).map(p => p.trim()).filter(Boolean);
  if (!parts.length) return null;
  const out = [];
  for (const p of parts) {
    let pm;
    if ((pm = p.match(/^还差\s*(\d+)\s*金(?:币)?$/))) out.push(`Need ${pm[1]} more Gold`);
    else if ((pm = p.match(/^还差\s*(\d+)\s*木材?$/))) out.push(`Need ${pm[1]} more Wood`);
    else if ((pm = p.match(/^还差\s*(\d+)\s*矿石?$/))) out.push(`Need ${pm[1]} more Ore`);
    else if (p === '军团已满') out.push('Army full');
    else if (p === '条件不足') out.push('Unavailable');
    else return null;
  }
  return out.join(' · ');
};

/** 运行时英文保底翻译器：安全承接 battle.js / map.js / 边角 toast 与横幅，确保 EN 零残留汉字 */
export function localizeRuntimeText(msg) {
  const s = String(msg ?? '');
  if (currentLang !== 'en' || !s || !/[\u4e00-\u9fff]/.test(s)) return s;
  const bldNameZhToEn = (nm) => {
    const map = {
      '议会大厅': 'City Hall',
      '皇家皇宫': 'Royal Capitol', '皇家宫殿': 'Royal Capitol',
      '内城堡垒': 'Inner Citadel', '内城工事': 'Inner Citadel',
      '皇家巨城': 'Grand Castle', '巨城要塞': 'Grand Castle',
      '魔法塔 II 级': 'Mage Guild Lv.2', '魔法塔 II': 'Mage Guild Lv.2',
      '魔法塔 III 级': 'Mage Guild Lv.3', '魔法塔 III': 'Mage Guild Lv.3',
      '英雄酒馆': 'Heroes Tavern',
      '王国市场': 'Royal Marketplace',
      '皇家铁匠铺': 'Royal Blacksmith',
      '皇家马厩': 'Royal Stables',
      '圣杯神殿': 'Grail Shrine',
      '精锐兵营': 'Elite Barracks', '升级兵营': 'Upgrade Barracks',
    };
    return map[nm] || String(nm || '').replace(/[\u4e00-\u9fff]+/g, 'Structure');
  };
  let m;
  if ((m = s.match(/^第\s*(\d+)\s*回合$/))) return `Round ${m[1]}`;
  if ((m = s.match(/^第\s*(\d+)\s*天[：:]\s*金币\+(\d+)\s*木材\+(\d+)\s*矿石\+(\d+)(?:\s*·\s*🏰\s*队列建成【(.+?)】)?$/))) {
    const base = `Day ${m[1]}: Gold +${m[2]} · Wood +${m[3]} · Ore +${m[4]}`;
    return m[5] ? `${base} · 🏰 Queue built [${bldNameZhToEn(m[5])}]` : base;
  }
  if ((m = s.match(/^战斗速度[：:]\s*([\d.]+)[x×]$/))) return `Speed: ${m[1]}×`;
  if ((m = s.match(/^👁\s*全局敌军危险域已开启（已标出\s*(\d+)\s*格敌军可达域/))) return `👁 Enemy Threat Overlay: ON (${m[1]} danger hexes · blue = safe)`;
  if (s === '已关闭全局敌军危险域') return 'Enemy Threat Overlay: OFF';
  if (s === '攻城战打响！') return 'Siege Battle Begins!';
  if (s === '决战黑龙巢穴！') return 'Final Battle: Black Dragon Lair!';
  if (s === '战斗开始！') return 'Battle Begins!';
  if (s === '已开启 AI 自动战斗（按 A 随时接管）') return 'Auto-Battle: ON (Press A to take command)';
  if (s === '已切换回手动指挥') return 'Auto-Battle: OFF (Manual command restored)';
  if (s === '💥 城墙被投石车轰开缺口！') return '💥 Catapult breached the fortress wall!';
  if ((m = s.match(/^🎯 攻城投石车锁定目标[：:]【(.+)】$/))) return `🎯 Catapult targeting: [${catapultModeEn(m[1])}]`;
  if ((m = s.match(/^🛡 战术布阵[：:](.+) 已调整至 \((\d+),\s*(\d+)\)$/))) return `🛡 Tactics: ${battleTitleLabel(m[1])} deployed to (${m[2]}, ${m[3]})`;
  if ((m = s.match(/^🛡 战术布阵[：:]已选中【(.+)】/))) return `🛡 Tactics Selected: [${battleTitleLabel(m[1])}] · Click col 1–2 hex or ally to swap`;
  if ((m = s.match(/^🛡 战术布阵[：:]【(.+)】与【(.+)】已互换阵位/))) return `🛡 Tactics: [${battleTitleLabel(m[1])}] swapped with [${battleTitleLabel(m[2])}]!`;
  if ((m = s.match(/^🛡 临阵变阵[：:]已切换为【(.+)】/))) return `🛡 Formation switched to [${formationName(m[1])}]!`;
  if (s === '请选择友军单位') return 'Select an allied stack';
  if (s === '请选择敌方单位') return 'Select an enemy stack';
  if (s === '无法接近该敌人') return 'Cannot reach that enemy';
  if (s === '本回合已施放魔法') return 'Spell already cast this round';
  if (s === '本场战斗的英雄绝技已经施放过了') return 'Hero Ultimate already used this battle';
  if (s === '已取消法术施放') return 'Spell casting cancelled';
  if (s.includes('星界涌流')) return '✦ [Arcane Surge] +10 MP and spellcast reset this round!';
  if ((m = s.match(/^✦\s*(.+?)\s*✦$/))) {
    const ultMap = { '圣光号令': 'Holy Rally', '星界涌流': 'Arcane Surge', '穿云箭雨': 'Arrow Rain', '铁血冲锋': 'Iron Charge' };
    return `✦ ${ultMap[m[1]] || m[1]} ✦`;
  }
  if (s === '烈焰战魂符文' || s === '✦ 烈焰战魂符文') return s.startsWith('✦') ? '✦ Blazing Fury Rune' : 'Blazing Fury Rune';
  if (s === '圣泉治愈符文' || s === '✦ 圣泉治愈符文') return s.startsWith('✦') ? '✦ Sacred Spring Rune' : 'Sacred Spring Rune';
  if (s === '星界涌泉符文' || s === '✦ 星界涌泉符文') return s.startsWith('✦') ? '✦ Astral Mana Rune' : 'Astral Mana Rune';
  if (s === '已取消标记') return 'Bookmark removed';
  if (s === '已标记地点') return 'Tile bookmarked';
  if (s === '无法接近目标') return 'Cannot reach target';
  if (s === '无法接近城堡') return 'Cannot approach castle';
  if (s === '此处无法通行') return 'Impassable terrain';
  if (s.includes('点击地块移动英雄')) return 'Click a tile to move · Scroll to zoom · Right-drag to orbit camera';
  if (s.includes('城堡中可招募部队')) return 'Recruit troops, build town structures, and hire a 2nd Hero in the Tavern!';
  if (s.includes('次元之门已开启')) return '✦ Dimension Door Active: Click any passable land tile within 6 hexes to teleport! (ESC to cancel)';
  if (s.includes('移动力不足') && s.includes('G')) return 'Out of movement — press Space for next day, then G to resume route';
  // Phase 16: 事件缺口警示、选项范围提示与外交交涉结果（置于模糊 includes 兜底前防误拦）
  {
    const deficitEn = translateEventDeficitToast(s);
    if (deficitEn) return deficitEn;
  }
  if ((m = s.match(/^请先择定一项[（(]按\s*1[）)]$/))) {
    return 'Choose an option first (press 1)';
  }
  if ((m = s.match(/^请先择定一项[（(]按\s*1[–-](\d+)[）)]$/))) {
    return DICT['choice.mustPickRange'].en.replace('{n}', m[1]);
  }
  if ((m = s.match(/^招安成功[！!]\s*(.+?)\s*[x×](\d+)\s*归顺麾下[，,]\s*另获金币\s*\+(\d+)$/))) {
    const uEn = UNIT_NAME_ZH_EN[m[1].trim()] || (/[\u4e00-\u9fff]/.test(m[1]) ? 'Creatures' : m[1].trim());
    return `Diplomacy Success! ${uEn} ×${m[2]} joined your army (+${m[3]} Gold)!`;
  }
  if ((m = s.match(/^弱敌望风而逃[，,]\s*捡取遗落金币\s*\+(\d+)$/))) {
    return `Outmatched foes fled! Collected +${m[1]} abandoned Gold`;
  }
  if ((m = s.match(/^威震敌胆[：:]\s*放行\s*(.+?)[（(]\s*\+(\d+)\s*金(?:币)?\s*[）)]$/))) {
    const rawFoe = m[1].trim();
    const um = rawFoe.match(/^(.+?)\s*[x×]\s*(\d+)$/);
    const foeEn = rawFoe === '弱敌'
      ? 'weak foes'
      : um
        ? `${UNIT_NAME_ZH_EN[um[1].trim()] || (/[\u4e00-\u9fff]/.test(um[1]) ? 'Creatures' : um[1].trim())} ×${um[2]}`
        : (UNIT_NAME_ZH_EN[rawFoe] || (/[\u4e00-\u9fff]/.test(rawFoe) ? 'weak foes' : rawFoe));
    return `Outmatched foes let flee: ${foeEn} (+${m[2]} Gold)`;
  }
  if ((m = s.match(/^威震敌胆[：:]\s*招安\s*(.+?)\s*[x×]\s*(\d+)(?:[（(]\s*\+(\d+)\s*金(?:币)?\s*[）)])?$/))) {
    const uEn = UNIT_NAME_ZH_EN[m[1].trim()] || (/[\u4e00-\u9fff]/.test(m[1]) ? 'Creatures' : m[1].trim());
    return `Diplomacy: recruited ${uEn} ×${m[2]}${m[3] ? ` (+${m[3]} Gold)` : ''}`;
  }
  // Phase 17: 军队编成与兵种管理运行时文本（置于通用兜底前防误拦）
  {
    const unitZhToEn = (nm) => {
      const k = String(nm || '').trim();
      return UNIT_NAME_ZH_EN[k] || (/[\u4e00-\u9fff]/.test(k) ? 'Troops' : k);
    };
    const heroZhToEn = (nm) => {
      const raw = heroShortName({ name: String(nm || '').trim() });
      return /[\u4e00-\u9fff]/.test(raw) ? 'Hero' : raw;
    };
    if ((m = s.match(/^✦\s*驻军\s*\+(.+?)\s*[x×]\s*(\d+)$/))) {
      return `✦ Garrison +${unitZhToEn(m[1])} ×${m[2]}`;
    }
    if ((m = s.match(/^✦\s*召唤\s*(.+?)\s*[x×]\s*(\d+)$/))) {
      return `✦ Summon ${unitZhToEn(m[1])} ×${m[2]}`;
    }
    if ((m = s.match(/^施放【圣殿召唤】[：:]\s*(.+?)\s*[x×]\s*(\d+)\s*已增援至城堡驻军[！!]?$/))) {
      return `Cast [Summon Guard]: ${unitZhToEn(m[1])} ×${m[2]} sent to Castle Garrison!`;
    }
    if ((m = s.match(/^施放【圣殿召唤】[：:]\s*(.+?)\s*[x×]\s*(\d+)\s*跨越空间加入麾下[！!]?$/))) {
      return `Cast [Summon Guard]: ${unitZhToEn(m[1])} ×${m[2]} reinforced your army!`;
    }
    if ((m = s.match(/^已将\s*(.+?)\s*[x×]\s*(\d+)\s*调遣给\s*(.+)$/))) {
      return `Transferred ${unitZhToEn(m[1])} ×${m[2]} to ${heroZhToEn(m[3])}`;
    }
    if (s === '军团已合并同系兵种并按阶位战力整编完成') {
      return DICT['army.sortedToast'].en;
    }
    if ((m = s.match(/^✦\s*一键整编[：:]已合并同系并匹配【([^】]+)】[（(]战力\s*(\d+)[）)]$/))) {
      return `✦ Smart Sort: merged duplicates & matched [${formationName(m[1])}] (Power ${m[2]})`;
    }
    if ((m = s.match(/^⚔\s*招募\s*(.+?)\s*[x×]\s*(\d+)[（(]残兵【(.+?)\s*[x×]\s*(\d+)】已转城防驻军[）)]$/))) {
      return `⚔ Recruited ${unitZhToEn(m[1])} ×${m[2]} (moved [${unitZhToEn(m[3])} ×${m[4]}] to Garrison)`;
    }
    if ((m = s.match(/^⚔\s*一键满募完成[：:](.+?)[（(]残兵【(.+?)】已转城防驻军[）)]$/))) {
      const hiredEn = m[1].split(/\s*·\s*/).map(p => {
        const hm = p.match(/^(.+?)\+(\d+)$/);
        return hm ? `${unitZhToEn(hm[1])}+${hm[2]}` : unitZhToEn(p);
      }).join(' · ');
      const evEn = m[2].split(/\s*·\s*/).map(p => {
        const em = p.match(/^(.+?)\s*[x×]\s*(\d+)$/);
        return em ? `${unitZhToEn(em[1])}×${em[2]}` : unitZhToEn(p);
      }).join(' · ');
      return `⚔ Recruited All: ${hiredEn} (moved [${evEn}] to Garrison)`;
    }
    if ((m = s.match(/^⚔\s*一键满募完成[：:](.+)$/))) {
      const hiredEn = m[1].split(/\s*·\s*/).map(p => {
        const hm = p.trim().match(/^(.+?)\+(\d+)$/);
        return hm ? `${unitZhToEn(hm[1])}+${hm[2]}` : unitZhToEn(p);
      }).join(' · ');
      return `⚔ Recruited All: ${hiredEn}`;
    }
    if ((m = s.match(/^🏰\s*已将\s*(\d+)\s*队残兵转入城防驻军$/))) {
      return `🏰 Moved ${m[1]} remnant stack(s) to Castle Garrison`;
    }
    if ((m = s.match(/^🐎\s*已驿寄\s*(\d+)\s*队残兵至城堡驻军$/))) {
      return `🐎 Sent ${m[1]} remnant stack(s) to Castle Garrison`;
    }
    if ((m = s.match(/^🐎\s*已将【(.+?)\s*[x×]\s*(\d+)】无损寄驻至城堡驻军$/))) {
      return `🐎 Sent [${unitZhToEn(m[1])} ×${m[2]}] losslessly to Castle Garrison`;
    }
    if ((m = s.match(/^已遣散【(.+?)\s*[x×]\s*(\d+)】$/))) {
      return `Dismissed [${unitZhToEn(m[1])} ×${m[2]}]`;
    }
    if ((m = s.match(/^已合并同名兵种【(.+?)】[（(]共\s*(\d+)\s*名[）)]$/))) {
      return `Merged duplicate [${unitZhToEn(m[1])}] stacks (${m[2]} total)`;
    }
    if ((m = s.match(/^⇄\s*招募\s*(.+?)\s*[x×]\s*(\d+)[（(]已遣散【(.+?)\s*[x×]\s*(\d+)】[）)]$/))) {
      return `⇄ Recruited ${unitZhToEn(m[1])} ×${m[2]} (dismissed [${unitZhToEn(m[3])} ×${m[4]}])`;
    }
    if ((m = s.match(/^⚔\s*主力已集结至【(.+?)】[（(]战力\s*(\d+)\s*(?:→|->)\s*(\d+)[）)]$/))) {
      return `⚔ Main army rallied to [${heroZhToEn(m[1])}] (Power ${m[2]}→${m[3]})`;
    }
  }
  {
    const hasStar = /^✦\s*/.test(s);
    let evBody = s.replace(/^✦\s*/, '').trim();
    const setTailM = evBody.match(/\s*·\s*激活【([^】]+)】\s*$/);
    const setTailEn = setTailM
      ? ` · Activated [${SET_NAME_ZH_EN[setTailM[1].trim()] || (/[\u4e00-\u9fff]/.test(setTailM[1]) ? 'Artifact Set' : setTailM[1].trim())}]`
      : '';
    if (setTailM) evBody = evBody.slice(0, setTailM.index).trim();
    const evRoutes = [
      [/^向星界行商购得传奇宝物|^宝库已满，行商赠予\s*500\s*经验/, 'wandering_merchant', 0],
      [/^重金收得失落古神器|^藏品已尽数收集，转为领悟\s*\+500\s*经验/, 'dragon_relic_smuggler', 0],
      [/^巧匠修复军械：免费装备|^全军器械已齐备，拆解遗库折现/, 'deserted_armory', 0],
      [/^星界仪式圆满！/, 'arcane_comet', 0],
      [/^月蚀汲魔成功：/, 'arcane_eclipse', 0],
      [/^民心归附！免费征召/, 'royal_tax', 0],
      [/^丰收庆典应征入伍：/, 'royal_festival', 0],
      [/^圣殿骑士团宣誓效忠：/, 'paladin_pilgrims', 0],
      [/^破译黄金纪元星象海图：/, 'coastal_shipwreck', 1],
      [/^承接先烈遗志：免费装备传奇宝物/, 'fallen_paladin', 0],
      [/^获得精灵神物【/, 'elven_fletcher', 0],
    ];
    for (const [re, evId, chIdx] of evRoutes) {
      if (re.test(evBody)) {
        const outEn = kingdomEventOutcome({ id: evId }, chIdx, evBody);
        if (outEn && !/[\u4e00-\u9fff]/.test(outEn)) {
          return `${hasStar ? '✦ ' : ''}${outEn}${setTailEn}`;
        }
      }
    }
  }
  // Phase 15: 宝物拾取 / 卸下 / 凑套 / 副将调拨 / 商行直售双语运行时映射（置于模糊 includes 兜底前防误拦）
  {
    const artNameZhToEn = (nm) => {
      const raw = String(nm || '').trim();
      if (ART_NAME_ZH_EN[raw]) return ART_NAME_ZH_EN[raw];
      return /[\u4e00-\u9fff]/.test(raw) ? 'Relic' : raw;
    };
    const setNameZhToEn = (nm) => {
      const raw = String(nm || '').trim();
      if (SET_NAME_ZH_EN[raw]) return SET_NAME_ZH_EN[raw];
      return /[\u4e00-\u9fff]/.test(raw) ? 'Artifact Set' : raw;
    };
    const artGainZhToEn = (txt) => {
      let g = String(txt || '').trim();
      g = g.replace(/^集齐\s*\d+\s*件[：:]\s*/, '');
      for (const [zh, en] of Object.entries(SET_NAME_ZH_EN)) if (g.includes(zh)) g = g.replaceAll(zh, en);
      for (const [zh, en] of Object.entries(ART_NAME_ZH_EN)) if (g.includes(zh)) g = g.replaceAll(zh, en);
      const gainPairs = [
        ['我方远程部队贴身亦可无惩罚射击，射击伤害额外', 'No melee penalty for shooters, Ranged DMG'],
        ['全军开战披覆 2 回合【石肤护盾】且士气', 'Army starts with 2 rds Stone Shield & Morale'],
        ['全军每战开局自动获得 2 回合【祝福】', 'Army starts with 2 rds of Bless'],
        ['全军治疗与复活威力', 'Heal & Resurrection power'],
        ['我方远程部队享无限弹药', 'Unlimited allied ammo'],
        ['我方远程部队射击伤害', 'Ranged DMG'],
        ['无限弹药', 'Infinite Ammo'],
        ['战场施法耗魔', 'Spell Cost'],
        ['法术威力额外', 'Spell Power'],
        ['法术威力', 'Spell Power'],
        ['法术伤害', 'Spell DMG'],
        ['对龙类伤害', 'DMG vs Dragons'],
        ['无视部分护甲', 'armor pen'],
        ['全军速度额外', 'Army SPD'],
        ['全军速度', 'Army SPD'],
        ['全军攻防额外', 'Army ATK/DEF'],
        ['全军伤害', 'Army DMG'],
        ['射击伤害额外', 'Ranged DMG'],
        ['幸运一击概率', 'Luck'],
        ['幸运一击', 'Luck'],
        ['士气高涨概率', 'Morale'],
        ['士气', 'Morale'],
        ['战斗减伤', 'DMG Taken -'],
        ['每日移动力', 'Move'],
        ['移动力', 'Move'],
        ['移动', 'Move'],
        ['魔上限', 'Max MP'],
        ['魔力上限', 'Max MP'],
        ['每日金币', 'Gold/d'],
        ['额外', ''],
        ['攻击', 'ATK'],
        ['防御', 'DEF'],
        ['攻防', 'ATK/DEF'],
        ['攻', 'ATK'],
        ['防', 'DEF'],
        ['速', 'SPD'],
        ['金', 'Gold'],
        ['/天', '/d'],
        ['且', ' & '],
        ['，', ', '],
        ['、', ', '],
        ['：', ': '],
        ['（', ' ('],
        ['）', ')'],
        ['【', '['],
        ['】', ']'],
        ['！', '!'],
      ];
      g = g
        .replace(/对龙伤害\s*\+(\d+%)/g, 'vs Dragons +$1')
        .replace(/开战祝福\s*(\d+)\s*回合/g, '$1 rds Bless')
        .replace(/治疗\/复活\s*\+(\d+%)/g, '+$1 Heal/Revive')
        .replace(/远程伤害\s*\+(\d+%)/g, '+$1 Ranged DMG');
      for (const [zh, en] of gainPairs) if (g.includes(zh)) g = g.replaceAll(zh, en);
      g = g
        .replace(/减伤\s*(\d+%)/g, '-$1 DMG Taken')
        .replace(/幸运\s*\+(\d+%)/g, '+$1 Luck')
        .replace(/士气\s*\+(\d+%)/g, '+$1 Morale');
      if (/[\u4e00-\u9fff]/.test(g)) g = g.replace(/[\u4e00-\u9fff]+/g, '').replace(/\s+/g, ' ').trim();
      return g.replace(/\s+,/g, ',').replace(/-\s+(\d)/g, '-$1').replace(/\s+/g, ' ').trim();
    };
    if ((m = s.match(/^★\s*传奇套装【(.+?)】激活[！!]?\s*(.*)$/))) {
      const brief = m[2] ? artGainZhToEn(m[2]) : '';
      return `★ [${setNameZhToEn(m[1])}] Active!${brief ? ` ${brief}` : ''}`;
    }
    if ((m = s.match(/^★\s*拾取【(.+?)】\((.+?)\)\s*·\s*激活【(.+?)】\((\d+\/\d+)\)[：:]\s*(.+?)[！!]?$/))) {
      return `★ Equipped [${artNameZhToEn(m[1])}] (${artGainZhToEn(m[2])}) · [${setNameZhToEn(m[3])}] (${m[4]}) Active: ${artGainZhToEn(m[5])}!`;
    }
    if ((m = s.match(/^✦\s*拾取【(.+?)】[：:]\s*(.+?)（(.+?)\s*(\d+\/\d+)）$/))) {
      return `✦ Equipped [${artNameZhToEn(m[1])}]: ${artGainZhToEn(m[2])} (${setNameZhToEn(m[3])} ${m[4]})`;
    }
    if ((m = s.match(/^✦\s*拾取【(.+?)】[：:]\s*(.+?)（(.+?)\s*已激活）$/))) {
      return `✦ Equipped [${artNameZhToEn(m[1])}]: ${artGainZhToEn(m[2])} (${setNameZhToEn(m[3])} Active)`;
    }
    if ((m = s.match(/^✦\s*拾取【(.+?)】[：:]\s*(.+)$/))) {
      return `✦ Equipped [${artNameZhToEn(m[1])}]: ${artGainZhToEn(m[2])}`;
    }
    if ((m = s.match(/^🎒\s*已卸下【(.+?)】入行囊（【(.+?)】共鸣已解除）$/))) {
      return `🎒 Stored [${artNameZhToEn(m[1])}] in Stash ([${setNameZhToEn(m[2])}] resonance lost)`;
    }
    if ((m = s.match(/^🎒\s*已将【(.+?)】卸下收入王国宝物行囊$/))) {
      return `🎒 Stored [${artNameZhToEn(m[1])}] in Royal Relic Stash`;
    }
    if ((m = s.match(/^🎒\s*已(?:卸下|将)【(.+?)】(?:卸下)?(?:放|收)?入(?:王国(?:宝物)?)?行囊$/))) {
      return `🎒 Stored [${artNameZhToEn(m[1])}] in Stash`;
    }
    if ((m = s.match(/^★\s*已?从(?:王国)?行囊穿戴【(.+?)】.*激活【(.+?)】\((\d+\/\d+)\)[：:]?\s*(.+?)?[！!]?$/))) {
      const tail = m[4] ? `: ${artGainZhToEn(m[4])}` : '';
      return `★ Equipped [${artNameZhToEn(m[1])}] from Stash · [${setNameZhToEn(m[2])}] (${m[3]}) Active${tail}!`;
    }
    if ((m = s.match(/^✦\s*已?从(?:王国)?行囊穿戴【(.+?)】[！!]?$/))) {
      return `✦ Equipped [${artNameZhToEn(m[1])}] from Royal Stash!`;
    }
    if ((m = s.match(/^★\s*一键凑套达成[！!]\s*激活【(.+?)】\((\d+\/\d+)\)[：:]?\s*(.+?)?[！!]?$/))) {
      const tail = m[3] ? `: ${artGainZhToEn(m[3])}` : '';
      return `★ Set resonance complete! [${setNameZhToEn(m[1])}] (${m[2]}) Active${tail}!`;
    }
    if ((m = s.match(/^★\s*一键凑齐【(.+?)】(?:[：:·]\s*(.+?))?[！!]?$/))) {
      return `★ Completed [${setNameZhToEn(m[1])}]${m[2] ? `: ${artGainZhToEn(m[2])}` : ''}!`;
    }
    if ((m = s.match(/^★\s*一键激活\s*(\d+)\s*套(?:共鸣)?(?:[：:·]\s*(.+?))?[！!]?$/))) {
      const rawTail = (m[2] || '').trim();
      const setList = [...rawTail.matchAll(/【([^】]+)】/g)].map(x => `[${setNameZhToEn(x[1])}]`);
      const formatted = setList.length ? setList.join(', ') : (rawTail ? artGainZhToEn(rawTail) : '');
      return `★ Activated ${m[1]} Sets${formatted ? `: ${formatted}` : ''}!`;
    }
    if ((m = s.match(/^⇄\s*已从(.+?)调来【(.+?)】(.*)$/))) {
      const rawAlly = heroShortName({ name: m[1].trim() });
      const ally = /[\u4e00-\u9fff]/.test(rawAlly) ? 'Ally' : rawAlly;
      const artEn = artNameZhToEn(m[2]);
      const tail = m[3] || '';
      const actM = tail.match(/激活【(.+?)】(?:\((\d+\/\d+)\))?(?:[：:]\s*([^·（）]+))?/);
      const lostM = tail.match(/(?:([^·（）\s]+?)解除【(.+?)】|【(.+?)】共鸣已解除)/);
      const parts = [];
      if (actM) {
        const brief = actM[3]?.trim() ? `: ${artGainZhToEn(actM[3].trim())}` : '';
        parts.push(`[${setNameZhToEn(actM[1])}]${actM[2] ? ` (${actM[2]})` : ''} Active${brief}`);
      }
      if (lostM) {
        if (lostM[2]) {
          const rawLost = heroShortName({ name: lostM[1].trim() });
          const lostWho = /[\u4e00-\u9fff]/.test(rawLost) ? ally : rawLost;
          parts.push(`${lostWho} lost [${setNameZhToEn(lostM[2])}]`);
        } else {
          parts.push(`ally lost [${setNameZhToEn(lostM[3])}]`);
        }
      }
      return `⇄ Pulled [${artEn}] from ${ally}${parts.length ? ` (${parts.join(' · ')})` : ''}`;
    }
    if ((m = s.match(/^出售行囊【(.+?)】换得金币\s*\+(\d+)$/))) {
      return `Sold [${artNameZhToEn(m[1])}] from Stash for +${m[2]} Gold`;
    }
    if ((m = s.match(/^出售【(.+?)】换得金币\s*\+(\d+)$/))) {
      return `Sold [${artNameZhToEn(m[1])}] for +${m[2]} Gold`;
    }
    if ((m = s.match(/^🔄\s*皇家商队送来\s*(\d+)\s*件全新传奇货品[！!]?$/))) {
      return `🔄 Royal Caravan delivered ${m[1]} fresh legendary relics!`;
    }
    if ((m = s.match(/^🔥\s*神器出炉[！!]铁匠宗师为你锻造了【(.+?)】并立即装备[！!]?$/))) {
      return `🔥 Relic Forged! Master Smith crafted & equipped [${artNameZhToEn(m[1])}]!`;
    }
    if ((m = s.match(/^在宝物商行购得【(.+?)】并立即装备[！!]?$/))) {
      return `Purchased & equipped [${artNameZhToEn(m[1])}]!`;
    }
  }
  // Wave 22: 战斗飘字与帝国编年史常见英文兜底（确保 EN 0 残留汉字）
  if (s.includes('幸运一击') || s.includes('幸运暴击')) return s.replace(/幸运[一暴]击[!！]?/g, 'LUCKY!');
  if (s.includes('士气高涨')) return s.replace(/士气高涨[!！]?/g, 'HIGH MORALE!');
  if (s.includes('天界裁决')) return s.replace(/天界裁决[!！]?/g, 'SMITE!');
  if (s.includes('龙血狂怒')) return '🔥 DRAGON RAGE!';
  if ((m = s.match(/^🌊\s*护城河\s*-(\d+)$/))) return `🌊 MOAT -${m[1]}`;
  if ((m = s.match(/^(\d+)\s*阵亡$/))) return `${m[1]} SLAIN`;
  if (s.includes('亡灵免疫')) return 'UNDEAD IMMUNE!';
  if (s === '魔免!' || s === '魔免！' || s === '魔免') return 'IMMUNE!';
  if (s === '失明！' || s === '失明!') return 'BLINDED!';
  if (s === '失明中…') return 'BLINDED…';
  if (s === '解除失明') return 'UNBLINDED';
  if (s === '防御') return 'DEFEND';
  if ((m = s.match(/^速度\+(\d+)$/))) return `SPD +${m[1]}`;
  if (s === '减速') return 'SLOWED';
  if (s === '祝福') return 'BLESSED';
  if (s === '石肤护盾') return 'STONE SHIELD';
  if (s === '嗜血狂暴') return 'BLOODLUST';
  if (s === '天界祈祷！' || s === '天界祈祷!') return 'PRAYER!';
  if (s === '暗影减速') return 'DARK SLOW';
  if (s === '暗影嗜血') return 'DARK FURY';
  if ((m = s.match(/^暗影治愈\+(\d+)$/))) return `DARK HEAL +${m[1]}`;
  if ((m = s.match(/^神圣复活\s*\+(\d+)$/))) return `RESURRECT +${m[1]}`;
  if ((m = s.match(/^圣愈\s*\+(\d+)$/))) return `HOLY HEAL +${m[1]}`;
  if (s.includes('铁血冲锋')) return 'IRON CHARGE!';
  if ((m = s.match(/^⚡\s*夹击\+(\d+)%$/))) return `⚡ FLANK +${m[1]}%`;
  if ((m = s.match(/^骑枪冲锋\+(\d+)%$/))) return `JOUST +${m[1]}%`;
  if ((m = s.match(/^汲取\+(\d+)$/))) return `DRAIN +${m[1]}`;
  if ((m = s.match(/^天命\+(\d+)$/))) return `HEAL +${m[1]}`;
  if ((m = s.match(/^圣泉符文\+(\d+)$/))) return `SPRING +${m[1]}`;
  if ((m = s.match(/^星界回魔\s*\+(\d+)MP$/))) return `MANA +${m[1]}MP`;
  if ((m = s.match(/^圣光复苏\s*\+(\d+)$/))) return `REVIVE +${m[1]}`;
  if (s === '黑龙巢穴已被摧毁，大陆重归和平！') return 'The Black Dragon Lair has fallen, and peace returns to the realm!';
  if (s.includes('圣光复活') || s.includes('复活')) return s.replace(/圣光复活|复活/g, 'REVIVE');
  if (s.includes('圣光+') || s.includes('治疗+')) return s.replace(/圣光\+|治疗\+/g, 'HEAL +');
  if (s.includes('魔法免疫') || s === '免疫') return 'IMMUNE';
  if (s.includes('反击')) return s.replace(/反击/g, 'RETAL');
  if (s.includes('夹击')) return s.replace(/夹击/g, 'FLANK');
  if ((m = s.match(/^率领【(.+?)】开启《(.+?)》征程(.*)$/))) {
    const hNm = heroShortName({ name: m[1] });
    const seedM = m[3]?.match(/种子\s*(\d+)/);
    return `Led ${hNm} into a new campaign${seedM ? ` (Seed ${seedM[1]})` : ''}`;
  }
  if ((m = s.match(/^建成城镇设施【(.+?)】$/))) {
    return `Constructed town building [${bldNameZhToEn(m[1])}]`;
  }
  if ((m = s.match(/^已排入建造队列[：:](.+)$/))) {
    const chain = m[1].split(/\s*→\s*/).map(x => bldNameZhToEn(x.trim())).join(' → ');
    return `Queued for construction: ${chain}`;
  }
  if ((m = s.match(/^已移出队列（含依赖项）[：:](.+)$/))) {
    const items = m[1].split(/[、,]/).map(x => bldNameZhToEn(x.trim())).join(', ');
    return `Removed from queue (with dependents): ${items}`;
  }
  if ((m = s.match(/^已从队列移出[：:](.+)$/))) {
    const items = m[1].split(/[、,]/).map(x => bldNameZhToEn(x.trim())).join(', ');
    return `Removed from queue: ${items}`;
  }
  if ((m = s.match(/^队列已满（需\s*(\d+)\s*格，剩\s*(\d+)\s*格）/))) {
    return `Build Queue full (needs ${m[1]} slot(s), ${m[2]} free) — remove an item first`;
  }
  if ((m = s.match(/^⚡\s*智能补兵完成[：:](.+?)（\+(\d+)\s*战力）$/))) {
    return `⚡ Smart Reinforce: ${m[1].replace(/[\u4e00-\u9fff]+/g, u => u === '精锐枪兵' ? 'Halberdier' : u === '枪兵' ? 'Pikeman' : u === '神射手' ? 'Marksman' : u === '弓箭手' ? 'Archer' : u === '皇家狮鹫' ? 'Royal Griffin' : u === '狮鹫' ? 'Griffin' : u === '十字军' ? 'Crusader' : u === '剑士' ? 'Swordsman' : u === '精英骑士' ? 'Paladin' : u === '骑士' ? 'Champion' : u === '圣殿天使' ? 'Archangel' : 'Unit')} (+${m[2]} PWR)`;
  }
  if ((m = s.match(/^在酒馆招募英雄【(.+?)】出征$/))) return `Recruited ${heroShortName({ name: m[1] })} at the Heroes Tavern`;
  if ((m = s.match(/^新周天象降临[：:]【(.+?)】$/))) return `New Week heralded: ${weekEventName({ name: m[1] })}`;
  if ((m = s.match(/^探索发现新疆域【(.+?)】$/))) {
    return /[\u4e00-\u9fff]/.test(m[1]) ? 'Discovered a new realm across the archipelago' : `Discovered new region [${m[1]}]`;
  }
  if (s.includes('完成先知战功委托')) return 'Completed Seer Combat Bounty (+1,800 Gold & Elite Guard)!';
  if (s.includes('完成先知历练委托')) return 'Completed Seer Commander Trial (+Relic & 500 XP)!';
  if (s.includes('完成先知矿脉委托')) return 'Completed Seer Industry Bounty (+1,500 Gold, +12 Wood & +12 Ore)!';
  if (s.includes('突袭劫掠了我方')) return 'An enemy warlord raided one of your resource mines!';
  if (s.includes('完成皇家兵营升级')) return 'Upgraded Royal Barracks — unlocked Elite Vanguard';
  if (s.includes('掘出传说圣杯')) return 'Unearthed the Legendary Grail!';
  if (s.includes('参悟全部远古方尖碑')) return 'Deciphered all Ancient Obelisks — Grail site revealed!';
  if (s.includes('激活传奇套装')) return 'Activated a Legendary Artifact Set resonance!';
  if (s.includes('斩杀暗黑巨龙')) return 'Slayed the Ancient Black Dragon and unified the realm!';
  if (s.includes('光复敌方城堡')) return 'Captured an Enemy Citadel (+500 Gold/day tribute)!';
  if (s.includes('击败敌方英雄')) return 'Defeated an invading Shadow Commander!';
  if (s.includes('星辰灯塔')) return 'Lit the Coastal Lighthouse (+1 permanent movement)!';
  if (s.includes('启蒙图书馆')) return 'Studied at the Library of Enlightenment (+all stats)!';
  if (s.includes('星界魔力漩涡')) return 'Tapped the Astral Mana Vortex (2× Mana overcharge)!';
  if (s.includes('皇家宝物商行')) return 'Acquired a legendary relic at the Artifact Merchant';
  if (s.includes('皇家神器锻造炉')) return 'Forged a legendary relic at the Royal Forge';
  if (s.includes('远古失落宝库')) return 'Conquered an Ancient Vault for a relic & 2,500 Gold!';
  if (s.includes('上古龙之圣殿')) return 'Conquered Dragon Utopia for 5,000 Gold & dual relics!';
  if (s.includes('进修')) return 'Trained a mastery skill at the Magic University';
  if (s.includes('回城术')) return 'Cast Town Portal back to the Citadel';
  if (s.includes('次元之门')) return 'Cast Dimension Door across terrain';
  if (s.includes('招安')) return 'Recruited wandering creatures via Diplomacy';
  if (s.includes('皇室诏令')) return 'Claimed a Royal Campaign Edict bonus';
  if ((m = s.match(/^(.+?)\s*拦截了你的去路！$/))) return `${enemyNameLabel(m[1], battleTitleLabel(m[1]))} intercepted your march!`;
  if (s === '🔇 已静音') return '🔇 Audio Muted';
  if (s === '🔊 声音已恢复') return '🔊 Audio Restored';
  if (s === '已撤销移动') return 'Move undone';
  if (s === '☠ 铁人模式禁用移动撤销') return '☠ Ironman Mode: Undo Move disabled';
  if (s === '存档已读取，继续你的征程') return 'Save loaded — resuming your campaign!';
  if (s === '野外的怪物势力壮大了…') return 'Neutral creatures across the realm have grown stronger…';
  if (s === '撤退成功，损失 25% 兵力，魔法值耗尽') return 'Retreated safely — lost 25% troops and all remaining Mana.';
  if (s.includes('已取消【次元之门】瞄准')) return 'Dimension Door targeting cancelled';
  if (s === '将在当前行动后接管手动指挥') return 'Will take over after this action';
  if (s === '已退回战前地图，兵力与魔力已完全恢复。') return DICT['end.returnedMapToast'].en;
  if (s === '请择定一项奖励（按 1/2/3）') return DICT['modal.mustPickChoice'].en;
  if (s === '正在进入…') return DICT['start.entering'].en;
  if (s === '部分模型使用简化外观') return DICT['boot.degradedToast'].en;
  if (s === '✔ 离线核心资源已全部就绪') return DICT['set.offline.toastReady'].en;
  if (s === '⚠ Service Worker 尚未接管当前页面') return DICT['set.offline.toastUncontrolled'].en;
  if ((m = s.match(/^⚠ 仍有 (\d+) 项离线资源缺失，可联网后重试$/))) return `⚠ ${m[1]} offline assets still missing — retry when online`;
  if (/退回战前地图」.*恢复战前兵力与魔力/.test(s)) return 'Click [Return to Map] below to restore your pre-battle army & mana — or [Retry Battle] to fight again!';
  if (s === '已恢复手动指挥') return 'Manual command restored';
  const firstTip = DICT['bat.firstTip'];
  if (firstTip && s === firstTip.zh) return firstTip.en;
  const firstAttackTip = DICT['bat.firstAttackTip'];
  if (firstAttackTip && s === firstAttackTip.zh) return firstAttackTip.en;
  const fmtLvSuffix = (tail) => {
    if (!tail) return '';
    const lm = tail.match(/Lv\.(\d+)/i);
    if (!lm) return '';
    if (tail.includes('技能点')) return ` · Reached Lv.${lm[1]} (+1 Skill Pt)!`;
    return ` (Level ${lm[1]}!)`;
  };
  if ((m = s.match(/^首日双收\s*·\s*金矿\s*\+(\d+)\/天[，,]\s*明日预计\s*\+(\d+)\s*金$/))) return `Day 1 Double Haul! Gold Mine +${m[1]}/d (Tomorrow +${m[2]}g)`;
  if (s === '首日目标：击败金矿守卫，今日内带回金矿与宝箱！') return 'Day 1 Goal: Defeat the mine guard and claim both Gold Mine & Chest today!';
  if ((m = s.match(/^道路已打开\s*·\s*占领金矿\s*\(\+(\d+)\/天\)$/))) return `Path cleared · Capture Gold Mine (+${m[1]}/d)`;
  if ((m = s.match(/^胜利\s*·\s*(零战损|损失\s*(\d+)\s*兵)\s*·\s*\+(\d+)\s*金\s*·\s*\+(\d+)\s*经验(.*)$/))) return `Victory · ${m[2] ? `${m[2]} lost` : 'No losses'} · +${m[3]} Gold · +${m[4]} XP${fmtLvSuffix(m[5])}`;
  if ((m = s.match(/^胜利\s*·\s*\+(\d+)\s*金\s*·\s*\+(\d+)\s*经验(.*)$/))) return `Victory · +${m[1]} Gold · +${m[2]} XP${fmtLvSuffix(m[3])}`;
  if ((m = s.match(/^研读宝箱兵书[：:]\s*经验\s*\+(\d+)(.*)$/))) return `Tome of War: +${m[1]} XP${fmtLvSuffix(m[2])}`;
  if ((m = s.match(/^获得金币\s*\+(\d+)$/))) return `Collected +${m[1]} Gold`;
  if (s === '风车磨坊补给：+250 金币、+1 木材、+1 矿石') return 'Windmill supplied +250 Gold, +1 Wood, +1 Ore';
  if (s === '驿站马厩为你备好快马：今日移动力 +4！') return 'Waystation Stables provided fresh horses: +4 Move Points today!';
  if (s === '本周已在驿站马厩更换过骏马') return 'Fresh mounts already claimed at Stables this week';
  if ((m = s.match(/^风车磨坊赠予金币\s*\+(\d+)$/))) return `Windmill granted +${m[1]} Gold`;
  if ((m = s.match(/^风车磨坊赠予木材\s*\+(\d+)$/))) return `Windmill granted +${m[1]} Wood`;
  if ((m = s.match(/^风车磨坊赠予矿石\s*\+(\d+)$/))) return `Windmill granted +${m[1]} Ore`;
  if (s === '风车本周的物资已经领取过了') return 'Windmill supplies already collected this week';
  if (s === '登上瞭望高塔，周围大片战争迷雾被驱散！') return 'Ascended the Observatory — vast surrounding fog cleared!';
  if (s === '此瞭望高塔的视野已全部探索') return 'This Observatory view is already fully scouted';
  if (s.includes('拾取宝物【速度之靴】')) return 'Equipped Relic [Boots of Speed]: Daily Movement +3';
  if (s === '【议会大厅】建造完成！') return '[City Hall] construction complete!';
  if (s === '兵营升级完成！精锐禁卫军开放招募与进阶') return 'Barracks upgraded! Elite Guards unlocked for recruitment & promotion.';
  if (s === '施放【疾风行军】：当前英雄今日移动力 +5！') return 'Cast [Wind March]: +5 Move Points today!';
  if ((m = s.match(/^成长完成\s*·\s*(.+)$/))) {
    let body = m[1]
      .replace(/领悟寒冰之环[、,]\s*失明术/g, 'Learn Frost Ring & Blind')
      .replace(/领悟寒冰之环/g, 'Learn Frost Ring')
      .replace(/领悟失明术/g, 'Learn Blind')
      .replace(/森林消耗\s*2\s*→\s*1\.3/g, 'Forest Cost 2→1.3')
      .replace(/战神淬炼\s*\+(\d+)\s*攻/g, 'Warlord Temper +$1 ATK')
      .replace(/圣盾铁壁\s*\+(\d+)\s*防/g, 'Aegis Bastion +$1 DEF')
      .replace(/星泉启迪\s*\+(\d+)\s*魔力/g, 'Astral Wellspring +$1 Max MP');
    for (const [k, zh] of Object.entries(SKILL_ZH)) {
      if (SKILL_EN[k]?.name && body.includes(zh)) body = body.replaceAll(zh, SKILL_EN[k].name);
    }
    body = body
      .replace(/Ⅰ/g, ' I')
      .replace(/Ⅱ/g, ' II')
      .replace(/Ⅲ/g, ' III')
      .replace(/（/g, ' (')
      .replace(/）/g, ')')
      .replace(/、/g, ', ')
      .replace(/；/g, '; ');
    if (/[\u4e00-\u9fff]/.test(body)) {
      body = body.replace(/[\u4e00-\u9fff]+/g, 'Skill').replace(/\s+/g, ' ').trim();
    }
    return `Growth complete · ${body}`;
  }
  if ((m = s.match(/^🌙\s*趁夜突袭[：:]\s*明日成长\s*\+(\d+)\s*兵（战力\s*(\d+)→(\d+)[，,]\+(\d+)%）(\s*·\s*威胁升级)?$/))) return `🌙 Night Raid: Tomorrow +${m[1]} ${m[1] === '1' ? 'troop' : 'troops'} (Power ${m[2]}→${m[3]}, +${m[4]}%)${m[5] ? ' · Tier Up' : ''}`;
  if ((m = s.match(/^⏳\s*(\d+)\s*天后成长[：:]\s*\+(\d+)\s*兵（战力\s*(\d+)→(\d+)）(\s*·\s*威胁升级)?$/))) return `⏳ Grows in ${m[1]}d: +${m[2]} ${m[2] === '1' ? 'troop' : 'troops'} (Power ${m[3]}→${m[4]})${m[5] ? ' · Tier Up' : ''}`;
  if (s === '✔ 守军已达成长上限') return '✔ Garrison at growth cap';
  if (s === DICT['enemy.intent.engage'].zh) return DICT['enemy.intent.engage'].en;
  if (s === DICT['enemy.intent.hold'].zh) return DICT['enemy.intent.hold'].en;
  if ((m = s.match(/^⚠\s*边防警报[：:]\s*敌将【(.+?)】下回合可接战[!！]$/))) {
    return DICT['enemy.alert.engage'].en.replace('{name}', enemyNameLabel(m[1], 'Shadow Lord'));
  }
  if ((m = s.match(/^⚠\s*边防警报[：:]\s*敌将【(.+?)】已逼近我方防线[!！]$/))) {
    return DICT['enemy.alert.approach'].en.replace('{name}', enemyNameLabel(m[1], 'Shadow Lord'));
  }
  // Phase 19: 敌方英雄与 AI 压力可读性
  const mineZhToEn = (raw) => {
    const r = String(raw || '').trim();
    if (!r) return 'Mine';
    const zhMap = {
      '金矿': 'Gold Mine', '黄金矿': 'Gold Mine',
      '伐木场': 'Sawmill', '锯木厂': 'Sawmill',
      '矿石坑': 'Ore Pit', '矿石场': 'Ore Pit', '矿坑': 'Ore Pit', '铁矿': 'Ore Pit',
      '矿场': 'Mine',
    };
    if (zhMap[r]) return zhMap[r];
    if (MINE_EN[r]) return MINE_EN[r];
    if (!/[\u4e00-\u9fff]/.test(r)) return r;
    let o = r;
    for (const [zk, ev] of Object.entries(zhMap)) if (o.includes(zk)) o = o.replaceAll(zk, ev);
    return /[\u4e00-\u9fff]/.test(o) ? 'Mine' : o;
  };
  const unlockSuffixEn = (tail) => {
    if (!tail) return '';
    if (tail.includes('黑龙')) return DICT['enemy.castle.unlockDragon'].en;
    if (tail.includes('幽灵')) return DICT['enemy.castle.unlockGhost'].en;
    return '';
  };
  if (s === DICT['enemy.intent.standby'].zh) return DICT['enemy.intent.standby'].en;
  if (s === DICT['enemy.intent.patrol'].zh) return DICT['enemy.intent.patrol'].en;
  if ((m = s.match(/^⚔\s*追击中\s*·\s*约\s*(\d+)\s*回合接战$/))) return DICT['enemy.intent.chase'].en.replace('{n}', m[1]);
  if ((m = s.match(/^🛡\s*回防要塞\s*·\s*约\s*(\d+)\s*回合$/))) return DICT['enemy.intent.defend'].en.replace('{n}', m[1]);
  if ((m = s.match(/^⛏\s*下回合劫掠【(.+?)】$/))) return DICT['enemy.intent.raid1'].en.replace('{mine}', mineZhToEn(m[1]));
  if ((m = s.match(/^⛏\s*劫掠【(.+?)】\s*·\s*约\s*(\d+)\s*回合$/))) return DICT['enemy.intent.raidN'].en.replace('{mine}', mineZhToEn(m[1])).replace('{n}', m[2]);
  if (s === DICT['enemy.short.engage'].zh) return DICT['enemy.short.engage'].en;
  if (s === DICT['enemy.short.standby'].zh) return DICT['enemy.short.standby'].en;
  if (s === DICT['enemy.short.hold'].zh) return DICT['enemy.short.hold'].en;
  if (s === DICT['enemy.short.patrol'].zh) return DICT['enemy.short.patrol'].en;
  if ((m = s.match(/^追击\s*(\d+)\s*回合$/))) return DICT['enemy.short.chase'].en.replace('{n}', m[1]);
  if ((m = s.match(/^回防\s*(\d+)\s*回合$/))) return DICT['enemy.short.defend'].en.replace('{n}', m[1]);
  if ((m = s.match(/^下回合劫(.+)$/))) return DICT['enemy.short.raid1'].en.replace('{mine}', mineZhToEn(m[1]));
  if ((m = s.match(/^劫(.+?)\s+(\d+)\s*回合$/))) return DICT['enemy.short.raidN'].en.replace('{mine}', mineZhToEn(m[1])).replace('{n}', m[2]);
  if ((m = s.match(/^统帅\s*攻(\d+)\s*防(\d+)\s*·\s*魔(\d+)（会施法）$/))) {
    return DICT['enemy.cmd.line'].en.replace('{atk}', m[1]).replace('{def}', m[2]).replace('{mp}', m[3]);
  }
  if (s === DICT['enemy.exposure.title'].zh) return DICT['enemy.exposure.title'].en;
  if ((m = s.match(/^⚠\s*今日停驻此格[：:]\s*下回合将被【(.+?)】追上接战$/))) {
    return DICT['enemy.exposure.catch'].en.replace('{name}', enemyNameLabel(m[1], 'Shadow Lord'));
  }
  if ((m = s.match(/^⚠\s*今日停驻此格[：:]\s*将惊动【(.+?)】回防接战$/))) {
    return DICT['enemy.exposure.wake'].en.replace('{name}', enemyNameLabel(m[1], 'Shadow Lord'));
  }
  if ((m = s.match(/^⏳\s*明日破晓派援（第\s*(\d+)\s*天\s*·\s*预计战力\s*(\d+)）(\s*·\s*解锁(?:幽灵|黑龙))?$/))) {
    return DICT['enemy.castle.tomorrow'].en.replace('{day}', m[1]).replace('{pow}', m[2]) + unlockSuffixEn(m[3]);
  }
  if ((m = s.match(/^⏳\s*(\d+)\s*天后派援（第\s*(\d+)\s*天\s*·\s*预计战力\s*(\d+)）(\s*·\s*解锁(?:幽灵|黑龙))?$/))) {
    return DICT['enemy.castle.inDays'].en.replace('{days}', m[1]).replace('{day}', m[2]).replace('{pow}', m[3]) + unlockSuffixEn(m[4]);
  }
  if (s === DICT['enemy.castle.unlockGhost'].zh) return DICT['enemy.castle.unlockGhost'].en;
  if (s === DICT['enemy.castle.unlockDragon'].zh) return DICT['enemy.castle.unlockDragon'].en;
  if (s.trim() === DICT['enemy.castle.unlockGhost'].zh.trim()) return DICT['enemy.castle.unlockGhost'].en.trim();
  if (s.trim() === DICT['enemy.castle.unlockDragon'].zh.trim()) return DICT['enemy.castle.unlockDragon'].en.trim();
  if ((m = s.match(/^🛡\s*在场敌将已满\s*\((\d+)\/(\d+)\)\s*·\s*暂缓派援$/))) {
    return DICT['enemy.castle.atCap'].en.replace('{vis}', m[1]).replace('{max}', m[2]);
  }
  if ((m = s.match(/^⚠\s*边防警报[：:]\s*敌将【(.+?)】正突袭我方【(.+?)】[!！]$/))) {
    return DICT['enemy.alert.raid'].en.replace('{name}', enemyNameLabel(m[1], 'Shadow Lord')).replace('{mine}', mineZhToEn(m[2]));
  }
  if ((m = s.match(/^敌将[：:]\s*(.+?)\s*·\s*下回合接战$/))) return DICT['qt.enemy.engage'].en.replace('{name}', enemyNameLabel(m[1], 'Shadow Lord'));
  if ((m = s.match(/^护矿[：:]\s*(.+?)\s*·\s*下回合劫(.+)$/))) return DICT['qt.enemy.raid1'].en.replace('{name}', enemyNameLabel(m[1], 'Shadow Lord')).replace('{mine}', mineZhToEn(m[2]));
  if ((m = s.match(/^护矿[：:]\s*(.+?)\s*·\s*(\d+)\s*回合劫(.+)$/))) return DICT['qt.enemy.raidN'].en.replace('{name}', enemyNameLabel(m[1], 'Shadow Lord')).replace('{n}', m[2]).replace('{mine}', mineZhToEn(m[3]));
  if ((m = s.match(/^敌将[：:]\s*(.+?)\s*·\s*(\d+)\s*回合回防$/))) return DICT['qt.enemy.defend'].en.replace('{name}', enemyNameLabel(m[1], 'Shadow Lord')).replace('{n}', m[2]);
  if ((m = s.match(/^敌将[：:]\s*(.+?)\s*·\s*(\d+)\s*回合追击$/))) return DICT['qt.enemy.chase'].en.replace('{name}', enemyNameLabel(m[1], 'Shadow Lord')).replace('{n}', m[2]);
  if ((m = s.match(/^敌将[：:]\s*(.+?)\s*·\s*新援待命$/))) return DICT['qt.enemy.standby'].en.replace('{name}', enemyNameLabel(m[1], 'Shadow Lord'));
  if ((m = s.match(/^敌将[：:]\s*(.+?)\s*·\s*暂缓进攻$/))) return DICT['qt.enemy.hold'].en.replace('{name}', enemyNameLabel(m[1], 'Shadow Lord'));
  if ((m = s.match(/^敌将[：:]\s*(.+?)\s*·\s*巡逻中$/))) return DICT['qt.enemy.patrol'].en.replace('{name}', enemyNameLabel(m[1], 'Shadow Lord'));
  if ((m = s.match(/^拦截\s+(.+)$/))) return DICT['pa.intercept'].en.replace('{name}', enemyNameLabel(m[1], 'Shadow Lord'));
  if ((m = s.match(/^移动\s+([0-9.]+)\s*·\s*护住(.+)$/))) return DICT['pa.interceptRaidSub'].en.replace('{cost}', m[1]).replace('{mine}', mineZhToEn(m[2]));
  if ((m = s.match(/^立即接战\s*·\s*护住(.+)$/))) return DICT['pa.interceptRaidNow'].en.replace('{mine}', mineZhToEn(m[1]));
  if ((m = s.match(/^移动\s+([0-9.]+)\s*·\s*趁待命先手$/))) return DICT['pa.interceptStandbySub'].en.replace('{cost}', m[1]);
  if (s === DICT['pa.interceptStandbyNow'].zh) return DICT['pa.interceptStandbyNow'].en;
  if ((m = s.match(/^移动\s+([0-9.]+)\s*·\s*先手歼敌$/))) return DICT['pa.interceptSub'].en.replace('{cost}', m[1]);
  if (s === DICT['pa.interceptNow'].zh) return DICT['pa.interceptNow'].en;
  if (s === DICT['siege.hover.ready'].zh) return DICT['siege.hover.ready'].en;
  if ((m = s.match(/^⚔\s*距攻城参考线\s*(\d+)\s*·\s*箭塔与护城河$/))) return DICT['siege.hover.short'].en.replace('{n}', m[1]);
  if (s.includes('已锁定晴朗常昼光照')) return '☀ Clear Daytime Locked';
  if (s.includes('已恢复动态昼夜天时流转')) return '🌓 Dynamic Day/Night Cycle Restored';
  // 兜底：将常见中文词段替换，确保无生硬残留
  let out = s.replace(/\s*·\s*激活【([^】]+)】/g, (_, setZh) => {
    const rawSet = String(setZh || '').trim();
    const setEn = SET_NAME_ZH_EN[rawSet] || (/[\u4e00-\u9fff]/.test(rawSet) ? 'Artifact Set' : rawSet);
    return ` · Activated [${setEn}]`;
  });
  const pairs = [
    ['黑龙巢穴', 'Black Dragon Lair'], ['敌方城堡', 'Enemy Castle'], ['王国城堡', 'Royal Castle'],
    ['暗影领主', 'Shadow Lord'], ['暗影骑士', 'Shadow Knight'], ['暗影堡垒', 'Shadow Fortress'],
    ['金币', 'Gold'], ['木材', 'Wood'], ['矿石', 'Ore'], ['经验', 'XP'], ['魔力', 'MP'], ['移动力', 'Move'],
    ['攻击', 'ATK'], ['防御', 'DEF'], ['伤害', 'DMG'], ['生命', 'HP'], ['回合', 'Rd'], ['天', 'd'],
    ['战斗胜利！', 'Victory! '], ['战斗开始！', 'Battle Begins!'], ['遭遇敌人，战斗开始！', 'Enemies engaged — Battle Begins!'],
  ];
  for (const [zh, en] of pairs) if (out.includes(zh)) out = out.replaceAll(zh, en);
  for (const [zh, en] of Object.entries(BATTLE_TITLE_EN)) if (out.includes(zh)) out = out.replaceAll(zh, en);
  if (/[\u4e00-\u9fff]/.test(out)) return 'Imperial milestone recorded in the realm annals';
  return out;
}

/** Wave 25: 战斗日志专属英文翻译器（完整覆盖近战/远程/法术/器械/治疗/士气/系统条目，EN 严格 0 残留汉字） */
export function localizeBattleLogText(msg) {
  const s = String(msg ?? '').trim();
  if (currentLang !== 'en' || !s || !/[\u4e00-\u9fff]/.test(s)) return s;
  const u = name => {
    const raw = String(name || '').trim();
    if (BATTLE_TITLE_EN[raw]) return BATTLE_TITLE_EN[raw];
    let o = raw;
    for (const [zh, en] of Object.entries(BATTLE_TITLE_EN)) if (o.includes(zh)) o = o.replaceAll(zh, en);
    return /[\u4e00-\u9fff]/.test(o) ? 'Unit' : o;
  };
  let m;
  if ((m = s.match(/^[-—\s]*第\s*(\d+)\s*回合[-—\s]*$/))) return `— Round ${m[1]} —`;
  if ((m = s.match(/^(?:【(反击|连击)】)?(.+?)\s*(射击|攻击|反击)\s*(.+?)，造成\s*(\d+)\s*伤害(（幸运一击）)?(?:，击杀\s*(\d+))?$/))) {
    const pre = m[1] === '反击' ? '[Retal] ' : (m[1] === '连击' ? '[Double] ' : '');
    const verb = m[3] === '射击' ? 'shot' : (m[3] === '反击' ? 'counterattacked' : 'struck');
    const luck = m[6] ? ' (Lucky!)' : '';
    const k = m[7] ? `, slew ${m[7]}` : '';
    return `${pre}${u(m[2])} ${verb} ${u(m[4])} for ${m[5]} DMG${luck}${k}`;
  }
  if ((m = s.match(/^(.+?)\s*等待$/))) return `${u(m[1])} waits for a later turn`;
  if ((m = s.match(/^(.+?)\s*防御（防御力\s*\+(\d+)%）$/))) return `${u(m[1])} defends (+${m[2]}% DEF)`;
  if ((m = s.match(/^(.+?)\s*处于失明状态，跳过本回合行动$/))) return `${u(m[1])} is Blinded and skips its turn`;
  if ((m = s.match(/^(.+?)\s*士气高涨，再次行动！$/))) return `${u(m[1])} triggers High Morale and acts again!`;
  if (s.includes('英雄下令撤退')) return 'Hero ordered a tactical retreat (-25% forces)';
  if (s.includes('攻城投石车') && s.includes('缺口')) return '[Catapult] Breached the fortress wall — infantry can storm inside!';
  if (s.includes('攻城投石车')) return '[Catapult] Heavy boulder cracked the fortress wall!';
  if (s.includes('圣杯神殿') && (m = s.match(/\+(\d+)/))) return `✦ [Grail Shrine] Astral spring restores +${m[1]} MP!`;
  if (s.includes('炽天使光环')) return '✦ [Seraph Halo] Radiant light grants all allies 2 rds of Bless!';
  if (s.includes('圣光奇迹套装')) return '✦ [Divine Miracle Set] Grants all allies 2 rds of Stone Shield!';
  if ((m = s.match(/^【重型弩车】齐射命中\s*(.+?)，造成\s*(\d+)\s*伤害(?:，击杀\s*(\d+))?$/))) {
    return `[Ballista] Hit ${u(m[1])} for ${m[2]} DMG${m[3] ? `, slew ${m[3]}` : ''}`;
  }
  if ((m = s.match(/^【急救帐篷】治疗\s*(.+?)\s*\+(\d+)\s*HP(?:（复活\s*(\d+)）)?$/))) {
    return `[First Aid Tent] Healed ${u(m[1])} +${m[2]} HP${m[3] ? ` (Revived ${m[3]})` : ''}`;
  }
  if ((m = s.match(/^【(敌城箭塔|王国守城箭塔)】.+?命中\s*(.+?)，造成\s*(\d+)\s*伤害(?:，(?:击杀|阵亡)\s*(\d+))?$/))) {
    const src = m[1] === '敌城箭塔' ? 'Enemy Watchtower' : 'Royal Watchtower';
    return `[${src}] Hit ${u(m[2])} for ${m[3]} DMG${m[4] ? `, ${m[4]} fallen` : ''}`;
  }
  if ((m = s.match(/^【圣泉治愈符文】滋养\s*(.+?)\s*恢复\s*\+(\d+)\s*生命(?:（复活\s*(\d+)）)?/))) {
    return `[Healing Rune] Restored ${u(m[1])} +${m[2]} HP${m[3] ? ` (Revived ${m[3]})` : ''}`;
  }
  if ((m = s.match(/^【星界涌泉符文】共鸣[：:]\s*(.+?)\s*为英雄引导回复\s*\+(\d+)\s*魔力/))) {
    return `[Mana Rune] ${u(m[1])} channeled +${m[2]} MP to Hero!`;
  }
  if ((m = s.match(/^【圣殿天使 · 圣光复苏】治愈\s*(.+?)\s*\+(\d+)\s*生命(?:（复活\s*(\d+)）)?/))) {
    return `[Archangel · Holy Revival] Healed ${u(m[1])} +${m[2]} HP${m[3] ? ` (Revived ${m[3]})` : ''}`;
  }
  if ((m = s.match(/^✦\s*(我方|敌方)\s*(.+?)\s*占据【(.+?)】/))) {
    const rMap = { '烈焰战魂符文': 'Power Rune', '圣泉治愈符文': 'Healing Rune', '星界涌泉符文': 'Mana Rune' };
    return `✦ ${m[1] === '我方' ? 'Allied' : 'Enemy'} ${u(m[2])} claimed [${rMap[m[3]] || 'Battlefield Rune'}]!`;
  }
  if ((m = s.match(/^🌊\s*(.+?)\s*涉入敌城【护城河】.+?刺伤\s*(\d+)(?:（阵亡\s*(\d+)）)?/))) {
    return `🌊 ${u(m[1])} stepped into the Castle Moat for ${m[2]} spike DMG${m[3] ? ` (${m[3]} fallen)` : ''}!`;
  }
  if (s.includes('二阶段龙血狂怒')) return '🔥 Black Dragon Boss entered [Dragon Fury]: +1 SPD & 3 rds Bloodlust!';
  if ((m = s.match(/^【黑龙吐息】.+?命中背后\s*(.+?)，造成\s*(\d+)\s*伤害(?:，击杀\s*(\d+))?$/))) {
    return `[Dragon Breath] Scorched ${u(m[1])} behind for ${m[2]} DMG${m[3] ? `, slew ${m[3]}` : ''}`;
  }
  if (s.includes('英雄发动绝技【圣光号令】')) return 'Hero cast Ultimate [Holy Rally]: All allies heal 20% HP & gain 2 rds Bless!';
  if (s.includes('英雄发动绝技【星界涌流】')) return 'Hero cast Ultimate [Arcane Surge]: +10 MP & spellcast reset this round!';
  if (s.includes('英雄发动绝技【铁血冲锋】')) return 'Hero cast Ultimate [Iron Charge]: All allies +2 SPD & 2 rds Bloodlust!';
  if ((m = s.match(/^【穿云箭雨】命中\s*(.+?)\s*造成\s*(\d+)\s*物理伤害(?:，击杀\s*(\d+))?$/))) {
    return `[Arrow Rain] Hit ${u(m[1])} for ${m[2]} physical DMG${m[3] ? `, slew ${m[3]}` : ''}`;
  }
  if ((m = s.match(/^黑龙免疫了【(.+?)】/))) {
    const spZhEn = {
      '魔法神箭': 'Magic Arrow', '治疗术': 'Cure', '烈火火球': 'Fireball', '火球术': 'Fireball',
      '攻击加速': 'Haste', '减速': 'Slow', '减速术': 'Slow', '祝福': 'Bless', '石肤护盾': 'Stone Shield',
      '嗜血狂暴': 'Bloodlust', '失明术': 'Blind', '连环闪电': 'Chain Lightning', '寒冰之环': 'Frost Ring',
      '陨石风暴': 'Meteor Shower', '神圣复活': 'Resurrection', '天界祈祷': 'Prayer', '地狱火海': 'Inferno',
    };
    const spEn = spZhEn[m[1]] || m[1].replace(/[\u4e00-\u9fff]+/g, 'Spell');
    return `Black Dragon is Magic Immune to [${spEn}]!`;
  }
  if (s.includes('亡灵部队免疫【失明术】')) return 'Undead stack is immune to [Blind]!';
  if ((m = s.match(/^英雄施放【魔法神箭】，(.+?)\s*受到\s*(\d+)\s*伤害(?:，击杀\s*(\d+))?$/))) {
    return `Hero cast [Magic Arrow] on ${u(m[1])} for ${m[2]} DMG${m[3] ? `, slew ${m[3]}` : ''}`;
  }
  if ((m = s.match(/^英雄施放【治疗术】，(.+?)\s*恢复\s*(\d+)\s*生命(?:，复活\s*(\d+))?$/))) {
    return `Hero cast [Cure] on ${u(m[1])} (+${m[2]} HP${m[3] ? `, revived ${m[3]}` : ''})`;
  }
  if ((m = s.match(/^英雄施放【烈火火球】，(\d+)\s*支部队各受到\s*(\d+)\s*伤害$/))) {
    return `Hero cast [Fireball] hitting ${m[1]} stack(s) for ${m[2]} DMG each`;
  }
  if ((m = s.match(/^英雄施放【攻击加速】，(.+?)\s*速度\s*\+3$/))) return `Hero cast [Haste] on ${u(m[1])} (+3 SPD)`;
  if ((m = s.match(/^英雄施放【减速】，(.+?)\s*速度减半$/))) return `Hero cast [Slow] on ${u(m[1])} (SPD halved)`;
  if ((m = s.match(/^英雄施放【祝福】，(.+?)\s*将造成最大伤害$/))) return `Hero cast [Bless] on ${u(m[1])} (Max DMG +20%)`;
  if ((m = s.match(/^英雄施放【石肤护盾】，(.+?)\s*受到近战伤害\s*-30%$/))) return `Hero cast [Stone Shield] on ${u(m[1])} (-30% melee DMG)`;
  if ((m = s.match(/^英雄施放【嗜血狂暴】，(.+?)\s*攻击\s*\+4/))) return `Hero cast [Bloodlust] on ${u(m[1])} (+4 ATK, +15% melee)`;
  if ((m = s.match(/^英雄施放【失明术】，(.+?)\s*暂时无法行动$/))) return `Hero cast [Blind] on ${u(m[1])} (2 rds)`;
  if ((m = s.match(/^英雄施放【寒冰之环】，冻结外环\s*(\d+)\s*支部队各受\s*(\d+)\s*伤害/))) {
    return `Hero cast [Frost Ring] freezing ${m[1]} stack(s) for ${m[2]} DMG + Slow`;
  }
  if ((m = s.match(/^英雄召唤【陨石风暴】！轰击\s*(\d+)\s*支部队各造成\s*(\d+)/))) {
    return `Hero summoned [Meteor Shower] hitting ${m[1]} stack(s) for ${m[2]} DMG!`;
  }
  if ((m = s.match(/^英雄施放【神圣复活】，(.+?)\s*恢复\s*(\d+)\s*生命(?:并复活\s*(\d+))?/))) {
    return `Hero cast [Resurrection] on ${u(m[1])} (+${m[2]} HP${m[3] ? `, revived ${m[3]}` : ''})!`;
  }
  if ((m = s.match(/^英雄施放【天界祈祷】：全军\s*(\d+)\s*支部队/))) {
    return `Hero cast [Prayer] blessing all ${m[1]} allied stacks (+2 SPD/ATK/DEF)!`;
  }
  if ((m = s.match(/^英雄召唤【地狱火海】！.+?吞没\s*(\d+)\s*支敌军各造成\s*(\d+)/))) {
    return `Hero summoned [Inferno] engulfing ${m[1]} enemy stack(s) for ${m[2]} Fire DMG!`;
  }
  if ((m = s.match(/^【连环闪电】第(\d+)击命中\s*(.+?)，(\d+)\s*伤害(?:，击杀\s*(\d+))?$/))) {
    return `[Chain Lightning] Arc #${m[1]} hit ${u(m[2])} for ${m[3]} DMG${m[4] ? `, slew ${m[4]}` : ''}`;
  }
  if ((m = s.match(/^敌方英雄施放【暗影治愈】，为\s*(.+?)\s*恢复\s*(\d+)/))) return `Enemy Lord cast [Dark Cure] on ${u(m[1])} (+${m[2]} HP)!`;
  if ((m = s.match(/^敌方英雄施放【暗影火球】，轰击我方\s*(\d+)\s*支部队各受\s*(\d+)\s*伤害(?:，阵亡\s*(\d+))?/))) {
    return `Enemy Lord cast [Dark Fireball] hitting ${m[1]} stack(s) for ${m[2]} DMG${m[3] ? ` (${m[3]} fallen)` : ''}`;
  }
  if ((m = s.match(/^敌方英雄施放【暗影减速】，(.+?)\s*速度减半/))) return `Enemy Lord cast [Dark Slow] on ${u(m[1])} (3 rds)!`;
  if ((m = s.match(/^敌方英雄对\s*(.+?)\s*施放【暗影嗜血】/))) return `Enemy Lord cast [Dark Bloodlust] on ${u(m[1])}!`;
  if ((m = s.match(/^敌方英雄施放【暗影神箭】，(.+?)\s*受到\s*(\d+)\s*伤害(?:，阵亡\s*(\d+))?/))) {
    return `Enemy Lord cast [Dark Bolt] on ${u(m[1])} for ${m[2]} DMG${m[3] ? ` (${m[3]} fallen)` : ''}`;
  }
  // Safe zero-CJK fallback for any custom combat log string
  let out = s;
  for (const [zh, en] of Object.entries(BATTLE_TITLE_EN)) if (out.includes(zh)) out = out.replaceAll(zh, en);
  if (/[\u4e00-\u9fff]/.test(out)) out = out.replace(/[\u4e00-\u9fff]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Battle event recorded';
  return out;
}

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
  if (currentLang !== 'en' && LANDMARK_DESC_ZH[id]) return LANDMARK_DESC_ZH[id];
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
export function traitDesc(id, fallback = '') {
  if (currentLang === 'en') return TRAIT_DESC_EN[id] || TRAIT_EN[id] || fallback || id;
  return fallback || id;
}
export function battleStatusInfo(key) {
  const tbl = currentLang === 'en' ? BATTLE_STATUS_EN : BATTLE_STATUS_ZH;
  return tbl[key] || { name: key, desc: '' };
}
export function heroClassCodexInfo(hc) {
  if (!hc) return { name: '', title: '', specialty: '', ultName: '', ultDesc: '' };
  if (currentLang === 'en') {
    const row = HERO_CLASS_CODEX_EN[hc.id] || {};
    return {
      name: heroShortName(hc),
      title: row.title || hc.title || '',
      specialty: row.specialty || hc.specialty || '',
      ultName: row.ultName || hc.ultimate?.name || '',
      ultDesc: row.ultDesc || hc.ultimate?.desc || '',
    };
  }
  return {
    name: hc.name || '',
    title: hc.title || '',
    specialty: hc.specialty || '',
    ultName: hc.ultimate?.name || '',
    ultDesc: hc.ultimate?.desc || '',
  };
}
export function tavernHeroCodexInfo(th) {
  if (!th) return { name: '', role: '', specialty: '' };
  if (currentLang === 'en') {
    const row = TAVERN_HERO_EN[th.id] || {};
    return {
      name: `${heroShortName(th)}${row.role ? ` · ${row.role}` : ''}`,
      role: row.role || '',
      specialty: row.specialty || '',
    };
  }
  return { name: th.name || '', role: '', specialty: th.specialty || '' };
}
export function campaignChapterInfo(ch) {
  if (!ch) return { title: '', subtitle: '', lore: '', goal: '', rewardTip: '' };
  if (currentLang === 'en') {
    const row = CAMPAIGN_CHAPTER_EN[ch.chapter];
    if (row) return row;
  }
  return {
    title: ch.title || '',
    subtitle: ch.subtitle || '',
    lore: ch.lore || '',
    goal: ch.goal || '',
    rewardTip: ch.rewardTip || '',
  };
}
export function campaignBonusInfo(b) {
  if (!b) return { title: '', desc: '' };
  if (currentLang === 'en') {
    const row = CAMPAIGN_BONUS_EN[b.id];
    if (row) return row;
  }
  return { title: b.title || '', desc: b.desc || '' };
}

const ACHIEVEMENT_EN = {
  first_blood:       { name: 'First Blood',          desc: 'Win your very first tactical battle.' },
  flawless:          { name: 'Flawless Tactician',   desc: 'Win a battle without losing a single soldier.' },
  dragon_slayer:     { name: 'Dragonslayer Legend',  desc: 'Conquer the Black Dragon Lair to win a campaign.' },
  speedrunner:       { name: 'Blitz Marshal',        desc: 'Achieve campaign victory within 12 days.' },
  hard_victor:       { name: 'Iron Conqueror',       desc: 'Complete a campaign on Hard difficulty.' },
  castle_destroy:    { name: 'Citadel Breaker',      desc: 'Storm and capture an enemy fortress.' },
  architect:         { name: 'Imperial Architect',   desc: 'Construct a City Hall or Royal Capitol in a match.' },
  archmage_tower:    { name: 'Arcane Pinnacle',      desc: 'Upgrade the Mage Guild to Tier III.' },
  elite_army:        { name: 'Royal Guard',          desc: 'Upgrade the Barracks and recruit elite units.' },
  two_heroes:        { name: 'Two-Front Command',    desc: 'Recruit a second commander at the Tavern.' },
  grail_hunter:      { name: 'Grail Seeker',         desc: 'Study all 3 Obelisks and unearth the Legendary Grail.' },
  treasure_lord:     { name: 'Relic Collector',      desc: 'Acquire 4 or more artifacts in a single campaign.' },
  set_master:        { name: 'Set Awakening',        desc: 'Activate any Legendary Artifact Set resonance.' },
  mine_baron:        { name: 'Resource Baron',       desc: 'Control a Sawmill, Ore Pit, and Gold Mine simultaneously.' },
  spell_master:      { name: 'Grand Spellcaster',    desc: 'Cast 10 or more spells across tactical battles.' },
  killer_500:        { name: 'Veteran Commander',    desc: 'Slay 500 enemy creatures across your career.' },
  explorer:          { name: 'Master Explorer',      desc: 'Visit 5 or more World Landmarks in one campaign.' },
  war_engineer:      { name: 'Siege Engineer',       desc: 'Purchase a War Machine at the Royal Blacksmith.' },
  lucky_strike:      { name: "Fortune's Chosen",     desc: 'Trigger a double-damage Lucky Strike in battle.' },
  twin_victory:      { name: 'Realm Sovereign',      desc: 'Win in Twin Crowns or Ashen Crusade.' },
  campaign_trilogy:  { name: 'Age of Thrones Hero',  desc: 'Clear all 3 chapters of the Age of Thrones Trilogy.' },
  arena_champion:    { name: 'Tower Conqueror',      desc: 'Breach Floor 5 (Shadow Prince Citadel) in Arena Tower.' },
  relic_forger:      { name: 'Master Forgemaster',   desc: 'Forge a high-tier artifact at the Blacksmith Forge.' },
  portal_walker:     { name: 'Astral Voyager',       desc: 'Cross the realm via Astral Portal or Town Portal.' },
  utopia_raider:     { name: 'Utopia Raider',        desc: 'Raid the Ancient Dragon Utopia and claim its hoard.' },
  cartographer:      { name: 'Royal Cartographer',   desc: 'Discover all 5 continental realms in a single campaign.' },
  arena_ascended:    { name: 'Hardcore Ascendant',   desc: 'Clear Floor 5 of Arena Tower with Hardcore Pact active.' },
  spell_archmaster:  { name: 'Elemental Archmage',   desc: 'Cast any Tier-3 ultimate spell or Dimension Door.' },
  dragon_archangel:  { name: 'Celestial Arbiter',    desc: 'Lead Tier-6 Archangels into battle against the Black Dragon.' },
  emperor_rich:      { name: 'Imperial Magnate',     desc: 'Amass 10,000+ Gold or build the Royal Capitol.' },
  lighthouse_keeper: { name: 'Starlight Keeper',     desc: 'Light the Starlight Lighthouse for permanent +1 max Move.' },
  mana_overlord:     { name: 'Overcharged Arcanist', desc: 'Tap the Astral Mana Vortex to double hero Mana.' },
  sharpshooter_set:  { name: 'Windborne Marksman',   desc: "Activate the Marksman's Wind Set for zero ranged penalty." },
  skirmish_victor:   { name: 'Skirmish Grandmaster', desc: 'Win any battle in Custom Tactical Skirmish.' },
  rally_commander:   { name: 'Banner Marshal',       desc: 'Rally troops at a Rally Flag or resume a multi-day route.' },
  arena_wave10:      { name: 'Eternal Throne Lord',  desc: 'Conquer Floor 10 (Eternal Throne) in Endless Arena Tower.' },
};

export function achievementName(id, fallback = '') {
  if (currentLang === 'en' && ACHIEVEMENT_EN[id]?.name) return ACHIEVEMENT_EN[id].name;
  return fallback || id;
}
export function achievementDesc(id, fallback = '') {
  if (currentLang === 'en' && ACHIEVEMENT_EN[id]?.desc) return ACHIEVEMENT_EN[id].desc;
  return fallback || '';
}

const PICKUP_ZH = { gold: '金币', wood: '木材', ore: '矿石', chest: '宝箱' };
const PICKUP_EN = { gold: 'Gold', wood: 'Wood', ore: 'Ore', chest: 'Chest' };
const MINE_ZH = { sawmill: '伐木场', ore_pit: '矿石坑', gold_mine: '黄金矿', ore: '矿石坑', gold: '金矿' };
const LANDMARK_ZH = {
  windmill: '风车磨坊', well: '魔法水井', stables: '驿站马厩', arena: '皇家角斗场',
  tower: '瞭望高塔', shrine: '秘法圣殿', witch_hut: '隐士小屋', obelisk: '远古方尖碑',
  dwelling_griffin: '狮鹫崖巢', dwelling_archer: '林间箭塔', dwelling_swordsman: '骑士修道院',
  mercenary_camp: '暗影佣兵营地', portal_a: '星界传送门·南', portal_b: '星界传送门·北',
  vault: '远古失落宝库', university: '帝国魔法学院', dragon_utopia: '上古龙之圣殿',
  seer_hut: '先知任务神龛', library: '启蒙图书馆', rally_flag: '战旗集会坛',
  lighthouse: '星辰灯塔', mana_vortex: '星界魔力漩涡', grail_site: '★ 传说圣杯 ★',
};
const UNIT_ZH = {
  pikeman: '枪兵', pikeman2: '精锐枪兵', archer: '弓箭手', archer2: '神射手',
  griffin: '狮鹫', griffin2: '皇家狮鹫', swordsman: '剑士', swordsman2: '十字军',
  champion: '骑士', champion2: '精英骑士', angel: '圣殿天使',
  wolf: '恶狼', skeleton: '骷髅兵', orc: '兽人', ghost: '幽灵', dragon: '黑龙',
};

/** Wave 26: 大地图 3D 浮标多语言标签（严格中/英双语零残留汉字，支持运行中实时热切换） */
export function worldObjectLabel(obj) {
  if (!obj) return '';
  const en = currentLang === 'en';
  const d = obj.data || {};
  if (obj.kind === 'castle') {
    if (en) return d.captured ? 'Liberated Bastion' : 'Royal Castle';
    return d.name || (d.captured ? '光复 · 暗影要塞' : '王国城堡');
  }
  if (obj.kind === 'enemyCastle') {
    return en ? enemyNameLabel(d.name, 'Enemy Castle') : (d.name || '敌方城堡');
  }
  if (obj.kind === 'mine') {
    const base = mineName(d.mine, MINE_ZH[d.mine] || '矿场');
    return d.owned ? (en ? `${base} ✓` : `${base} (已占)`) : base;
  }
  if (obj.kind === 'pickup') {
    return en ? (PICKUP_EN[d.res] || 'Treasure') : (PICKUP_ZH[d.res] || '宝箱');
  }
  if (obj.kind === 'artifact') {
    return artifactName(d.art, d.name || (en ? 'Relic' : '宝物'));
  }
  if (obj.kind === 'landmark') {
    if (d.landmark === 'grail_site') return en ? '★ Legendary Grail ★' : '★ 传说圣杯 ★';
    const base = landmarkName(d.landmark, LANDMARK_ZH[d.landmark] || (en ? 'Landmark' : '奇观'));
    const done = !!(d.visited || d.cleared || d.claimed);
    return done ? `✓ ${base}` : base;
  }
  if (obj.kind === 'monster') {
    if (d.boss) return en ? 'Black Dragon Lair' : (d.name || '黑龙巢穴');
    const stacks = Array.isArray(d.stacks) ? d.stacks : [];
    const mainType = stacks[0]?.type || 'wolf';
    const total = stacks.reduce((s, st) => s + (st.count || 0), 0);
    const uLbl = unitName(mainType, UNIT_ZH[mainType] || mainType);
    return en ? `${uLbl} ×${total}` : (d.name || `${uLbl} x${total}`);
  }
  return '';
}

export function enemyHeroWorldLabel(eh) {
  if (!eh) return '';
  const en = currentLang === 'en';
  const rawName = eh.data?.name || eh.name || '暗影领主';
  const army = eh.data?.army || eh.army || [];
  const total = army.reduce((s, a) => s + (a.count || 0), 0);
  return en
    ? `${enemyNameLabel(rawName, 'Shadow Lord')}\nForces ${total}`
    : `${rawName}\n兵力 ${total}`;
}

const ARENA_DAILY_MOD_EN = {
  mana_surge:        { name: 'Arcane Tide',       desc: 'Hero Max MP +10 and Spell Cost -1 — unleash nonstop high-tier spells!' },
  swift_wind:        { name: 'Gale Vanguard',     desc: 'Allied stacks gain +2 SPD & +10% Luck — seize runes on Turn 1!' },
  titan_clash:       { name: 'Titan Clash',       desc: 'Both armies deploy +35% larger legions for massive epic clashes!' },
  holy_aegis:        { name: 'Sacred Aegis',      desc: 'Allies begin every fight with 2 rds of Stone Shield (post-battle revival 18%).' },
  glass_cannon:      { name: 'Blazing Fury',      desc: 'All combat and spell damage +25% for both sides — blistering high-stakes tactics!' },
  marksman_blessing: { name: 'Marksman Sanctum',  desc: 'Allied ranged units deal +20% DMG with unlimited ammo!' },
  vanguard_glory:    { name: 'Glorious Vanguard', desc: 'Allies start every fight with 2 rds of Bless and +12% Lucky Strike chance!' },
};
export function arenaDailyModInfo(mod) {
  if (!mod) return { name: '', desc: '' };
  if (currentLang === 'en' && ARENA_DAILY_MOD_EN[mod.id]) return ARENA_DAILY_MOD_EN[mod.id];
  return { name: mod.name || '', desc: mod.desc || '' };
}

const ARENA_WAVE_TITLE_EN = {
  1:  'Floor 1 · Border Undead Outpost',
  2:  'Floor 2 · Emerald Wolf Pack',
  3:  'Floor 3 · Badlands Orc Warband',
  4:  'Floor 4 · Shadow Wraith Host',
  5:  'Floor 5 · Shadow Prince Citadel (Boss Siege)',
  6:  'Floor 6 · Iron Templar Cavalry',
  7:  'Floor 7 · Twin Molten Dragons (Legendary Boss)',
  8:  'Floor 8 · Celestial Mirror Sanctum',
  9:  'Floor 9 · Ashen Tri-Dragon Cataclysm',
  10: 'Floor 10 · Eternal Throne Finale (Apex Siege)',
};
export function arenaWaveTitle(wave) {
  if (!wave) return '';
  if (currentLang !== 'en') return wave.title || `第 ${wave.wave} 层`;
  const hc = String(wave.title || '').includes('狂暴') ? ' · 🔥Hardcore' : '';
  if (ARENA_WAVE_TITLE_EN[wave.wave]) return ARENA_WAVE_TITLE_EN[wave.wave] + hc;
  const sub = wave.isSiege ? 'Mythic Citadel Siege' : (wave.isBoss ? 'Mythic Dragon Council' : 'Abyssal Vanguard Legion');
  return `Floor ${wave.wave} · ${sub}${hc}`;
}

const ARENA_TROOP_LABEL_EN = {
  angel: 'Celestial Descent',
  champion2: 'Paladin Vanguard',
  griffin2: 'Royal Griffin Wing',
  archer2: 'Marksman Regiment',
  swordsman2: 'Crusader Order',
  griffin: 'Griffin Assault Wing',
  swordsman: 'Heavy Swordsman Phalanx',
  pikeman2: 'Royal Halberdier Guard',
  champion: 'Royal Cavalry Charge',
};
export function arenaDraftChoiceInfo(ch) {
  if (!ch) return { badge: '', title: '', desc: '', completesSet: null, setHint: null };
  if (currentLang !== 'en') {
    return {
      badge: ch.badge || '',
      title: ch.title || '',
      desc: ch.desc || '',
      completesSet: ch.completesSet || null,
      setHint: ch.setHint || null,
    };
  }
  const mapSet = s => s ? { id: s.id, name: artifactSetName(s.id, s.name), desc: artifactSetDesc(s.id, s.desc) } : null;
  if (ch.id === 'troop') {
    const uDisp = unitName(ch.unitType, ch.unitType);
    const lbl = ARENA_TROOP_LABEL_EN[ch.unitType] || 'Elite Reinforcements';
    return {
      badge: 'Troop Reinforce',
      title: `${lbl} (${uDisp} ×${ch.unitCount})`,
      desc: `Immediately adds ${ch.unitCount} [${uDisp}] to your expedition army to bolster frontline power!`,
      completesSet: null,
      setHint: null,
    };
  }
  if (ch.id === 'artifact' && ch.artifactKey) {
    const aName = artifactName(ch.artifactKey, ch.artifactKey);
    const aDesc = artifactDesc(ch.artifactKey, '');
    return {
      badge: ch.completesSet ? '★ Completes Set' : 'Vault Relic',
      title: `Claim Relic [${aName}]`,
      desc: `${aDesc} (Equipped immediately for upcoming floors!)`,
      completesSet: mapSet(ch.completesSet),
      setHint: mapSet(ch.setHint),
    };
  }
  if (ch.id === 'stats') {
    return {
      badge: 'Divine Grace',
      title: 'Sovereign Radiance (All Stats Up)',
      desc: 'Hero gains ATK +2, DEF +2, and Max MP +6 to amplify the entire legion!',
      completesSet: null,
      setHint: null,
    };
  }
  if (ch.id === 'talent_breakthrough') {
    const sk = ch.skillKey || 'offense';
    const lvM = String(ch.title || '').match(/Lv\.(\d+)/);
    const nextLv = lvM ? lvM[1] : '2';
    const isMax = String(ch.desc || '').includes('宗师特技');
    const sName = skillName(sk, sk);
    const sDesc = skillDesc(sk, '');
    const pTitle = skillPerkTitle(sk, '');
    const pDesc = skillPerkDesc(sk, '');
    const baseDesc = (isMax && pTitle) ? `★ Unlocks Grandmaster [${pTitle}]: ${pDesc}!` : (sDesc && !/[.!?]$/.test(sDesc) ? `${sDesc}.` : sDesc);
    return {
      badge: 'Milestone Perk',
      title: `Breakthrough [${sName} Lv.${nextLv}]`,
      desc: `${baseDesc} Also restores +20% fallen troops & full Mana!`,
      completesSet: null,
      setHint: null,
    };
  }
  if (ch.id === 'revive_buff') {
    return {
      badge: 'Sanctuary Rest',
      title: 'Battlefield Revival & Martial Growth',
      desc: 'Restores +25% fallen troops across all stacks, grants ATK +1 & DEF +1, and refills Mana to full!',
      completesSet: null,
      setHint: null,
    };
  }
  if (ch.id === 'arcane_mastery') {
    return {
      badge: 'Arcane Blessing',
      title: 'Grand Mage Guild & Mana Surge',
      desc: 'Unlocks all Tier-3 ultimate spells (Resurrection / Prayer / Inferno / Meteor), Max MP +6, plus +1 Offense or Sorcery!',
      completesSet: null,
      setHint: null,
    };
  }
  return {
    badge: 'Tower Blessing',
    title: 'Commander Enhancement',
    desc: 'Strengthens your commander and expedition legion for the next floor.',
    completesSet: mapSet(ch.completesSet),
    setHint: mapSet(ch.setHint),
  };
}

const BATTLE_TITLE_EN = {
  '枪兵': 'Pikemen', '精锐枪兵': 'Halberdiers', '弓箭手': 'Archers', '神射手': 'Marksmen',
  '狮鹫': 'Griffins', '皇家狮鹫': 'Royal Griffins', '剑士': 'Swordsmen', '十字军': 'Crusaders',
  '骑士': 'Champions', '精英骑士': 'Paladins', '圣殿天使': 'Archangels',
  '恶狼': 'Dire Wolves', '狼群': 'Dire Wolves', '荒原狼群': 'Dire Wolf Pack', '骷髅兵': 'Skeletons', '兽人': 'Orcs',
  '幽灵': 'Wraiths', '黑龙': 'Black Dragon', '黑龙巢穴': 'Black Dragon Lair',
  '暗影堡垒': 'Shadow Fortress', '暗黑堡垒': 'Shadow Fortress', '暗影领主': 'Shadow Lord', '暗影骑士': 'Shadow Knight',
  '暗影亲王要塞': 'Shadow Prince Fortress', '双王堡垒': 'Twin-Crown Citadel', '北方暗影要塞': 'Northern Shadow Fortress',
  '远古宝库守护军团': 'Ancient Vault Guardians', '守殿龙群': 'Elder Dragon Guard',
  '亡灵军团': 'Undead Legion', '荒原兽人': 'Wasteland Orcs',
  '远古失落宝库': 'Ancient Lost Vault', '上古龙之圣殿': 'Ancient Dragon Utopia',
  '烈焰战魂符文': 'Blazing Fury Rune', '圣泉治愈符文': 'Sacred Spring Rune', '星界涌泉符文': 'Astral Mana Rune',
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
  const shM = s.match(/重盾(?:抗箭)?-(\d+)%/);
  if (shM) return `Arrow Shield -${shM[1]}%`;
  if (s.includes('天界裁决')) return 'Celestial Smite +25%';
  if (s.includes('石肤')) return 'Stone Shield -30%';
  if (s.includes('双重连射')) return 'Double Shot ×2';
  if (s.includes('十字连斩')) return 'Double Strike ×2';
  if (s.includes('迅猛撕咬')) return 'Feral Bite ×1.6';
  if (s.includes('枪阵防御') || s.includes('反骑枪阵')) return 'Pike Brace +20% DEF';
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
  if (s.includes('城墙')) return 'Siege Wall Cover';
  if (s.includes('远距')) return 'Long Range -50%';
  return s;
}

// Wave 34: 三部曲战役中期急电 (6/6) + 王国破晓奇遇 (25/25) 完整英文沉浸译本（零 CJK、零兜底 Toast）
const KINGDOM_EVENT_EN = {
  // ---- 6 Campaign Trilogy Mid-Chapter Dispatches ----
  ch1_d4: {
    title: '[Ch. I Dispatch] Fires on the Emerald Frontier',
    desc: 'Riders gallop in at dusk: Shadow raiders harass the Emerald borderlands while southern miners unearth a rich vein. Choose today\'s priority!',
    choices: [
      { label: 'Rally Border Militia (Halberdier ×8 + 500 XP)', costText: '✦ Free Decree', desc: 'Immediately reinforce your frontline infantry ranks', outcome: 'Border militia swore fealty: Halberdier ×8 joined your army and Hero gained +500 XP!' },
      { label: 'Excavate Emerald Vein (+1,200 Gold, +6 Wood, +6 Ore)', costText: '✦ Free Decree', desc: 'Accelerate City Hall and core town construction', outcome: 'Ancient vein mined: Treasury +1,200 Gold, +6 Wood, +6 Ore!' },
    ],
  },
  ch1_d9: {
    title: '[Ch. I Envoy] Blessing of the Radiant Cathedral',
    desc: 'An envoy from the Royal Archbishop arrives praising your Emerald campaign and offers one of two imperial boons:',
    choices: [
      { label: 'Receive Royal Griffin Wing (Royal Griffin ×3 + Full MP)', costText: '✦ Free Decree', desc: 'Flying shock troops ideal for vaulting siege walls', outcome: 'Royal Griffin ×3 swooped into your ranks and Hero Mana was fully restored!' },
      { label: 'Activate Astral Astrolabe (Reveal Boss & Castles + 300 XP)', costText: '✦ Free Decree', desc: 'Pinpoint enemy strongholds and the Dragon Lair', outcome: 'Astral astrolabe revealed enemy castles and the Black Dragon Lair (+300 XP)!' },
    ],
  },
  ch2_d4: {
    title: '[Ch. II Dispatch] Intercepted Twin-Crown Couriers',
    desc: 'Outriders in the highland pass intercepted encrypted orders and a supply convoy moving between the two Shadow Princes!',
    choices: [
      { label: 'Decipher Siege Plans (Reveal Castles & Lair + 5 Move)', costText: '✦ Free Decree', desc: 'Seize two-front initiative across the highlands', outcome: 'Deciphered Shadow plans: castles and Dragon Lair revealed, +5 Move today!' },
      { label: 'Raid Shadow Convoy (+1,800 Gold, +8 Ore)', costText: '✦ Free Decree', desc: 'Fund Tavern lieutenants and Blacksmith war machines', outcome: 'Captured enemy supply wagons: +1,800 Gold & +8 Ore!' },
    ],
  },
  ch2_d9: {
    title: '[Ch. II Reunion] Emerald Veterans March North',
    desc: 'Hearing of your twin-front struggle, veteran bowmen from your Chapter I campaign crossed the highlands to stand beside you!',
    choices: [
      { label: 'Muster Marksmen Regiment (Marksman ×10)', costText: '✦ Free Decree', desc: 'Double-shot ranged volleys overwhelm enemy lines', outcome: 'Emerald veterans took up bows: Marksman ×10 joined your army!' },
      { label: 'Grand Parade & Honors (Permanent ATK+1, DEF+1 + 400 XP)', costText: '✦ Free Decree', desc: 'Hero stat gains carry forward into the Finale', outcome: 'Army morale soared: permanent ATK +1, DEF +1, and +400 XP!' },
    ],
  },
  ch3_d4: {
    title: '[Finale Dispatch] Ashen Outpost Dilemma',
    desc: 'Scorching ash sweeps the volcanic frontier as the Black Dragon host closes in. Smiths and scouts present two urgent plans:',
    choices: [
      { label: 'Forge Volcanic Dragon Relic (Random Rare/Epic Relic)', costText: '✦ Free Decree', desc: 'Rapidly complete a Legendary Artifact Set', outcome: 'Ashen forge completed a legendary relic!' },
      { label: 'Astral Forced March (+6 Move today & +3 Max MP)', costText: '✦ Free Decree', desc: 'Capture key mines and shrines before dragon reinforcements', outcome: 'Astral winds surged: +6 Move today and permanent Max MP +3!' },
    ],
  },
  ch3_d9: {
    title: '[Finale Clarion] Final Reckoning of the Throne',
    desc: 'The Imperial Senate and Templar Order commit their last reserves to the volcanic front—all eyes turn toward the Molten Throne!',
    choices: [
      { label: 'Lead Templar Charge (Paladin ×4 + Hero ATK +2)', costText: '✦ Free Decree', desc: 'Elite heavy cavalry to shatter the dragon vanguard', outcome: 'Templar Knights charged in: Paladin ×4 joined and Hero ATK +2!' },
      { label: 'Unleash Imperial Mana Surge (Max MP+6, Full MP & +2,500g)', costText: '✦ Free Decree', desc: 'Chain Tier-3 spells and fund final castle reinforcements', outcome: 'Imperial Wellspring erupted: Max MP +6, Full MP & +2,500 Gold!' },
    ],
  },
  // ---- 25 Dawn Kingdom Events ----
  wandering_merchant: {
    title: 'Mysterious Astral Peddler',
    desc: 'A star-cloaked traveler visits your camp offering a dusty legendary relic at a generous price.',
    choices: [
      { label: 'Purchase Legendary Relic', costText: 'Cost 1,200 Gold', desc: 'Receive and equip a random unowned Rare/Epic relic immediately', outcome: 'Purchased a legendary relic from the Astral Peddler!' },
      { label: 'Exchange Travel Lore', costText: 'Free', desc: 'Hero gains +180 XP and fully restores Mana', outcome: 'Exchanged lore till dawn: +180 XP and Mana fully restored!' },
    ],
  },
  dwarf_smith: {
    title: 'Wandering Dwarven Master Smith',
    desc: 'A veteran dwarven smith stops by camp, offering to reforge your army\'s blades or share deep-mining secrets.',
    choices: [
      { label: 'Reforge Legion Blades', costText: 'Cost 700 Gold', desc: 'Hero gains permanent ATK +1 and rallies the host', outcome: 'Dwarven master reforged your blades: permanent Hero ATK +1!' },
      { label: 'Learn Deep-Smelting Craft', costText: 'Free', desc: 'Immediately gain +6 Ore and +4 Wood', outcome: 'Learned dwarven smelting secrets: +6 Ore & +4 Wood!' },
    ],
  },
  elf_scouts: {
    title: 'Emerald Woodland Scouts Seek Aid',
    desc: 'Elven archers fleeing Shadow pursuers seek sanctuary, offering their bows or hand-drawn scout maps in return.',
    choices: [
      { label: 'Enlist Woodland Archers', costText: 'Cost 450 Gold', desc: 'Immediately add Archer ×8 to your active Hero\'s army', outcome: 'Woodland scouts swore fealty: Archer ×8 joined your ranks!' },
      { label: 'Trade Rations for Scout Maps', costText: 'Free', desc: 'Clear 12-tile Fog of War around Hero and gain +120 XP', outcome: 'Received scout maps: cleared 12-tile fog and gained +120 XP!' },
    ],
  },
  royal_tax: {
    title: 'Quarterly Treasury Ledger',
    desc: 'Your Chancellor presents the seasonal ledger: waive levies to inspire militia volunteers, or collect war taxes.',
    choices: [
      { label: 'Waive Taxes · Muster Volunteers', costText: 'Free', desc: 'Recruit 12 Pikemen for free (or Halberdiers if Barracks upgraded)', outcome: 'Grateful citizens rallied: 12 royal infantry volunteered for free!' },
      { label: 'Collect Imperial War Tax', costText: 'Free', desc: 'Fill the royal coffers immediately: +1,200 Gold', outcome: 'Imperial war tax collected: +1,200 Gold!' },
    ],
  },
  griffin_nest: {
    title: 'Trapped Cliffside Griffins',
    desc: 'Scouts spot young griffins pinned beneath fallen timber on a cliff ledge. Rescuing them will earn their loyalty.',
    choices: [
      { label: 'Build Bridge & Free Griffins', costText: 'Cost 4 Wood', desc: '3 Griffins gratefully join your active Hero\'s army!', outcome: 'Rescued the cliffside brood: Griffin ×3 took wing beside you!' },
      { label: 'Honor the Sky · March Swiftly', costText: 'Free', desc: 'Hero gains permanent DEF +1 and +3 Move today', outcome: 'Mountain winds blessed your host: DEF +1 & +3 Move today!' },
    ],
  },
  sunken_caravan: {
    title: 'Beached Merchant Galleon',
    desc: 'Low tide exposes an ancient royal galleon wedged on the reef, its hold packed with gold chests and seasoned oak.',
    choices: [
      { label: 'Salvage Sunken Strongbox', costText: 'Free', desc: 'Immediately gain +1,400 Gold and +80 XP', outcome: 'Salvaged the sunken treasury: +1,400 Gold & +80 XP!' },
      { label: 'Strip Oak Hull & Iron Anchors', costText: 'Free', desc: 'Immediately gain +8 Wood & +6 Ore for town building', outcome: 'Recovered prime timber and iron: +8 Wood & +6 Ore!' },
    ],
  },
  arcane_comet: {
    title: 'Astral Comet Streaks Overhead',
    desc: 'A sapphire comet blazes across the dawn sky, surging ley lines! Your mages request a ritual to channel its power.',
    choices: [
      { label: 'Conduct Astral Conduit Ritual', costText: 'Cost 500 Gold', desc: 'Hero gains permanent Max MP +4 and unlocks a Tier-2 spell early', outcome: 'Astral ritual succeeded: permanent Max MP +4 and new spell knowledge!' },
      { label: 'Stargaze Rally · Inspire Ranks', costText: 'Free', desc: 'Hero gains +220 XP and refills Mana to full', outcome: 'Army rallied beneath the comet: +220 XP & full Mana!' },
    ],
  },
  paladin_pilgrims: {
    title: 'Pilgrim Order of Templars',
    desc: 'A wandering band of Templar knights hears of your crusade and rides to camp offering steel or sacred counsel.',
    choices: [
      { label: 'Commission Pilgrim Knights', costText: 'Cost 650 Gold', desc: 'Recruit 5 Swordsmen immediately (or 4 Crusaders if upgraded!)', outcome: 'Templar Pilgrims joined your banner!' },
      { label: 'Receive Sacred Vow Blessing', costText: 'Free', desc: 'Hero gains permanent DEF +1 and +150 XP', outcome: 'Templar blessing bestowed: permanent DEF +1 & +150 XP!' },
    ],
  },
  ancient_cartographer: {
    title: 'Wandering Elder Cartographer',
    desc: 'A seasoned mapmaker rests by your campfire carrying parchment charts of hidden island trails.',
    choices: [
      { label: 'Buy Archipelago Sea Charts', costText: 'Cost 400 Gold', desc: 'Clear a vast 16-tile Fog of War radius and gain +120 XP', outcome: 'Studied elder sea charts: cleared 16-tile fog & +120 XP!' },
      { label: 'Ask for Woodland Shortcuts', costText: 'Free', desc: 'Active Hero immediately restores +6 Move Points today!', outcome: 'Learned secret trails: +6 Move Points restored today!' },
    ],
  },
  mercenary_envoy: {
    title: 'Shadow Mercenary Envoy',
    desc: 'A dark-cloaked broker slips into camp at dawn offering a band of life-draining Wraith sellswords for coin.',
    choices: [
      { label: 'Hire Shadow Wraith Squad', costText: 'Cost 900 Gold', desc: 'Immediately add 5 life-draining Wraiths to your army!', outcome: 'Shadow Wraith ×5 bound to your command!' },
      { label: 'Refuse Dark Bargain · Uphold Honor', costText: 'Free', desc: 'Army morale surges: permanent Hero ATK +1', outcome: 'Your righteous refusal inspired the ranks: permanent ATK +1!' },
    ],
  },
  dragon_relic_smuggler: {
    title: 'Dragon-Lair Relic Smuggler',
    desc: 'A soot-scarred smuggler claims to have pilfered an ancient relic from the Black Dragon\'s hoard.',
    choices: [
      { label: 'Buy Smuggled Ancient Relic', costText: 'Cost 1,600 Gold', desc: 'Immediately gain and equip 1 unowned Rare/Epic/Legendary relic!', outcome: 'Acquired a smuggled ancient relic!' },
      { label: 'Confiscate Contraband Purse', costText: 'Free', desc: 'Seize illicit coin for the crown: +700 Gold & +140 XP', outcome: 'Confiscated smuggler contraband: +700 Gold & +140 XP!' },
    ],
  },
  angel_shrine_pilgrim: {
    title: 'Celestial Dawn Apparition',
    desc: 'Golden rays part the stormclouds as a radiant celestial herald descends to bless a righteous sovereign.',
    choices: [
      { label: 'Offer Tithe · Summon Archangel', costText: 'Cost 1,200 Gold', desc: '1 Mythic Tier-6 Archangel descends to fight under your banner!', outcome: 'Radiant Archangel ×1 descended to join your crusade!' },
      { label: 'Erect Wayside Radiant Altar', costText: 'Cost 4 Wood + 4 Ore', desc: 'Hero gains permanent DEF +2 and full Mana!', outcome: 'Radiant altar consecrated: permanent DEF +2 & full Mana!' },
    ],
  },
  arcane_eclipse: {
    title: 'Astral Eclipse Phenomenon',
    desc: 'A violet-gold eclipse resonates across the realm\'s ley lines! Your Archmages propose inscribing a Tier-3 spell.',
    choices: [
      { label: 'Inscribe Tier-3 Ultimate Spell', costText: 'Cost 800 Gold', desc: 'Permanent Max MP +4 and unlock 1 Tier-3 spell early (Resurrection/Prayer/Inferno)!', outcome: 'Eclipse inscription complete: permanent Max MP +4 & Tier-3 spell unlocked!' },
      { label: 'Reassure Citizens · Gather Tribute', costText: 'Free', desc: 'Calm the provinces and collect +1,000 Gold from merchant guilds', outcome: 'Calm restored across the realm: guilds contributed +1,000 Gold!' },
    ],
  },
  deserted_armory: {
    title: 'Forgotten Battlefield Armory',
    desc: 'Vanguard scouts uncover a sealed imperial armory filled with intact siege engines and tempered steel.',
    choices: [
      { label: 'Restore Ancient War Machine', costText: 'Free', desc: 'Claim 1 unowned War Machine (Ballista/Tent/Ammo Cart), or +1,300g & +6 Ore if owned', outcome: 'Imperial armory salvaged: war machine or siege treasury claimed!' },
      { label: 'Reforge Commander\'s Blade', costText: 'Free', desc: 'Hero gains permanent ATK +1 and +120 XP', outcome: 'Tempered steel reforged: permanent ATK +1 & +120 XP!' },
    ],
  },
  emerald_ranger_pact: {
    title: 'Emerald Woodland Ranger Pact',
    desc: 'Reclusive Marksmen and Griffin tamers deep in the emerald forest pledge an alliance against the Shadow Host.',
    choices: [
      { label: 'Recruit Elite Marksmen', costText: 'Cost 750 Gold', desc: 'Immediately add 6 double-shot Marksmen to your active army!', outcome: 'Woodland Marksmen ×6 joined your active army!' },
      { label: 'Trade Materials for Royal Griffins', costText: 'Cost 5 Wood + 5 Ore', desc: 'Immediately add 3 unlimited-retaliation Royal Griffins!', outcome: 'Eyrie pact sealed: Royal Griffin ×3 joined your army!' },
    ],
  },
  elven_traders: {
    title: 'Silvermoon Elven Sea Caravan',
    desc: 'Elven ships from the outer isles anchor offshore, bidding handsomely for surplus timber/ore or offering silvermoon elixir.',
    choices: [
      { label: 'Sell 6 Wood + 6 Ore for Gold', costText: 'Cost 6 Wood + 6 Ore', desc: 'Immediately receive +2,200 Gold to fill your treasury!', outcome: 'Elven caravan trade complete: +2,200 Gold!' },
      { label: 'Accept Silvermoon Elixir', costText: 'Free', desc: 'Permanent Max MP +2, full Mana refill, and +4 Move today', outcome: 'Drank Silvermoon Elixir: Max MP +2, full MP & +4 Move today!' },
    ],
  },
  ancient_monolith: {
    title: 'Dawn Starlight Monolith',
    desc: 'As morning mist clears, an ancient rune-carved monolith glows outside camp, answering your commander\'s call.',
    choices: [
      { label: 'Resonate Star Map · Clear Fog', costText: 'Free', desc: 'Clear a massive 14-tile Fog of War radius and gain +150 XP', outcome: 'Monolith starlight cleared 14-tile fog & granted +150 XP!' },
      { label: 'Inscribe Martial Runes', costText: 'Free', desc: 'Hero gains permanent ATK +1 and DEF +1', outcome: 'Martial runes awakened: permanent ATK +1 & DEF +1!' },
    ],
  },
  fallen_paladin: {
    title: 'Legacy of the Fallen Paladin',
    desc: 'Outriders discover an ancient royal knight\'s cenotaph guarding a sealed heirloom upon a mossy plinth.',
    choices: [
      { label: 'Reverently Claim Relic Heirloom', costText: 'Free', desc: 'Immediately receive 1 unowned Rare/Common relic for free!', outcome: 'Claimed the fallen knight\'s sacred heirloom!' },
      { label: 'Honor the Fallen · Rally Crusaders', costText: 'Cost 400 Gold', desc: '4 double-strike Crusaders join your banner in tribute!', outcome: 'Crusader ×4 pledged their blades to honor the fallen!' },
    ],
  },
  royal_festival: {
    title: 'Grand Harvest Kingdom Festival',
    desc: 'Joyful harvest celebrations sweep the provinces! Call spirited youths to the banner or levy festival guild dues.',
    choices: [
      { label: 'Call Festival Volunteers', costText: 'Free', desc: 'Recruit 18 Halberdiers (or Pikemen) for free!', outcome: 'Festival volunteers marched to camp: 18 royal infantry enlisted!' },
      { label: 'Collect Festival Market Dues', costText: 'Free', desc: 'Immediately receive +1,500 Gold, +4 Wood, and +4 Ore', outcome: 'Festival trade flourished: +1,500 Gold, +4 Wood & +4 Ore!' },
    ],
  },
  shadow_spy: {
    title: 'Shadow Spy\'s High-Stakes Intel',
    desc: 'A hooded informant slips into your tent claiming to carry complete maps of enemy castles and the Black Dragon Lair.',
    choices: [
      { label: 'Purchase Enemy Fortification Maps', costText: 'Cost 500 Gold', desc: 'Reveal enemy castles & Black Dragon Lair fog, plus +300 XP!', outcome: 'Fortification intel secured: castles & Dragon Lair revealed (+300 XP)!' },
      { label: 'Expose Double Agent · Seize Coin', costText: 'Free', desc: 'Unmask the spy, confiscate +750 Gold and gain +120 XP', outcome: 'Unmasked the double agent: seized +750 Gold & +120 XP!' },
    ],
  },
  celestial_comet: {
    title: 'Starfall Omen · Celestial Glow',
    desc: 'A brilliant comet plunges into a nearby ravine at dawn, radiating astral mana waves and raw mithril ore!',
    choices: [
      { label: 'Channel Starfall Mana Tide', costText: 'Free', desc: 'Overcharge Hero Mana to 2× Max MP (persists overnight) & +220 XP!', outcome: 'Starfall surge overcharged Hero Mana to 2× Max MP & +220 XP!' },
      { label: 'Mine Starfall Mithril Crater', costText: 'Free', desc: 'Immediately harvest +10 Ore and +1,200 Gold!', outcome: 'Excavated the starfall crater: +10 Ore & +1,200 Gold!' },
    ],
  },
  wandering_paladins: {
    title: 'Crusading Order on Pilgrimage',
    desc: 'A company of pilgrim Crusaders admires your stand against the Black Dragon and offers steel or sacred blessings.',
    choices: [
      { label: 'Recruit Pilgrim Crusaders', costText: 'Cost 1,100 Gold', desc: 'Add Crusader ×4 immediately (or garrison if army is full)!', outcome: 'Pilgrim Crusader ×4 joined your crusade!' },
      { label: 'Receive Radiant War Blessing', costText: 'Free', desc: 'Hero gains permanent DEF +1 and +12% Morale & Luck next battle!', outcome: 'Radiant blessing bestowed: DEF +1 & +12% Morale/Luck next battle!' },
    ],
  },
  elven_fletcher: {
    title: 'Emerald Master Fletcher',
    desc: 'A legendary elven fletcher offers to craft the lost [Quiver of Endless Stars] or donate seasoned iron-birch timber.',
    choices: [
      { label: 'Commission [Quiver of Endless Stars]', costText: 'Cost 900 Gold', desc: 'Equip Marksman Set piece: unlimited ammo & +6% Luck for ranged!', outcome: 'Crafted & equipped [Quiver of Endless Stars]!' },
      { label: 'Accept Iron-Birch Timber & Coin', costText: 'Free', desc: 'Immediately gain +8 Wood, +500 Gold, and +150 XP', outcome: 'Accepted elven gifts: +8 Wood, +500 Gold & +150 XP!' },
    ],
  },
  coastal_shipwreck: {
    title: 'Lost Royal Caravel Wreck',
    desc: 'Ebb tide unveils a Golden-Age royal caravel\'s keel along Sunset Shore, holding ancient sea charts and treasure chests.',
    choices: [
      { label: 'Salvage Royal Hold Treasure', costText: 'Free', desc: 'Immediately claim +1,500 Gold & +5 Wood!', outcome: 'Salvaged the royal caravel hold: +1,500 Gold & +5 Wood!' },
      { label: 'Study Astral Sea Charts', costText: 'Cost 400 Gold', desc: 'Clear 14-tile Fog of War and gain permanent +1 Max Move!', outcome: 'Studied ancient charts: cleared 14-tile fog & +1 permanent Max Move!' },
    ],
  },
  obelisk_scholar: {
    title: 'Ancient Obelisk Epigrapher',
    desc: 'A white-haired archaeologist brings rubbings of a fractured Grail obelisk, offering arcane study or stone trade.',
    choices: [
      { label: 'Sponsor Obelisk Research', costText: 'Cost 600 Gold', desc: 'Permanent Max MP +4, +260 XP, and clear 10-tile Fog of War!', outcome: 'Scholar decoded the runes: Max MP +4, +260 XP & 10-tile fog cleared!' },
      { label: 'Trade Fragments for Materials', costText: 'Free', desc: 'Immediately gain +8 Ore, +6 Wood, and +600 Gold', outcome: 'Traded relic stone: +8 Ore, +6 Wood & +600 Gold!' },
    ],
  },
};

export function kingdomEventInfo(ev) {
  if (!ev) return { title: '', desc: '', choices: [] };
  const enEv = currentLang === 'en' ? KINGDOM_EVENT_EN[ev.id] : null;
  if (!enEv) {
    return {
      title: ev.title || '',
      desc: ev.desc || '',
      choices: (ev.choices || []).map(ch => ({
        label: ch.label || '',
        costText: ch.costText || (currentLang === 'en' ? '✦ Free Choice' : '✦ 免费抉择'),
        desc: ch.desc || ch.hint || '',
      })),
    };
  }
  return {
    title: enEv.title,
    desc: enEv.desc,
    choices: (ev.choices || []).map((ch, idx) => ({
      label: enEv.choices?.[idx]?.label || ch.label || '',
      costText: enEv.choices?.[idx]?.costText || '✦ Free Choice',
      desc: enEv.choices?.[idx]?.desc || '',
    })),
  };
}

export function kingdomEventOutcome(ev, choiceIdx = 0, rawMsg = '') {
  if (currentLang !== 'en') return String(rawMsg || '');
  const raw = String(rawMsg || '');
  const evId = ev?.id || '';
  const m = raw.match(/【([^】]+)】/);
  const bracketVal = m ? m[1].trim() : '';
  const setM = raw.match(/·\s*激活【([^】]+)】/);
  const withSet = (txt) => {
    if (!setM) return txt;
    const rawSet = setM[1].trim();
    const setEn = SET_NAME_ZH_EN[rawSet] || (/[\u4e00-\u9fff]/.test(rawSet) ? 'Artifact Set' : rawSet);
    return `${txt} · Activated [${setEn}]`;
  };
  if (evId === 'wandering_merchant' && choiceIdx === 0) {
    if (/500\s*经验/.test(raw)) return withSet('All relics owned — gained +500 XP instead!');
    const art = resolveArtifactNameEn(bracketVal);
    return withSet(art ? `Purchased relic [${art}]!` : 'Purchased a legendary relic!');
  }
  if (evId === 'dragon_relic_smuggler' && choiceIdx === 0) {
    if (/500\s*经验/.test(raw)) return withSet('All relics owned — gained +500 XP instead!');
    const art = resolveArtifactNameEn(bracketVal);
    return withSet(art ? `Acquired smuggled relic [${art}]!` : 'Acquired a smuggled ancient relic!');
  }
  if (evId === 'deserted_armory' && choiceIdx === 0) {
    if (/1300/.test(raw)) return 'All war machines owned — salvaged +1300 Gold & +6 Ore!';
    const wm = WM_NAME_ZH_EN[bracketVal] || (/[\u4e00-\u9fff]/.test(bracketVal) ? '' : bracketVal);
    return wm ? `Restored war machine [${wm}]!` : 'Restored an ancient war machine!';
  }
  if ((evId === 'arcane_comet' || evId === 'arcane_eclipse') && choiceIdx === 0) {
    const spEn = bracketVal ? (EVENT_SPELL_ZH_EN[bracketVal] || (/[\u4e00-\u9fff]/.test(bracketVal) ? '' : bracketVal)) : '';
    return spEn
      ? `Permanent Max MP +4, full Mana & unlocked [${spEn}]!`
      : 'Permanent Max MP +4 & full Mana!';
  }
  if (evId === 'royal_tax' && choiceIdx === 0) {
    return /精锐枪兵/.test(raw)
      ? 'Grateful citizens rallied: 12 Halberdiers volunteered for free!'
      : 'Grateful citizens rallied: 12 Pikemen volunteered for free!';
  }
  if (evId === 'royal_festival' && choiceIdx === 0) {
    return /精锐枪兵/.test(raw)
      ? 'Festival volunteers enlisted: 18 Halberdiers joined your army!'
      : 'Festival volunteers enlisted: 18 Pikemen joined your army!';
  }
  if (evId === 'paladin_pilgrims' && choiceIdx === 0) {
    return /十字军/.test(raw)
      ? 'Templar Pilgrims pledged loyalty: 4 Crusaders joined your army!'
      : 'Templar Pilgrims pledged loyalty: 5 Swordsmen joined your army!';
  }
  if (evId === 'coastal_shipwreck' && choiceIdx === 1) {
    return 'Studied sea charts: cleared 14-tile fog, +1 permanent Max Move & +2 Move today!';
  }
  if (evId === 'fallen_paladin' && choiceIdx === 0) {
    const art = resolveArtifactNameEn(bracketVal);
    return withSet(art ? `Claimed the fallen knight's heirloom [${art}]!` : 'Claimed the fallen knight\'s sacred heirloom!');
  }
  if (evId === 'elven_fletcher' && choiceIdx === 0) {
    const art = resolveArtifactNameEn(bracketVal) || ARTIFACT_EN.quiver_eternal.name;
    return withSet(`Crafted & equipped [${art}]!`);
  }
  const enEv = ev ? KINGDOM_EVENT_EN[evId] : null;
  const baseOut = enEv?.choices?.[choiceIdx]?.outcome;
  if (baseOut) {
    if (bracketVal) {
      const art = resolveArtifactNameEn(bracketVal);
      if (art && !baseOut.includes(`[${art}]`)) return withSet(`${baseOut} [${art}]`);
    }
    return withSet(baseOut);
  }
  return localizeRuntimeText(raw);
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

export function tForLang(lang, key, fallback = '') {
  const row = DICT[key];
  if (!row) return fallback || key;
  const l = lang === 'en' ? 'en' : 'zh';
  return row[l] || row.zh || fallback;
}

const formatEsc = (s) => String(s ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

/** 将带快捷键后缀的按钮文案转为 HTML（包裹 .hk-hint，触屏下可安全隐藏且保留无障碍标签） */
export function formatHotkeyLabelHtml(raw, opts = {}) {
  const s = String(raw ?? '');
  const cls = formatEsc(opts.cls || 'hk-hint');
  const parenMatch = s.match(/^(.*?)\s*(\([^)]+\))$/);
  if (parenMatch) {
    return `${formatEsc(parenMatch[1])} <span class="${cls}" aria-hidden="true">${formatEsc(parenMatch[2])}</span>`;
  }
  if (opts.bareKey) {
    const bareMatch = s.match(/^(.*?)\s+([A-Z])$/);
    if (bareMatch) {
      return `${formatEsc(bareMatch[1])}<span class="${cls}" aria-hidden="true"> ${formatEsc(bareMatch[2])}</span>`;
    }
  }
  return formatEsc(s);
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
    if (el.getAttribute?.('aria-busy') === 'true') {
      el.textContent = t('start.entering');
      return;
    }
    const dot = el.querySelector('.btn-dot');
    el.textContent = t(key);
    if (dot) el.appendChild(dot);
  };
  const setHotkeyHtml = (sel, key, opts = {}) => {
    const el = document.querySelector(sel);
    if (!el) return;
    el.innerHTML = formatHotkeyLabelHtml(t(key), opts);
  };
  const h1 = document.querySelector('#start-screen h1');
  if (h1) h1.innerHTML = currentLang === 'en' ? 'Heroes of Might &amp; Magic <span>3D</span>' : '英雄无敌 <span>3D</span>';
  const startRecSubEl = document.querySelector('#start-rec-sub');
  if (!startRecSubEl?.dataset?.inboundSeed) setText('#start-rec-sub', 'start.recSub');
  setText('#btn-start-recommended', 'start.startRec');
  setText('#btn-start-custom', 'start.custom');
  setText('#btn-start-more', 'start.more');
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
  const contBtn = document.querySelector('#btn-continue-save');
  if (contBtn) {
    if (contBtn.getAttribute?.('aria-busy') === 'true') {
      contBtn.textContent = t('start.entering');
    } else {
      const lblSpan = contBtn.querySelector('.save-resume-lbl');
      const pill = contBtn.querySelector('.save-meta-pill');
      const useShort = !!document.getElementById('btn-start-recommended');
      const lblTxt = t(useShort ? 'start.continueShort' : 'start.continue');
      if (lblSpan) {
        lblSpan.textContent = lblTxt;
      } else {
        contBtn.textContent = lblTxt;
        if (pill) contBtn.appendChild(pill);
      }
      if (pill) {
        const day = pill.dataset.day || '1';
        const lv = pill.dataset.lv || '1';
        const isWon = contBtn.dataset?.won === '1' || pill.dataset?.won === '1';
        pill.textContent = isWon
          ? (currentLang === 'en' ? `👑 Cleared · Day ${day} · Lv.${lv}` : `👑 已通关 · 第${day}天 · Lv.${lv}`)
          : (currentLang === 'en' ? `Day ${day} · Lv.${lv}` : `第${day}天 · Lv.${lv}`);
      }
    }
  }
  setText('#btn-start-campaign', 'start.campaign');
  setText('#btn-start-arena', 'start.arena');
  setText('#btn-start-codex', 'start.codex');
  setText('#btn-start-ach', 'start.ach');
  setText('#btn-start-help', 'start.help');
  setText('label[for="map-seed"]', 'start.seed');
  const seedIn = document.getElementById('map-seed');
  if (seedIn) {
    seedIn.placeholder = currentLang === 'en' ? 'Random' : '随机';
    seedIn.setAttribute('aria-label', t('start.seedAria', '自定义地图种子'));
  }
  setText('#photo-exit-pill', 'photo.exit');
  setText('#town-showcase-exit', 'town.showcase.exit');
  const dayPhaseBtn = document.getElementById('btn-day-phase');
  if (dayPhaseBtn) {
    const rawDp = dayPhaseBtn.textContent || '';
    const dpPairs = [
      ['破晓', 'Dawn'], ['正午', 'Noon'], ['黄昏', 'Dusk'], ['星夜', 'Night'],
      ['常昼晴空', 'Clear Day'], ['常昼', 'Clear Day'],
    ];
    let nextDp = rawDp;
    if (currentLang === 'en') {
      for (const [zhLbl, enLbl] of dpPairs) nextDp = nextDp.replace(zhLbl, enLbl);
    } else {
      for (const [zhLbl, enLbl] of dpPairs) nextDp = nextDp.replace(enLbl, zhLbl);
    }
    if (nextDp !== rawDp) dayPhaseBtn.textContent = nextDp;
  }
  const roundIndEl = document.getElementById('round-ind');
  if (roundIndEl) {
    const rm = (roundIndEl.textContent || '').match(/(\d+)/);
    if (rm) roundIndEl.textContent = t('bat.roundFmt', '第 {n} 回合').replace('{n}', rm[1]);
  }
  const battleHintEl = document.getElementById('battle-hint');
  if (battleHintEl) {
    const curBh = (battleHintEl.textContent || '').trim();
    const firstZh = DICT['bat.firstTip']?.zh;
    const firstEn = DICT['bat.firstTip']?.en;
    const attackZh = DICT['bat.firstAttackTip']?.zh;
    const attackEn = DICT['bat.firstAttackTip']?.en;
    if (currentLang === 'en' && curBh === firstZh) {
      battleHintEl.textContent = firstEn;
    } else if (currentLang === 'zh' && curBh === firstEn) {
      battleHintEl.textContent = firstZh;
    } else if (currentLang === 'en' && curBh === attackZh) {
      battleHintEl.textContent = attackEn;
    } else if (currentLang === 'zh' && curBh === attackEn) {
      battleHintEl.textContent = attackZh;
    } else if (currentLang === 'en' && /[\u4e00-\u9fff]/.test(battleHintEl.textContent || '')) {
      battleHintEl.textContent = localizeRuntimeText(battleHintEl.textContent);
    }
  }
  document.getElementById('town-screen')?.setAttribute('aria-label', t('town.screenAria', '王国主城全景'));
  document.getElementById('town-blueprint-panel')?.setAttribute('aria-label', t('town.bp.title', '2D 交互式建筑蓝图全景'));
  document.getElementById('town-drawer')?.setAttribute('aria-label', t('town.drawerAria', '主城功能面板'));
  document.getElementById('town-quick-pills')?.setAttribute('aria-label', t('town.qpill.aria', '3D 主城建筑快捷导览'));
  // 切换语言时同步清零全屏主城瞬态浮标与竣工横幅，严防旧语种残留在 DOM 中
  const townPin = document.getElementById('town-hover-pin');
  if (townPin && (!townPin.classList.contains('hidden') || townPin.innerHTML)) {
    townPin.classList.add('hidden');
    townPin.setAttribute('aria-hidden', 'true');
    townPin.innerHTML = '';
    townPin.style.transform = 'translate3d(-9999px, -9999px, 0)';
  }
  const townBanner = document.getElementById('town-build-banner');
  if (townBanner && (!townBanner.classList.contains('hidden') || townBanner.innerHTML)) {
    townBanner.classList.add('hidden');
    townBanner.innerHTML = '';
  }

  setText('#btn-castle-quick', 'top.castle');
  setText('#btn-hero-sheet', 'top.hero');
  setText('#btn-kingdom', 'top.kingdom');
  setText('#btn-codex', 'top.codex');
  setText('#btn-achievements', 'top.ach');
  setText('#btn-settings', 'top.settings');
  const etBtn = document.querySelector('#btn-endturn');
  if (etBtn) {
    const etMainHtml = formatHotkeyLabelHtml(t('top.endturn'), { cls: 'et-hk hk-hint' });
    if (etBtn.classList?.contains('has-endturn-income') && etBtn.dataset?.incomeGold !== undefined) {
      const incTxt = formatEsc(t('pa.incomeFmt').replace('{n}', String(Math.round(Number(etBtn.dataset.incomeGold) || 0))));
      etBtn.innerHTML = `<span class="et-main">${etMainHtml}</span><span class="et-income">${incTxt}</span>`;
    } else {
      etBtn.innerHTML = etMainHtml;
    }
  }
  setText('.qt-title', 'qt.title');
  setHotkeyHtml('#btn-adv-spell', 'hero.adv');
  setText('#btn-hero-center', 'hero.center');
  setText('#btn-last-report', 'hero.report');
  const sleepBtnEl = document.querySelector('#btn-hero-sleep');
  if (sleepBtnEl) {
    const rawSleep = String(sleepBtnEl.textContent || sleepBtnEl.innerHTML || '');
    const isWaking = !!sleepBtnEl.classList?.contains('q-on') || /唤醒|Wake/i.test(rawSleep);
    sleepBtnEl.innerHTML = formatHotkeyLabelHtml(t(isWaking ? 'hero.wakeBtn' : 'hero.sleepBtn'));
  }
  setText('#btn-tile-interact', 'hero.revisit');
  setHotkeyHtml('#btn-continue-route', 'hero.continueRoute');
  setText('#btn-undo', 'hero.undo');
  setText('#hint', 'hint.map');

  setHotkeyHtml('#btn-wait', 'bat.wait');
  setHotkeyHtml('#btn-defend', 'bat.defend');
  setHotkeyHtml('#btn-spell', 'bat.spell');
  setHotkeyHtml('#btn-hero-ult', 'bat.ult');
  const auxBtnEl = document.getElementById('btn-battle-aux-toggle');
  if (auxBtnEl) {
    const bbEl = document.getElementById('battlebar');
    const isPending = !!bbEl?.classList.contains('is-takeover-pending');
    const isAuto = !!bbEl?.classList.contains('is-auto-active');
    auxBtnEl.textContent = t(isPending ? 'bat.auxPending' : (isAuto ? 'bat.auxAuto' : 'bat.aux'));
  }
  const autoPillEl = document.getElementById('auto-battle-pill');
  if (autoPillEl) {
    const pillMode = autoPillEl.dataset.pillMode;
    if (pillMode === 'pending') {
      autoPillEl.textContent = t('bat.autoTakeoverPending');
      autoPillEl.setAttribute('aria-label', t('bat.autoTakeoverPendingTip'));
    } else if (pillMode === 'auto') {
      const sp = autoPillEl.dataset.speed || '2';
      autoPillEl.textContent = t('bat.autoBanner').replace('{sp}', sp);
      autoPillEl.setAttribute('aria-label', t('bat.autoBannerTip'));
    }
  }
  const pillsToggleEl = document.getElementById('btn-town-pills-toggle');
  if (pillsToggleEl) {
    pillsToggleEl.textContent = t('town.pillsToggle');
    const pTip = t('town.pillsToggleTip');
    if (pillsToggleEl.dataset.ctip !== undefined) {
      pillsToggleEl.dataset.ctip = pTip;
      pillsToggleEl.removeAttribute('title');
    } else pillsToggleEl.title = pTip;
    pillsToggleEl.setAttribute('aria-label', pTip);
  }
  const autoBtnEl = document.querySelector('#btn-auto');
  if (autoBtnEl) {
    const bbAutoEl = document.getElementById('battlebar');
    const isAutoActive = !!bbAutoEl?.classList?.contains('is-auto-active');
    const isPendingAuto = !!bbAutoEl?.classList?.contains('is-takeover-pending')
      || (!isAutoActive && (
        autoBtnEl.textContent === DICT['bat.autoPending']?.zh
        || autoBtnEl.textContent === DICT['bat.autoPending']?.en
      ));
    if (isPendingAuto) {
      autoBtnEl.textContent = t('bat.autoPending');
    } else {
      autoBtnEl.innerHTML = formatHotkeyLabelHtml(t(isAutoActive ? 'bat.autoStop' : 'bat.auto'));
    }
  }
  setHotkeyHtml('#btn-quick-resolve', 'bat.quick');
  const spdBtnEl = document.querySelector('#btn-speed');
  if (spdBtnEl) {
    const spM = String(spdBtnEl.textContent || spdBtnEl.innerHTML || '').match(/([123])x/i);
    const spVal = spM ? spM[1] : (spdBtnEl.dataset?.speed || '1');
    spdBtnEl.innerHTML = formatHotkeyLabelHtml(`${spVal}x (F)`);
  }
  setHotkeyHtml('#btn-retreat', 'bat.retreat');
  setHotkeyHtml('#btn-log-toggle', 'bat.log');
  setHotkeyHtml('#btn-cam-preset', 'bat.cam');
  setHotkeyHtml('#btn-threat-all', 'bat.threat');
  const setTip = (sel, key) => {
    const el = document.querySelector(sel);
    if (!el) return;
    const val = t(key);
    if (el.dataset.btipBound === '1' || el.closest?.('#start-screen, #modal-box')) {
      el.removeAttribute('title');
      el.dataset.otipD = val;
      el.dataset.ctip = val;
    } else el.title = val;
  };
  const setTipAria = (sel, key) => {
    const el = document.querySelector(sel);
    if (!el) return;
    const val = t(key);
    el.setAttribute('aria-label', val);
    if (el.dataset.btipBound === '1' || el.closest?.('#start-screen, #modal-box')) {
      el.removeAttribute('title');
      el.dataset.otipD = val;
      el.dataset.ctip = val;
    } else el.title = val;
  };
  setTipAria('#btn-day-phase', 'tip.dayPhase');
  setTip('#week-badge', 'tip.weekBadge');
  setTipAria('#battle-power-bar', 'tip.battlePower');
  setTipAria('#btn-castle-quick', 'tip.castle');
  setTipAria('#btn-hero-sheet', 'tip.hero');
  setTipAria('#btn-kingdom', 'tip.kingdom');
  setTipAria('#btn-codex', 'tip.codex');
  setTipAria('#btn-achievements', 'tip.ach');
  setTipAria('#btn-mute-quick', 'tip.mute');
  setTipAria('#btn-settings', 'tip.settings');
  setTipAria('#qt-toggle', 'tip.qtToggle');
  setTipAria('#btn-adv-spell', 'tip.advSpell');
  setTipAria('#btn-hero-center', 'tip.heroCenter');
  setTipAria('#btn-tile-interact', 'tip.tileInteract');
  setTipAria('#btn-continue-route', 'tip.continueRoute');
  setTipAria('#btn-last-report', 'tip.lastReport');
  setTipAria('#btn-hero-sleep', 'tip.heroSleep');
  setTipAria('#btn-undo', 'tip.undo');
  setTipAria('#btn-lang-toggle', 'tip.langToggle');
  setTip('.seed-row', 'tip.seedRow');
  setTipAria('#btn-rand-seed', 'tip.randSeed');
  setTipAria('#btn-worldmap', 'map.worldmapTip');
  const mmEl = document.querySelector('#minimap');
  if (mmEl) { mmEl.setAttribute('aria-label', t('map.minimapTip')); mmEl.removeAttribute('title'); }
  document.querySelector('#minimap canvas')?.removeAttribute('title');
  const setBattleTip = (sel, key) => {
    const el = document.querySelector(sel);
    if (!el) return;
    const val = t(key);
    el.setAttribute('aria-label', val);
    if (el.dataset.btipBound === '1') el.removeAttribute('title');
    else el.title = val;
  };
  setBattleTip('#btn-wait', 'bat.tip.wait');
  setBattleTip('#btn-defend', 'bat.tip.defend');
  setBattleTip('#btn-spell', 'bat.tip.spell');
  setBattleTip('#btn-hero-ult', 'bat.tip.ult');
  setBattleTip('#btn-battle-aux-toggle', 'bat.auxTip');
  setBattleTip('#btn-auto', 'bat.tip.auto');
  setBattleTip('#btn-quick-resolve', 'bat.tip.quick');
  setBattleTip('#btn-speed', 'bat.tip.speed');
  setBattleTip('#btn-retreat', 'bat.tip.retreat');
  setBattleTip('#btn-log-toggle', 'bat.tip.log');
  setBattleTip('#btn-cam-preset', 'bat.tip.cam');
  setBattleTip('#btn-threat-all', 'bat.tip.threat');
  setHotkeyHtml('#btn-worldmap', 'map.worldmap', { bareKey: true });
  document.querySelectorAll('[data-i18n]').forEach(el => {
    el.textContent = t(el.dataset.i18n);
  });

  const langBtn = document.getElementById('btn-lang-toggle');
  if (langBtn) langBtn.textContent = t('start.langShort');
}
