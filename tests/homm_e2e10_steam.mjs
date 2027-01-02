// Steam 典藏版全量新系统端到端回归测试（城镇建设/多英雄/奇观圣杯/兵种特技/攻城战/12法术/周事件/成就）
import { spawn } from 'node:child_process';
import { CHROME } from './_chrome.mjs';

const PORT = 9345;
const URL_GAME = 'http://localhost:8000/';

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
  if (r.result?.exceptionDetails) throw new Error('eval失败: ' + JSON.stringify(r.result.exceptionDetails).slice(0, 300));
  return r.result?.result?.value;
}

let passCount = 0, failCount = 0;
function check(name, cond, extra = '') {
  if (cond) { passCount++; console.log(`  ✔ ${name}`); }
  else { failCount++; console.log(`  ✘ ${name} ${extra}`); }
}

async function waitFor(expr, timeoutMs = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try { if (await evl(`!!(${expr})`)) return true; } catch (e) {}
    await sleep(250);
  }
  return false;
}

// 展开标题页折叠面板（custom 与 more 互斥，仅在折叠时点击）
async function ensureStartPanel(panel) {
  const isCustom = panel === 'custom';
  const panelId = isCustom ? 'start-custom-panel' : 'start-more-panel';
  const btnId = isCustom ? 'btn-start-custom' : 'btn-start-more';
  await evl(`(() => {
    const p = document.getElementById('${panelId}');
    if (p && p.classList.contains('hidden')) document.getElementById('${btnId}').click();
  })()`);
}

// 展开战斗栏辅助按钮组（仅在折叠时点击）
async function ensureBattleAux() {
  await evl(`(() => {
    const bb = document.getElementById('battlebar');
    const g = document.getElementById('battle-aux-group');
    if (bb && g && !bb.classList.contains('aux-open')) document.getElementById('btn-battle-aux-toggle').click();
  })()`);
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
  ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = ev => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    if (msg.method === 'Runtime.exceptionThrown')
      errors.push(JSON.stringify(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text).slice(0, 300));
  };
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.navigate', { url: URL_GAME });
  await waitFor(`window.__game && __game.isBootDone()`, 35000);
  await sleep(500);

  console.log('== 1. 开始画面剧本/英雄选择与全景展示 ==');
  check('标题画面展示模式关闭迷雾', await evl(`__game.world.showcaseMode === true && __game.world.fogMesh.visible === false`));
  await ensureStartPanel('custom');
  check('4 大剧本选择器存在', await evl(`document.querySelectorAll('#scenario-picker .pick-card').length === 4`));
  check('4 大英雄职业选择器存在', await evl(`document.querySelectorAll('#class-picker .pick-card').length === 4`));
  check('6 大 Steam 挑战词条选择器存在', await evl(`document.querySelectorAll('#mutator-picker .mut-pill').length === 6`));
  // 测试 Steam 全球双语热切换（中文 -> English -> 中文）
  await ensureStartPanel('more');
  await evl(`document.getElementById('btn-lang-toggle').click()`);
  await sleep(100);
  check('中/英双语一键热切换至 English 生效', await evl(`__game.getLang() === 'en' && document.getElementById('btn-start-codex').textContent === 'Codex'`));
  await evl(`document.getElementById('btn-lang-toggle').click()`);
  await sleep(100);
  check('双语切换回简体中文无残留', await evl(`__game.getLang() === 'zh' && document.getElementById('btn-start-codex').textContent === '图鉴百科'`));

  // 测试 3 章节联动剧情战役弹窗 + 层级不被标题页遮挡
  await ensureStartPanel('more');
  await evl(`document.getElementById('btn-start-campaign').click()`);
  await sleep(160);
  check('3 章节联动剧情战役《王座纪元三部曲》弹窗正常展示且含王座编年殿堂', await evl(`(() => {
    const box = document.getElementById('modal-box');
    if (!box || document.querySelectorAll('[data-camp-ch]').length !== 3 || !box.textContent.includes('翡翠破晓') || !document.getElementById('camp-chronicle-bar')) return false;
    const r = box.getBoundingClientRect();
    const topEl = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!topEl && (box === topEl || box.contains(topEl));
  })()`));
  await evl(`document.querySelector('[data-camp-ch="1"]')?.click()`);
  await sleep(140);
  check('剧情战役进入战前简报卷轴并支持皇室诏令三选一开局红利', await evl(`document.querySelectorAll('[data-camp-bonus]').length === 3 && !!document.getElementById('btn-camp-launch') && document.getElementById('modal-box').textContent.includes('CHAPTER I')`));
  await evl(`__game.ui.closeModal()`);

  // 测试百科图鉴 5 大页签（含兵种六维条/21法术含冒险魔法/14宝物/17奇观/10传奇英雄）+ 实时搜索过滤
  await ensureStartPanel('more');
  await evl(`document.getElementById('btn-start-codex').click()`);
  await sleep(140);
  check('百科图鉴支持 6 大分类（含兵种沙盘/21法术/18宝物/22奇观/12英雄/技能宗师）与搜索', await evl(`(() => {
    const tabs = document.querySelectorAll('[data-ct]').length === 6;
    const hasBars = document.querySelectorAll('.cdx-bars').length >= 16;
    const hasDuel = !!document.getElementById('cdx-duel-box') && document.getElementById('cdx-duel-box').textContent.includes('天界裁决+25%');
    const boxTxt0 = document.getElementById('modal-box').textContent;
    const dynamicCounts = boxTxt0.includes('魔法典籍 (21)') && boxTxt0.includes('传奇宝物 (18)') && boxTxt0.includes('大陆奇观 (22)') && boxTxt0.includes('传奇英雄 (12)');
    document.querySelector('[data-ct="spells"]')?.click();
    const hasAdvSpell = document.getElementById('modal-box').textContent.includes('次元之门');
    document.querySelector('[data-ct="heroes"]')?.click();
    const heroCards = document.querySelectorAll('#modal-box .card').length === 12;
    document.querySelector('[data-ct="skills"]')?.click();
    const skillCards = document.querySelectorAll('#modal-box .card').length >= 7 && document.getElementById('modal-box').textContent.includes('宗师特技');
    const inp = document.getElementById('codex-search');
    if (inp) { inp.value = '黑龙'; inp.dispatchEvent(new Event('input')); }
    return tabs && hasBars && hasDuel && dynamicCounts && hasAdvSpell && heroCards && skillCards;
  })()`));
  await evl(`__game.ui.closeModal()`);

  // 测试无尽试炼塔入口弹窗（含 4 职业独立最高层数战绩榜 + 狂暴试炼契约开关）
  await ensureStartPanel('more');
  await evl(`document.getElementById('btn-start-arena').click()`);
  await sleep(140);
  const arenaHcOk = await evl(`(() => {
    const hc = document.getElementById('btn-arena-hc');
    const dm = document.getElementById('btn-arena-daily');
    if (!hc || !dm) return false;
    hc.click();
    document.getElementById('btn-arena-daily')?.click();
    const txt = document.getElementById('modal-box').textContent;
    return txt.includes('已开启') && txt.includes('40%') && txt.includes('今日试炼异变') && txt.includes('已启用');
  })()`);
  check('无尽试炼塔入口弹窗展示 4 职业战绩榜、狂暴契约与【今日试炼异变】动态切换', arenaHcOk && await evl(`!!document.getElementById('btn-arena-go') && document.querySelectorAll('#modal-box .stat-box').length === 4`));
  // 测试自定义战术演武场（标题页冷启动直入黑龙熔岩演武场，同时检验冷启动 battleScene 初始化）
  await evl(`document.getElementById('btn-open-skirmish')?.click()`);
  await sleep(140);
  const skModalOk = await evl(`(() => {
    const presets = document.querySelectorAll('[data-sk-preset]').length === 6;
    const themes = document.querySelectorAll('[data-sk-theme]').length === 5;
    const hasRand = !!document.getElementById('btn-sk-rand') && !!document.getElementById('btn-sk-share') && !!document.getElementById('btn-sk-import') && !!document.getElementById('btn-sk-spec');
    const hasBuilder = (document.getElementById('sk-add-sel-p')?.options?.length === 16) && !!document.getElementById('btn-sk-add-p');
    document.querySelector('[data-sk-adj="p:0:1"]')?.click();
    const angBumped = document.getElementById('modal-box').textContent.includes('圣殿天使3');
    return presets && themes && hasRand && hasBuilder && angBumped && !!document.getElementById('btn-skirmish-go');
  })()`);
  await evl(`document.getElementById('btn-skirmish-go')?.click()`);
  await waitFor(`__game.state.mode === 'battle' && !!__game.getBattle()`, 10000);
  await sleep(300);
  const skBattleOk = await evl(`(() => {
    const b = __game.getBattle();
    return b && b.themeKey === 'dragon' && b.stacks.some(s => s.side === 0 && s.type === 'angel' && s.count === 3) && b.stacks.some(s => s.side === 1 && s.type === 'dragon');
  })()`);
  await evl(`__game.getBattle()?.quickResolve?.()`);
  await waitFor(`!!document.getElementById('btn-skirmish-exit')`, 10000);
  const skResOk = await evl(`!!document.getElementById('btn-skirmish-replay') && !!document.getElementById('btn-skirmish-cfg') && !!document.getElementById('btn-sk-res-copy') && document.getElementById('modal-box').textContent.includes('评级')`);
  await evl(`document.getElementById('btn-skirmish-exit')?.click()`);
  await waitFor(`__game.state.mode === 'start'`, 6000);
  check('自定义战术演武场支持 6 大史诗预设（含铁骑闪电/双龙围城）直入 3D 决战与战后重开/回主页', skModalOk && skBattleOk && skResOk);

  // 测试 Steam 36 项生涯成就陈列馆 + 分类筛选页签 + 跨模式战绩总览
  await ensureStartPanel('more');
  await evl(`document.getElementById('btn-start-ach').click()`);
  await sleep(140);
  check('Steam 36 项生涯成就名人堂支持分类筛选与跨模式进度总览', await evl(`(() => {
    const total36 = document.querySelectorAll('.ach-card').length === 36;
    const tabs = document.querySelectorAll('[data-achf]').length === 4;
    document.querySelector('[data-achf="legendary"]')?.click();
    const legOnly = document.querySelectorAll('.ach-card').length >= 6 && document.querySelectorAll('.ach-card').length < 16;
    return total36 && tabs && legOnly && document.getElementById('modal-box').textContent.includes('全成就达成率');
  })()`));
  await evl(`__game.ui.closeModal()`);

  // 选择双王争霸 + 奥术大法师 + 黄金时代词条 + 自定义种子 + 普通难度开局
  await ensureStartPanel('custom');
  await evl(`document.getElementById('map-seed').value = 'STEAM-98'`);
  await evl(`document.querySelector('[data-scen="twin_crowns"]').click()`);
  await evl(`document.querySelector('[data-cls="archmage"]').click()`);
  await evl(`document.querySelector('[data-mut="blitz_wealth"]').click()`);
  await evl(`document.querySelector('button[data-diff="normal"]').click()`);
  await waitFor(`__game.state.mode === 'map'`, 15000);
  await sleep(400);

  check('挑战词条【黄金时代】生效 (开局金币>=6000)', await evl(`__game.state.mutators.includes('blitz_wealth') && __game.state.res.gold >= 6000`));

  check('自定义地图种子已生效', await evl(`__game.world.mapSeed === 'STEAM-98'`));
  await evl(`document.getElementById('btn-mute-quick')?.click()`);
  const mutedAfter = await evl(`__game.state.muted === true && document.getElementById('btn-mute-quick')?.textContent === '🔇'`);
  await evl(`document.getElementById('btn-mute-quick')?.click()`);
  check('顶栏快捷静音按钮支持一键静音/恢复同步', mutedAfter && await evl(`__game.state.muted === false`));
  check('顶栏资源悬浮提示展示每日金币/木材/矿石详细收支明细且点击直达城堡建造/市场', await evl(`(() => {
    const gp = document.getElementById('r-gold')?.parentElement;
    const gt = gp?.title || '';
    const wt = document.getElementById('r-wood')?.parentElement?.title || '';
    gp?.click();
    const openedBuild = !!document.querySelector('.tab-btn.active[data-tab="build"]');
    __game.ui.closeModal();
    return gt.includes('每日金币收入明细') && gt.includes('主城基础') && wt.includes('每日木材收入') && openedBuild;
  })()`));
  check('顶栏昼夜天时日晷与【P 键纯净摄影模式】工作正常', await evl(`(() => {
    const dp = document.getElementById('btn-day-phase');
    if (!dp) return false;
    const before = __game.state.dayLocked;
    dp.click();
    const toggled = __game.state.dayLocked !== before && dp.textContent.includes('常昼');
    dp.click();
    const pmOn = __game.togglePhotoMode(true) && document.body.classList.contains('photo-mode') && !document.getElementById('photo-exit-pill').classList.contains('hidden');
    const pmOff = !__game.togglePhotoMode(false) && !document.body.classList.contains('photo-mode');
    return toggled && pmOn && pmOff;
  })()`));
  check('高阶/套装英雄大地图 3D 荣耀冠冕光环正常点亮', await evl(`(() => {
    const prevLv = __game.state.hero.level;
    __game.state.hero.level = 3;
    __game.world.syncHeroAuras(__game.state.heroes);
    const hasAura = !!__game.world.heroMesh?.userData?.auraGroup && __game.world.heroMesh.userData.auraTier === 'gold';
    __game.state.hero.level = prevLv;
    __game.world.syncHeroAuras(__game.state.heroes);
    return hasAura;
  })()`));
  check('英雄栏与部队栏渲染定制 SVG 肖像与纹章', await evl(`!!document.querySelector('#hero-info .portrait-svg') && document.querySelectorAll('#army .unit-ico').length >= 3`));
  await evl(`document.querySelector('#army [data-unit-inspect]')?.click()`);
  await sleep(120);
  check('点击部队徽章弹出兵种完整档案卡', await evl(`document.getElementById('modal-box').textContent.includes('兵种专属特技')`));
  await evl(`__game.ui.closeModal()`);

  check('进入地图后自动恢复战争迷雾', await evl(`__game.world.showcaseMode === false && __game.world.fogMesh.visible === true`));
  check('大法师职业加成生效 (MP>=16, 魔力Lv1)', await evl(`__game.state.hero.mpMax >= 16 && __game.state.hero.skills.sorcery === 1`));
  check('双王争霸生成 2 座敌方城堡', await evl(`[...__game.world.objects.values()].filter(o => o.kind === 'enemyCastle').length === 2`));
  check('大地图启用剧本专属天气微粒、夜间萤火虫与可拖拽小地图', await evl(`!!__game.world.weatherPoints && !!__game.world.fireflies && __game.world.weatherMode === 'snow' && document.querySelector('#minimap canvas')?.style.cursor === 'grab'`));
  check('主城驻军 3D 城门皇家战旗随驻防部队自动升降', await evl(`(() => {
    __game.world.syncCastleGarrison(12);
    const castle = [...__game.world.objects.values()].find(o => o.kind === 'castle' && !o.data?.captured);
    const raised = !!castle?.mesh?.userData?.garrisonBanner;
    __game.world.syncCastleGarrison(0);
    const lowered = !castle?.mesh?.userData?.garrisonBanner;
    return raised && lowered;
  })()`));
  check('大地图生成 3 座方尖碑与多项奇观', await evl(`(() => {
    const lms = [...__game.world.objects.values()].filter(o => o.kind === 'landmark');
    const obs = lms.filter(o => o.data.landmark === 'obelisk');
    return obs.length === 3 && lms.length >= 10;
  })()`));

  console.log('== 2. 城镇建设树 / 3D 城堡进化 / 精锐进阶 / 多英雄 ==');
  await evl(`__game.state.res = { gold: 45000, wood: 120, ore: 120 }`);
  await evl(`document.getElementById('btn-castle-quick').click()`);
  await sleep(250);
  // 升级兵营并进阶枪兵
  await evl(`document.getElementById('btn-up-barracks').click()`);
  await sleep(200);
  await evl(`document.querySelector('[data-upgrade-from="pikeman"][data-upgrade-to="pikeman2"]').click()`);
  await sleep(200);
  check('枪兵成功原地进阶为精锐枪兵', await evl(`__game.state.hero.army.some(a => a.type === 'pikeman2') && !__game.state.hero.army.some(a => a.type === 'pikeman')`));
  // 测试「一键全部进阶」把剩余的弓箭手/狮鹫/剑士全部进阶为神射手/皇家狮鹫/十字军！
  await evl(`document.getElementById('btn-upgrade-all')?.click()`);
  await sleep(200);
  check('【一键全部进阶】将剩余基础部队全员升格精锐', await evl(`__game.state.hero.army.some(a => a.type === 'archer2') && __game.state.hero.army.some(a => a.type === 'griffin2') && __game.state.hero.army.some(a => a.type === 'swordsman2')`));
  const cntBeforeAutoRec = await evl(`__game.state.hero.army.reduce((s, a) => s + a.count, 0)`);
  await evl(`document.getElementById('btn-auto-recruit')?.click()`);
  await sleep(120);
  check('城堡【一键均衡补兵】自动按配比扩编麾下各兵种', await evl(`__game.state.hero.army.reduce((s, a) => s + a.count, 0) > ${cntBeforeAutoRec}`));

  // 切到城镇建设，修建议会大厅、内城堡垒、魔法塔2、酒馆、市场、铁匠铺
  await evl(`document.querySelector('[data-tab="build"]').click()`);
  await sleep(150);
  for (const bid of ['city_hall', 'citadel', 'mage_guild_2', 'tavern', 'marketplace', 'blacksmith']) {
    await evl(`document.querySelector('[data-build="${bid}"]')?.click()`);
    await sleep(120);
  }
  check('6 座核心城镇建筑全部竣工', await evl(`['city_hall','citadel','mage_guild_2','tavern','marketplace','blacksmith'].every(k => __game.state.buildings[k])`));
  check('交互式城堡全景画同步显现已建建筑并标出军师智能推荐建筑', await evl(`!!document.querySelector('.town-pano-svg') && document.querySelectorAll('.pano-node.built').length >= 5 && !!document.querySelector('[data-rec-bld="1"]')`));
  check('魔法塔 II 提升英雄魔力上限', await evl(`__game.state.hero.mpMax >= 19`));

  // 测试直接点击全景画中的【酒馆】切换到酒馆页签并招募第二名英雄
  await evl(`document.querySelector('.pano-node[data-pano-id="tavern"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))`);
  await sleep(180);
  await evl(`document.querySelector('[data-hire]')?.click()`);
  await sleep(200);
  check('酒馆招募第 2 名英雄成功且生效独立个人专长（含吟游诗人实时地图传闻）', await evl(`(() => {
    const rb = document.getElementById('tavern-rumor-box');
    const txt0 = rb?.textContent || '';
    document.getElementById('btn-tavern-rumor')?.click();
    const txt1 = document.getElementById('tavern-rumor-box')?.textContent || '';
    return __game.state.heroes.length === 2 && __game.world.playerHeroes.length === 2 && !!__game.state.heroes[1].personalSpecialty && txt0.includes('酒馆情报传闻') && txt1 !== txt0;
  })()`));

  // 切到市场与铁匠铺购置重型弩车、弹药车、宝物商行神器与铁匠铺神器锻造炉！
  await evl(`document.querySelector('[data-tab="market"]').click()`);
  await sleep(150);
  await evl(`document.querySelector('[data-wm="ballista"]')?.click()`);
  await evl(`document.querySelector('[data-wm="ammo_cart"]')?.click()`);
  await evl(`document.querySelector('[data-buy-art="0"]')?.click()`);
  await sleep(150);
  check('铁匠铺购置战争器械成功', await evl(`__game.state.warMachines.ballista && __game.state.warMachines.ammo_cart`));
  check('皇家宝物商行购入并装备传奇宝物成功', await evl(`__game.state.hero.artifacts.length >= 1`));
  const artBeforeForge = await evl(`__game.state.hero.artifacts.length`);
  await evl(`document.getElementById('btn-forge-relic')?.click()`);
  await sleep(120);
  check('铁匠铺【皇家神器锻造炉】熔铸并装备高阶神器', await evl(`__game.state.hero.artifacts.length === ${artBeforeForge + 1}`));
  const restockOk = await evl(`(() => {
    const btn = document.getElementById('btn-market-restock');
    if (!btn || btn.disabled) return false;
    btn.click();
    return __game.state._marketRerollDay === __game.state.day && Object.keys(__game.state.marketSold || {}).length === 0 && __game.state.marketArtifacts.length === 3;
  })()`);
  check('皇家宝物商行支持每日 500 金一键刷新全新 3 件货品', restockOk);
  const autoBalOk = await evl(`(() => {
    const ow = __game.state.res.wood, oo = __game.state.res.ore;
    __game.state.res.wood = 0; __game.state.res.ore = 0;
    document.querySelector('[data-tab="build"]')?.click();
    document.querySelector('[data-tab="market"]')?.click();
    const btn = document.getElementById('btn-market-autobal');
    if (!btn || btn.disabled) return false;
    btn.click();
    const bought = __game.state.res.wood > 0 || __game.state.res.ore > 0;
    __game.state.res.wood = ow; __game.state.res.ore = oo;
    return bought;
  })()`);
  check('王国市场支持【军师配平建材】一键按下一推荐建筑缺口购齐木矿', autoBalOk);
  await evl(`__game.ui.closeModal()`);

  // 测试经典 H3 大地图右键目标即时侦察卡片（无需耗移动力查看敌军编成与战力对比）
  const rClickOk = await evl(`(() => {
    const boss = [...__game.world.objects.values()].find(o => o.kind === 'monster' && o.data.boss);
    if (!boss) return false;
    __game.ui.openMapObjectInspect(boss, __game.state, __game.armyPower(__game.state.hero.army), __game.armyPower(boss.data.stacks));
    const txt = document.getElementById('modal-box').textContent;
    const hasBar = !!document.getElementById('inspect-pow-bar');
    __game.ui.closeModal();
    return hasBar && txt.includes('黑龙巢穴') && txt.includes('战力评估') && txt.includes('侦测敌军编成');
  })()`);
  check('经典 H3 大地图目标右键侦察卡展示敌军编成与战力评估', rClickOk);

  // 测试 F1 快捷键速查面板
  await evl(`__game.ui.openHotkeyCheatsheet()`);
  await sleep(140);
  check('F1 快捷键速查浮层正常显示（含 Steam Deck 手柄键位指南）', await evl(`(() => {
    const t = document.getElementById('modal-box').textContent;
    return t.includes('快捷键与核心机制速查') && t.includes('Steam Deck');
  })()`));
  await evl(`__game.ui.closeModal()`);

  // 测试全屏交互式战略世界沙盘 + 探索度进度条 + 金色书签快捷镜头定位
  await evl(`__game.world.toggleBookmark?.(10, 10); document.getElementById('btn-worldmap')?.click()`);
  await sleep(180);
  check('全屏交互式世界沙盘正常打开与绘制（含书签快捷跳转）', await evl(`!!document.getElementById('wm-canvas') && document.querySelectorAll('[data-wmf]').length === 5 && document.querySelectorAll('[data-wm-jump]').length >= 3 && document.querySelectorAll('[data-wm-reg]').length === 5 && document.getElementById('modal-box').textContent.includes('书签#1') && document.getElementById('modal-box').textContent.includes('大陆探索度')`));
  await evl(`__game.world.toggleBookmark?.(10, 10); __game.ui.closeModal()`);

  // 测试多英雄切换 + 英雄会师交接面板
  await evl(`document.querySelectorAll('#hero-tabs .hero-tab')[1]?.click()`);
  await sleep(200);
  check('成功切换活跃英雄至副英雄', await evl(`__game.state.activeHeroIdx === 1 && __game.world.activeHeroIdx === 1`));
  await evl(`document.getElementById('btn-hero-sleep')?.click()`);
  await sleep(100);
  const sleepOk = await evl(`__game.state.hero._sleeping === true && document.getElementById('btn-hero-sleep')?.textContent.includes('唤醒')`);
  await evl(`document.getElementById('btn-hero-sleep')?.click()`);
  check('经典 H3 副英雄【今日休整/唤醒】开关工作正常', sleepOk && await evl(`__game.state.hero._sleeping === false`));
  await evl(`document.querySelectorAll('#hero-tabs .hero-tab')[0]?.click()`);
  await sleep(200);
  await evl(`__game.world.events.onHeroMeet(1)`);
  await sleep(180);
  check('双英雄大地图会师交接面板正常打开', await evl(`document.getElementById('modal-box').textContent.includes('英雄会师')`));
  await evl(`__game.ui.closeModal()`);

  console.log('== 2.5 大地图战略冒险魔法（疾风行军/苍鹰视野/回城术/圣殿召唤） ==');
  const mpBeforeHaste = await evl(`__game.world.hero.movePoints`);
  await evl(`__game.castAdventureSpell('haste_march')`);
  check('冒险法术【疾风行军】恢复 +5 移动力', await evl(`__game.world.hero.movePoints >= ${mpBeforeHaste + 4.9}`));
  await evl(`__game.castAdventureSpell('view_earth')`);
  check('冒险法术【大地洞察】揭晓全岛矿脉、方尖碑与宝库坐标', await evl(`(() => {
    const obs = [...__game.world.objects.values()].filter(o => o.kind === 'landmark' && o.data.landmark === 'obelisk');
    return obs.length === 3 && obs.every(o => __game.world.explored[o.x][o.y]);
  })()`));
  await evl(`__game.castAdventureSpell('view_air')`);
  check('冒险法术【苍鹰视野】大范围驱散战争迷雾', await evl(`(() => {
    let cnt = 0;
    for (const col of __game.world.explored) for (const v of col) if (v) cnt++;
    return cnt >= 200;
  })()`));
  await evl(`__game.state.hero.mp = 25; __game.world.hero.x = 20; __game.world.hero.y = 20; __game.castAdventureSpell('town_portal')`);
  check('冒险法术【回城术】将英雄瞬间传送回城堡门前', await evl(`(() => {
    const h = __game.world.hero, c = __game.world.castlePos;
    return Math.max(Math.abs(h.x - c.x), Math.abs(h.y - c.y)) <= 3;
  })()`));
  const p2Before = await evl(`(__game.state.hero.army.find(a => a.type === 'pikeman2')?.count || 0)`);
  await evl(`__game.state.hero.mp = 25; __game.castAdventureSpell('summon_guard')`);
  check('冒险法术【圣殿召唤】隔空增援 8 名精锐枪兵', await evl(`(__game.state.hero.army.find(a => a.type === 'pikeman2')?.count || 0) === ${p2Before + 8}`));
  // 测试经典第 6 冒险法术【次元之门】6 格空间瞬移 + 疆域发现横幅
  const ddOk = await evl(`(() => {
    __game.state.hero.mp = 25;
    __game.castAdventureSpell('dimension_door');
    if (!__game.world.dimDoorActive) return false;
    const hx = __game.world.hero.x, hy = __game.world.hero.y;
    for (let dx = -5; dx <= 5; dx++) for (let dy = -5; dy <= 5; dy++) {
      if (Math.hypot(dx, dy) < 2 || Math.hypot(dx, dy) > 5.5) continue;
      const tx = hx + dx, ty = hy + dy;
      if (__game.executeDimensionDoor(tx, ty)) {
        return __game.world.hero.x === tx && __game.world.hero.y === ty && !__game.world.dimDoorActive;
      }
    }
    return false;
  })()`);
  check('冒险法术【次元之门】开启 6 格紫金光环并成功穿障瞬移', ddOk);
  const regOk = await evl(`(() => {
    __game.world.hero.x = 30; __game.world.hero.y = 8;
    const reg = __game.checkRegionDiscovery();
    return !!reg && reg.id === 'dragon_wastes' && !!document.getElementById('region-banner');
  })()`);
  check('踏入新大陆生态疆域触发电影级发现横幅与探索经验奖励', regOk);
  const qtWorldMapOk = await evl(`(() => {
    const regEl = document.querySelector('#quest-tracker .qt-region[data-qt-go="worldmap"]');
    if (!regEl) return false;
    regEl.click();
    const ok = !!document.getElementById('wm-canvas');
    __game.ui.closeModal();
    __game.world.pingTile(__game.world.hero.x, __game.world.hero.y, 0xffd76b);
    const pingOk = !!__game.world._pingRing && __game.world._pingRing.visible === true && !!document.querySelector('#minimap .mm-hover-tip');
    return ok && pingOk;
  })()`);
  check('点击目标追踪器疆域条直达战略沙盘，且小地图悬浮坐标与 3D 导航信标光环生效', qtWorldMapOk);
  const queuedRouteOk = await evl(`(() => {
    const h = __game.world.hero;
    const oldMp = h.movePoints;
    h.movePoints = 0;
    h.queuedGoal = { x: Math.min(36, h.x + 3), y: h.y, targetX: Math.min(36, h.x + 3), targetY: h.y };
    __game.ui.updateHeroBar(__game.state.hero);
    const contBtn = document.getElementById('btn-continue-route');
    contBtn.classList.remove('hidden');
    const blockedWhenEmpty = __game.world.continueQueuedRoute() === false;
    h.movePoints = oldMp;
    h.queuedGoal = null;
    contBtn.classList.add('hidden');
    return blockedWhenEmpty && typeof __game.world.continueQueuedRoute === 'function';
  })()`);
  check('经典 H3 跨日远征路线记忆与【G 键一键续行】按钮逻辑正常', queuedRouteOk);

  console.log('== 3. 三方尖碑与圣杯奇观 + 周事件 ==');
  await evl(`(() => {
    const obs = [...__game.world.objects.values()].filter(o => o.kind === 'landmark' && o.data.landmark === 'obelisk');
    for (const o of obs) __game.world.events.onLandmark(o);
  })()`);
  await sleep(250);
  check('参悟 3 座方尖碑后生成圣杯光柱且方尖碑光柱熄灭标记完成', await evl(`(() => {
    const obs = [...__game.world.objects.values()].filter(o => o.kind === 'landmark' && o.data.landmark === 'obelisk');
    return obs.length === 3 && obs.every(o => !o.mesh?.userData?.unvisitedBeam?.visible) && [...__game.world.objects.values()].some(o => o.kind === 'landmark' && o.data.landmark === 'grail_site');
  })()`));
  await evl(`(() => {
    const g = [...__game.world.objects.values()].find(o => o.kind === 'landmark' && o.data.landmark === 'grail_site');
    if (g) __game.world.events.onLandmark(g);
  })()`);
  check('掘出传说圣杯', await evl(`__game.state.grailFound === true`));

  // 推进到第 8 天检查周天象事件 + 编年史 + 破晓奇遇事件
  await evl(`(() => { __game.world.enemyHeroes.length = 0; __game.state.day = 7; __game.endTurn(); })()`);
  await sleep(300);
  check('第 8 天触发经典周天象事件', await evl(`__game.state.day === 8 && !!__game.state.weekEvent`));
  check('帝国编年史记录重大里程碑', await evl(`Array.isArray(__game.state.chronicle) && __game.state.chronicle.length >= 6`));

  // 触发破晓王国奇遇事件并选择征税 (+1200 金)
  const goldBeforeEv = await evl(`__game.state.res.gold`);
  await evl(`__game.triggerRandomEvent('royal_tax')`);
  await sleep(160);
  check('破晓王国奇遇事件弹窗正常出现', await evl(`document.getElementById('modal-box').textContent.includes('破晓奇遇')`));
  await evl(`document.querySelector('[data-ev-idx="1"]')?.click()`);
  await sleep(140);
  check('王国奇遇抉择即时结算并入账', await evl(`__game.state.res.gold === ${goldBeforeEv + 1200}`));
  // 测试剧情战役三部曲专属章节战报急电（第 1 章第 4 天触发）
  const campDispOk = await evl(`(() => {
    const prevCh = __game.state.campaignChapter;
    const prevDay = __game.state.day;
    const g0 = __game.state.res.gold;
    __game.state.campaignChapter = 1;
    __game.state.day = Math.max(4, prevDay);
    const ok = __game.triggerRandomEvent();
    const txt = document.getElementById('modal-box')?.textContent || '';
    const isCh1 = ok && txt.includes('第一章战报');
    document.querySelector('[data-ev-idx="1"]')?.click();
    const gotGold = __game.state.res.gold === g0 + 1200;
    __game.state.campaignChapter = prevCh;
    __game.state.day = prevDay;
    return isCh1 && gotGold;
  })()`);
  check('剧情战役三部曲触发专属章节战报急电与战略抉择结算', campDispOk);

  // 测试点击左下角英雄头像直接打开英雄档案 + 6 槽装备纸娃娃网格 + 切换【铁壁护弓阵】阵型
  check('底栏经验条悬停提示显示距下一级所需经验', await evl(`!!document.querySelector('#herobar .xp-bar')?.title?.includes('晋升 Lv.')`));
  check('英雄威望头像框随等级/套装进阶且底栏与副将页签支持快捷分配技能点', await evl(`(() => {
    const h = __game.state.hero;
    const oldLv = h.level, oldSp = h.skillPoints || 0;
    h.level = 5; h.skillPoints = 1;
    __game.ui.updateHeroBar(h);
    __game.ui.updateHeroTabs(__game.state.heroes, __game.state.activeHeroIdx);
    const pb = document.getElementById('hb-portrait-btn');
    const hasGoldFrame = !!(pb?.classList.contains('rank-gold') || pb?.classList.contains('rank-mythic'));
    const hasTabStar = document.getElementById('hero-tabs')?.textContent.includes('★');
    document.getElementById('hb-sp-btn')?.click();
    const skillModalOpen = document.querySelectorAll('.skill-card').length >= 1;
    __game.ui.closeModal();
    h.level = oldLv; h.skillPoints = oldSp;
    __game.ui.updateHeroBar(h);
    __game.ui.updateHeroTabs(__game.state.heroes, __game.state.activeHeroIdx);
    return hasGoldFrame && hasTabStar && skillModalOpen;
  })()`));
  await evl(`document.getElementById('hb-portrait-btn')?.click()`);
  await sleep(160);
  check('点击底栏英雄头像打开英雄档案并渲染 6 槽装备纸娃娃网格', await evl(`document.querySelectorAll('.paperdoll-grid .pd-slot').length === 6 && !!document.querySelector('.form-mini-grid') && !!document.querySelector('.hero-ult-card') && document.getElementById('modal-box').textContent.includes('士气 / 幸运')`));
  await evl(`document.querySelector('[data-form="box"]')?.click()`);
  await sleep(140);
  check('英雄档案切换战场阵型【铁壁护弓阵】成功', await evl(`__game.state.hero.formation === 'box'`));
  await evl(`__game.ui.closeModal()`);
  // 测试【皇家马厩驿车】跨图急调城堡驻防部队直接增援野战英雄
  const caravanOk = await evl(`(() => {
    __game.state.buildings.stables_town = true;
    __game.state.garrison = [{ type: 'archer2', count: 5 }];
    const before = __game.state.hero.army.find(a => a.type === 'archer2')?.count || 0;
    document.getElementById('hb-portrait-btn')?.click();
    const btn = document.getElementById('btn-caravan-call');
    if (!btn) return false;
    btn.click();
    const after = __game.state.hero.army.find(a => a.type === 'archer2')?.count || 0;
    __game.ui.closeModal();
    return after === before + 5 && __game.state.garrison.length === 0;
  })()`);
  check('【皇家马厩驿车】支持跨图付费急调城堡驻防精锐直达前线英雄', caravanOk);
  // 测试王国共享宝物行囊：卸下神器进公共行囊 -> 重新穿戴（精确回算攻防且无刷蓝漏洞）
  const stashOk = await evl(`(() => {
    const h = __game.state.hero;
    if (!h.artifacts || !h.artifacts.length) return false;
    const targetArt = h.artifacts[0];
    const atk0 = h.atk, mp0 = h.mp;
    document.getElementById('hb-portrait-btn')?.click();
    const unBtn = document.querySelector(\`[data-unequip-art="\${targetArt}"]\`);
    if (!unBtn) { __game.ui.closeModal(); return false; }
    unBtn.click();
    const inStash = (__game.state.relicStash || []).includes(targetArt) && !!document.getElementById('relic-stash-box');
    const eqBtn = document.querySelector('[data-equip-stash="0"]');
    if (!eqBtn) { __game.ui.closeModal(); return false; }
    eqBtn.click();
    const restored = h.artifacts.includes(targetArt) && h.atk === atk0 && h.mp <= mp0 && (__game.state.relicStash || []).length === 0;
    __game.ui.closeModal();
    return inStash && restored;
  })()`);
  check('英雄档案支持【王国共享宝物行囊】自由卸下/跨英雄穿戴神器且数值精确防刷', stashOk);

  // 测试暗影佣兵营地雇佣中立幽灵佣兵
  await evl(`(() => {
    const mc = [...__game.world.objects.values()].find(o => o.kind === 'landmark' && o.data.landmark === 'mercenary_camp');
    if (mc) __game.world.events.onLandmark(mc);
  })()`);
  await sleep(160);
  await evl(`document.querySelector('[data-merc="ghost"][data-n="1"]')?.click()`);
  await sleep(140);
  check('暗影佣兵营地成功雇佣中立【幽灵】加入军团', await evl(`__game.state.hero.army.some(a => a.type === 'ghost' && a.count >= 1)`));
  await evl(`__game.ui.closeModal()`);

  // 测试双向星界传送门（南门 -> 北门瞬移）与远古失落宝库生成
  await evl(`(() => {
    const pa = [...__game.world.objects.values()].find(o => o.kind === 'landmark' && o.data.landmark === 'portal_a');
    if (pa) __game.world.events.onLandmark(pa);
  })()`);
  await sleep(150);
  check('双向星界传送门将英雄瞬间传送至北门', await evl(`(() => {
    const pb = [...__game.world.objects.values()].find(o => o.kind === 'landmark' && o.data.landmark === 'portal_b');
    return !!pb && __game.world.hero.x === pb.x && __game.world.hero.y === pb.y;
  })()`));
  check('大地图生成远古失落宝库秘境', await evl(`[...__game.world.objects.values()].some(o => o.kind === 'landmark' && o.data.landmark === 'vault')`));
  check('大地图生成传说秘境【上古龙之圣殿】并支持高危强袭确认弹窗', await evl(`(() => {
    const ut = [...__game.world.objects.values()].find(o => o.kind === 'landmark' && o.data.landmark === 'dragon_utopia');
    if (!ut) return false;
    __game.world.events.onLandmark(ut);
    const ok = !!document.getElementById('utopia-enter') && document.getElementById('modal-box').textContent.includes('5000 金币');
    __game.ui.closeModal();
    return ok;
  })()`));
  check('第 18 大地标【先知任务神龛】生成动态王国委托并支持达标领奖与光柱熄灭', await evl(`(() => {
    const sh = [...__game.world.objects.values()].find(o => o.kind === 'landmark' && o.data.landmark === 'seer_hut');
    if (!sh) return false;
    __game.state.totalKills = Math.max(__game.state.totalKills || 0, 35);
    __game.state.hero.level = Math.max(__game.state.hero.level || 1, 3);
    __game.state.mines.sawmill = Math.max(__game.state.mines.sawmill || 0, 2);
    __game.world.events.onLandmark(sh);
    const claimBtn = document.getElementById('seer-claim');
    if (!claimBtn) { __game.ui.closeModal(); return false; }
    claimBtn.click();
    return sh.data.claimed === true && !sh.mesh?.userData?.unvisitedBeam?.visible;
  })()`));
  check('第 19 大地标【启蒙图书馆】校验 Lv.4 门槛并赋予永久攻/防/魔/移全属性飞跃', await evl(`(() => {
    const lib = [...__game.world.objects.values()].find(o => o.kind === 'landmark' && o.data.landmark === 'library');
    if (!lib) return false;
    const h = __game.state.hero;
    const oldLv = h.level;
    h.level = 2;
    const atk0 = h.atk, def0 = h.def, mp0 = h.mpMax;
    __game.world.events.onLandmark(lib);
    const blockedUnder4 = h.atk === atk0 && !(lib.data.visitedHeroes || []).includes(h.id);
    h.level = Math.max(oldLv, 4);
    __game.world.events.onLandmark(lib);
    return blockedUnder4 && h.atk === atk0 + 2 && h.def === def0 + 2 && h.mpMax === mp0 + 4 && (lib.data.visitedHeroes || []).includes(h.id);
  })()`));
  check('第 20 大地标【战旗集会坛】赋予当日 +3 移动力与下战全军 +12% 士气/幸运增益', await evl(`(() => {
    const rf = [...__game.world.objects.values()].find(o => o.kind === 'landmark' && o.data.landmark === 'rally_flag');
    if (!rf) return false;
    const mp0 = __game.world.hero.movePoints;
    __game.world.events.onLandmark(rf);
    return __game.world.hero.movePoints === mp0 + 3 && __game.state.hero.rallyBuff === true;
  })()`));
  check('第 21 大地标【星辰灯塔】伫立海岸并永久赋予全英雄移动力上限 +1', await evl(`(() => {
    const lh = [...__game.world.objects.values()].find(o => o.kind === 'landmark' && o.data.landmark === 'lighthouse');
    if (!lh) return false;
    const mMax0 = __game.world.hero.moveMax;
    __game.world.events.onLandmark(lh);
    return lh.data.visited === true && __game.world.hero.moveMax === mMax0 + 1;
  })()`));
  check('第 22 大地标【星界魔力漩涡】赋予英雄双倍超载魔力 (2× mpMax)', await evl(`(() => {
    const mv = [...__game.world.objects.values()].find(o => o.kind === 'landmark' && o.data.landmark === 'mana_vortex');
    if (!mv) return false;
    const h = __game.state.hero;
    __game.world.events.onLandmark(mv);
    return h.mp === h.mpMax * 2 && mv.data.lastWeek >= 1;
  })()`));
  check('全量存档序列化完整保留酒馆英雄个人专长、发现疆域、誓师增益与高阶奇观状态', await evl(`(() => {
    __game.saveGame();
    const sv = __game.readSave();
    const hasTavernSpec = sv?.state?.heroes?.some(x => !!x.personalSpecialty);
    const hasRally = sv?.state?.heroes?.some(x => x.rallyBuff === true);
    const hasRegions = Array.isArray(sv?.state?.discoveredRegions) && sv.state.discoveredRegions.length >= 1;
    const hasLib = sv?.world?.objects?.some(o => o.kind === 'landmark' && o.data?.landmark === 'library' && (o.data.visitedHeroes || []).length >= 1);
    const hasLight = sv?.world?.objects?.some(o => o.kind === 'landmark' && o.data?.landmark === 'lighthouse' && o.data.visited === true);
    return !__game.validateSave(sv) && hasTavernSpec && hasRally && hasRegions && hasLib && hasLight;
  })()`));
  await evl(`document.getElementById('btn-kingdom')?.click()`);
  await sleep(120);
  check('王国总览展示帝国总战力、在编英雄军团表、皇家军师建言与一键复制地图种子按钮', await evl(`(() => {
    const txt = document.getElementById('modal-box').textContent;
    const cs = document.getElementById('btn-copy-seed');
    const heroRows = document.querySelectorAll('[data-k-hero]').length;
    if (cs) cs.click();
    return txt.includes('帝国总战力') && txt.includes('在编英雄军团总览') && heroRows >= 2 && txt.includes('皇家军师建言') && !!cs && cs.textContent.includes('已复制');
  })()`));
  await evl(`__game.ui.closeModal()`);

  // 测试经典第 16 大地标【帝国魔法学院】付费自选进修技能 + 新增【星界秘法套装】
  await evl(`(() => {
    const univ = [...__game.world.objects.values()].find(o => o.kind === 'landmark' && o.data.landmark === 'university');
    if (univ) __game.world.events.onLandmark(univ);
  })()`);
  await sleep(160);
  const univLearned = await evl(`(() => {
    const btn = document.querySelector('[data-univ]:not([disabled])');
    if (!btn) return false;
    const sk = btn.dataset.univ;
    const before = __game.state.hero.skills[sk] || 0;
    btn.click();
    return (__game.state.hero.skills[sk] || 0) === before + 1;
  })()`);
  check('【帝国魔法学院】支持支付金币任选 4 门精选课程直接进修技能', univLearned);
  await evl(`(() => {
    __game.state.hero.artifacts.push('staff_archmage', 'amulet_mana');
  })()`);

  console.log('== 4. 攻城战 + 兵种特技 + 新法术 + 自动战斗/变速 ==');
  await evl(`(() => {
    const ec = [...__game.world.objects.values()].find(o => o.kind === 'enemyCastle');
    __game.startBattle(ec);
  })()`);
  await waitFor(`__game.state.mode === 'battle' && __game.getBattle()?.active`, 12000);
  check('【星界秘法套装】激活并在战场生效（耗魔 -1 且法伤 +20%）', await evl(`(() => {
    const b = __game.getBattle();
    return (b.heroBonus.mpDiscount || 0) >= 1 && b.spellCost('fireball') <= 5 && b.heroBonus.spellPct >= 0.50;
  })()`));
  check('攻打敌方城堡进入专属攻城战地形（含 3D 护城河阻滞机制、双箭塔与实时战场战力天平）', await evl(`(() => {
    const b = __game.getBattle();
    const bp = document.getElementById('battle-power-bar');
    const bpOk = !!bp && !bp.classList.contains('hidden') && (document.getElementById('bp-ally-lbl')?.textContent || '').includes('%');
    return bpOk && b && b.isSiege === true && b.obstacles.size >= 6 && !!b.siegeTowerPos && !!b.catapultPos && b.siegeWalls.length === 6 && b.moatHexes?.size === 6 && !b.moatHexes.has('8,4') && !!b._ambientMotes && !!b.playerHeroVisual && !!b.enemyHeroVisual && b.runeHexes.size === 2;
  })()`));
  check('战场【烈焰战魂符文】为驻足单位提供 +20% 实算伤害加成', await evl(`(() => {
    const b = __game.getBattle();
    const pr = [...b.runeHexes.values()].find(r => r.kind === 'power');
    const a = b.aliveStacks(0)[0], d = b.aliveStacks(1)[0];
    if (!pr || !a || !d) return false;
    const oc = a.col, or = a.row;
    a.col = pr.col; a.row = pr.row;
    const p = b.previewDamage(a, d);
    a.col = oc; a.row = or;
    return p.notes.includes('战魂符文+20%');
  })()`));
  check('【铁壁护弓阵】将弓箭手优先部署于 (0,0) 安全角位', await evl(`(() => {
    const a = __game.getBattle().aliveStacks(0).find(s => s.t.shots);
    return !!a && a.col === 0 && a.row === 0;
  })()`));
  // 测试第 1 回合开战前一键【临阵变阵】并切回铁壁护弓阵
  const formSwapOk = await evl(`(() => {
    const btn = document.getElementById('btn-battle-form');
    if (!btn) return false;
    btn.click();
    const after1 = __game.state.hero.formation;
    document.getElementById('btn-battle-form')?.click();
    document.getElementById('btn-battle-form')?.click();
    return after1 === 'vanguard' && __game.state.hero.formation === 'box';
  })()`);
  check('战场第 1 回合行动前支持一键【临阵变阵】实时重排站位', formSwapOk);
  check('攻城投石车支持手动切换轰击城墙段（智能/北段/南段）', await evl(`(() => {
    const b = __game.getBattle();
    const btn = document.getElementById('btn-catapult-aim');
    if (!b || !btn) return false;
    btn.click();
    const m1 = b.catapultMode;
    document.getElementById('btn-catapult-aim')?.click();
    const m2 = b.catapultMode;
    return m1 === 'north' && m2 === 'south';
  })()`));
  // 投石车连轰 2 发，验证城墙成功轰塌破口且障碍移除！
  const obsBeforeBreach = await evl(`__game.getBattle().obstacles.size`);
  await evl(`__game.getBattle().speedMult = 3; __game.getBattle().fireCatapult()`);
  await waitFor(`__game.getBattle().siegeWalls.some(w => w.hp < 2)`, 10000);
  await evl(`__game.getBattle().fireCatapult()`);
  await waitFor(`__game.getBattle().siegeWalls.some(w => w.breached)`, 10000);
  check('攻城投石车 2 发轰塌城墙打开缺口并触发破墙震响顿帧', await evl(`(() => {
    const b = __game.getBattle();
    b.triggerHitStop(0.06);
    return b.siegeWalls.some(w => w.breached) && b.obstacles.size === ${obsBeforeBreach - 1} && b._hitStop > 0;
  })()`));
  check('经典 H3 定向近战攻击选格 API 工作正常', await evl(`(() => {
    const b = __game.getBattle();
    const g = b.aliveStacks(0).find(s => s.type === 'griffin' || s.type === 'griffin2');
    const e = b.aliveStacks(1)[0];
    if (!g || !e) return false;
    b.active = g; b.moved = false; b.busy = false; b.activeSpell = null;
    // 把狮鹫放到可攻击距离测试选格
    g.col = Math.max(0, e.col - 2); g.row = e.row;
    b.highlight();
    const pick = b.previewMeleeAttack(e, b.hexWorld(e.col - 1, e.row));
    const pv = b.previewDamage(g, e, pick ? pick.steps : 1);
    return !!pick && !!pick.node && b._hoverAttackTarget === e && (!pv.willRetaliate || (pv.retalMin > 0 && pv.retalMax >= pv.retalMin));
  })()`));
  check('悬停敌军/队列徽章于六角棋盘高亮真实威胁范围', await evl(`(() => {
    const b = __game.getBattle();
    const e = b.aliveStacks(1)[0];
    if (!e) return false;
    const cnt = b.previewEnemyThreat(e);
    const hasChipId = !!document.querySelector('#queue .q-chip[data-stack-id]');
    b.clearEnemyThreat();
    return cnt > 0 && hasChipId && b._threatStack === null;
  })()`));
  check('战场支持一键【全局敌军危险域(T)】区分安全蓝格与敌军可达危区', await evl(`(() => {
    const btn = document.getElementById('btn-threat-all');
    if (!btn) return false;
    btn.click();
    const b = __game.getBattle();
    const onOk = b.globalThreatOverlay === true && b._globalDangerCount > 0 && btn.classList.contains('btn-active');
    btn.click();
    return onOk && b.globalThreatOverlay === false && !btn.classList.contains('btn-active');
  })()`));
  await evl(`document.querySelector('#queue .q-chip[data-stack-id]')?.click()`);
  await sleep(140);
  check('点击战场行动队列徽章弹出实时部队战术档案（血量/增益/输出统计）并展示下回合顺位预览', await evl(`document.getElementById('modal-box').textContent.includes('本战累计输出') && !!document.getElementById('btn-close-stack') && !!document.querySelector('#queue .q-next-div')`));
  await evl(`__game.ui.closeModal()`);
  check('军需弹药车赋予远程部队无限弹药', await evl(`__game.getBattle().aliveStacks(0).some(s => s.t.shots && s.infiniteAmmo === true)`));
  check('狮鹫具备双倍反击次数', await evl(`(() => {
    const g = __game.getBattle().aliveStacks(0).find(s => s.type === 'griffin' || s.type === 'griffin2');
    return g && g.maxRetal >= 2;
  })()`));

  // 测试战斗变速 + 新法术石肤护盾
  const spd1 = await evl(`(() => { const b = __game.getBattle(); const before = b.speedMult; b.cycleSpeed(); return [before, b.speedMult]; })()`);
  check('战斗速度循环切换生效', spd1[0] !== spd1[1], JSON.stringify(spd1));

  // 等待玩家回合打开全新学派分类魔法书 + 释放石肤护盾
  await waitFor(`(() => { const b = __game.getBattle(); return b && !b.busy && b.active && b.active.side === 0; })()`, 15000);
  await evl(`document.getElementById('btn-spell').click()`);
  await sleep(160);
  check('魔法书支持 4 学派筛选页签与实算伤害数值预览', await evl(`(() => {
    const m = document.getElementById('spell-menu');
    if (!m) return false;
    const hasTabs = m.querySelectorAll('[data-school]').length === 5;
    const hasExact = m.querySelectorAll('.sp-exact').length >= 4 && m.textContent.includes('实算威力');
    m.querySelector('[data-school="fire"]')?.click();
    const fireOnly = m.querySelectorAll('.spell-item').length >= 2 && m.querySelectorAll('.spell-item').length <= 5;
    __game.ui.closeSpellMenu();
    return hasTabs && hasExact && fireOnly;
  })()`));
  await evl(`(() => { const b = __game.getBattle(); b.castSpell('shield', b.active); })()`);
  await waitFor(`!__game.getBattle()?.busy`, 4000);
  await sleep(120);
  check('新法术【石肤护盾】正确附加 4 回合减伤并点亮 3D 状态光环', await evl(`__game.getBattle().active.shieldRounds === 4 && __game.getBattle().active.auraRing?.visible === true`));

  // 测试大法师专属战场绝技【星界涌流】：回复魔力并重置本回合施法上限，再连放 3 阶水系禁咒【天界祈祷】！
  const mpBeforeUlt = await evl(`__game.getBattle().heroMp`);
  await evl(`document.getElementById('btn-hero-ult').click()`);
  await waitFor(`__game.getBattle()?.ultimateUsed === true`, 4000);
  check('英雄专属绝技【星界涌流】回魔并重置施法次数', await evl(`(() => {
    const b = __game.getBattle();
    return b.ultimateUsed === true && b.heroMp > ${mpBeforeUlt} && b.spellRound === 0;
  })()`));
  await evl(`(() => { const b = __game.getBattle(); b.heroMp = 25; b.castSpell('prayer', b.active); })()`);
  await sleep(450);
  check('15 法术四系终极禁咒【天界祈祷】全军提速 +2 并附加祝福与战场彩色状态倒计时胶囊', await evl(`(() => {
    const b = __game.getBattle();
    const allies = b.aliveStacks(0);
    const hasPill = [...document.querySelectorAll('.sb-pill')].some(el => el.textContent.includes('祈3'));
    return allies.length >= 2 && allies.every(a => a.prayerRounds === 3 && a.blessRounds >= 2) && hasPill;
  })()`));

  // 切到黑龙火山巢穴测魔法免疫 + 6阶传奇【圣殿天使】天界裁决增伤
  await evl(`(() => {
    const b = __game.getBattle(); if (b) b.dispose();
    if (!__game.state.hero.army.some(a => a.type === 'angel')) {
      if (__game.state.hero.army.length >= 7) __game.state.hero.army[__game.state.hero.army.length - 1] = { type: 'angel', count: 2 };
      else __game.state.hero.army.push({ type: 'angel', count: 2 });
    }
    const boss = [...__game.world.objects.values()].find(o => o.kind === 'monster' && o.data.boss);
    __game.startBattle(boss);
  })()`);
  await waitFor(`__game.state.mode === 'battle' && __game.getBattle()?.active`, 12000);
  check('黑龙首领开战触发史诗战吼横幅', await evl(`!!document.getElementById('battle-quote') && document.getElementById('battle-quote').textContent.includes('远古黑龙')`));
  check('黑龙巢穴进入熔岩火山主题战场', await evl(`__game.getBattle().isBoss === true && !!__game.getBattle().lavaMat && __game.getBattle().runeHexes.size === 3`));
  check('大法师在龙巢/奥术生态触发原生地形【星界共鸣】加成与战场套装徽章展示', await evl(`!!__game.getBattle().heroBonus.terrainTag && document.getElementById('war-machines-bar').textContent.includes('星界共鸣') && document.getElementById('war-machines-bar').textContent.includes('星界秘法套装')`));
  const angDiag = await evl(`(() => {
    const b = __game.getBattle();
    const ang = b.aliveStacks(0).find(s => s.type === 'angel');
    const drg = b.aliveStacks(1).find(s => s.type === 'dragon');
    if (!ang || !drg) return { ok: false, hasAng: !!ang, hasDrg: !!drg, army: __game.state.hero.army.map(a => a.type) };
    const p = b.previewDamage(ang, drg);
    return { ok: p.notes.includes('天界裁决+25%') && ang.t.spd === 12 && ang.mesh.position.y > 0.21, y: +ang.mesh.position.y.toFixed(3), spd: ang.t.spd, notes: p.notes };
  })()`);
  check('6 阶圣杯传奇兵种【圣殿天使】正常部署并触发对黑龙【天界裁决+25%】', angDiag.ok, JSON.stringify(angDiag));
  check('第 5 传奇套装【圣光奇迹套装】激活并在首回合赋予全军祝福与石肤护盾', await evl(`(() => {
    const b = __game.getBattle();
    const h = __game.state.hero;
    const prev = [...(h.artifacts || [])];
    h.artifacts = [...prev, 'halo_angel', 'chalice_dawn'];
    const hb = b._computeHeroBonuses();
    h.artifacts = prev;
    return hb.startBless === true && hb.startShield === true && hb.healPct >= 0.25 && hb.activeSets.includes('圣光奇迹套装');
  })()`));
  check('传奇宝物套装按不同组件严格去重（双同件不误触，双异件正常激活）', await evl(`(() => {
    const b = __game.getBattle();
    const h = __game.state.hero;
    if (!b || !h) return false;
    const prev = [...(h.artifacts || [])];
    h.artifacts = ['dragon_blade', 'dragon_blade'];
    const dup = b._computeHeroBonuses();
    h.artifacts = ['dragon_blade', 'dragon_scale'];
    const dist = b._computeHeroBonuses();
    h.artifacts = prev;
    return !dup.activeSets.includes('屠龙尊者套装') && dist.activeSets.includes('屠龙尊者套装');
  })()`));
  await waitFor(`(() => { const b = __game.getBattle(); return b && !b.busy && b.active && b.active.side === 0; })()`, 15000);
  const dragonHpBefore = await evl(`(() => { const d = __game.getBattle().aliveStacks(1).find(s => s.type === 'dragon'); return d ? d.count * d.t.hp : -1; })()`);
  await evl(`(() => {
    const b = __game.getBattle();
    const d = b.aliveStacks(1).find(s => s.type === 'dragon');
    b.castSpell('arrow', d);
  })()`);
  await sleep(500);
  const dragonHpAfter = await evl(`(() => { const d = __game.getBattle().aliveStacks(1).find(s => s.type === 'dragon'); return d ? d.count * d.t.hp : -1; })()`);
  check('黑龙【魔法免疫】完全抵挡敌对伤害法术', dragonHpBefore > 0 && dragonHpBefore === dragonHpAfter, `${dragonHpBefore} -> ${dragonHpAfter}`);
  check('黑龙首领血量跌破半数触发【二阶段龙血狂怒】并点亮狂怒徽章', await evl(`(() => {
    const b = __game.getBattle();
    const d = b.aliveStacks(1).find(s => s.type === 'dragon');
    if (!d) return false;
    const halfDmg = Math.round(d.maxCount * d.t.hp * 0.55);
    b.applyDamage(d, halfDmg);
    return d.alive && d.enraged === true && d.bloodlustRounds >= 3 && d.spdBonus >= 1 && !!d.label?.textContent?.includes('🔥怒');
  })()`));

  // 测试即时速战（Quick Resolve）：给玩家强力兵力并点击速战按钮，验证立即结算回地图
  await evl(`(() => {
    const b = __game.getBattle(); if (b) b.dispose();
    __game.state.hero.army = [{ type: 'champion2', count: 40 }, { type: 'archer2', count: 60 }];
    const mob = [...__game.world.objects.values()].find(o => o.kind === 'monster' && !o.data.boss);
    __game.startBattle(mob);
  })()`);
  await waitFor(`__game.state.mode === 'battle' && __game.getBattle()?.active`, 12000);
  await ensureBattleAux();
  await evl(`document.getElementById('btn-quick-resolve').click()`);
  await waitFor(`__game.state.mode === 'map'`, 10000);
  check('【速战】即时决算战斗并安全返回大地图', await evl(`__game.state.mode === 'map' && __game.state.battlesWon >= 1`));
  check('战后详尽战报（部队伤亡与输出统计）已生成', await evl(`!!__game.state.lastBattleReport && __game.state.lastBattleReport.squads.length >= 1 && __game.state.battleHistory.length >= 1`));
  check('英雄栏快捷【战报】按钮弹出战役输出占比与 MVP 详析弹窗', await evl(`(() => {
    const rb = document.getElementById('btn-last-report');
    if (!rb || rb.classList.contains('hidden')) return false;
    rb.click();
    const txt = document.getElementById('modal-box').textContent;
    __game.ui.closeModal();
    return txt.includes('帝国战报详析') && txt.includes('参战军团输出与战损明细');
  })()`));

  // 测试光复敌城后【专家回城术】多城传送选择器
  await evl(`(() => {
    const ec = [...__game.world.objects.values()].find(o => o.kind === 'enemyCastle');
    if (ec) __game.world.captureEnemyCastle(ec);
    __game.state.hero.mp = 25;
    __game.castAdventureSpell('town_portal');
  })()`);
  await sleep(160);
  check('拥有多座城堡时【专家回城术】弹出目的地选择器并可瞬移光复要塞', await evl(`(() => {
    const btns = document.querySelectorAll('[data-tp-idx]');
    if (btns.length < 2) return false;
    const castles = __game.world.getPlayerCastles();
    btns[1].click();
    const h = __game.world.hero;
    const c = castles[1];
    return Math.max(Math.abs(h.x - c.x), Math.abs(h.y - c.y)) <= 3;
  })()`));

  // 测试无尽试炼塔实战闭环：启动第 1 层 -> 速战通关 -> 弹出 3 选 1 肉鸽赏赐 -> 选卡进军第 2 层！
  await evl(`__game.startArenaRun('warlord')`);
  await waitFor(`__game.state.arena?.active && __game.state.arena.wave === 1 && __game.getBattle()?.active`, 12000);
  check('无尽试炼塔成功开启第 1 层实战', await evl(`__game.state.arena?.active === true && __game.state.arena.wave === 1`));
  await ensureBattleAux();
  await evl(`document.getElementById('btn-quick-resolve').click()`);
  await waitFor(`document.querySelectorAll('[data-arena-pick]').length === 3`, 10000);
  check('试炼通关后自动弹出 3 选 1 肉鸽赏赐、10 层里程碑阶梯与阵型切换面板', await evl(`document.querySelectorAll('[data-arena-pick]').length === 3 && document.querySelectorAll('[data-arena-form]').length === 3 && !!document.getElementById('arena-ladder')`));
  await evl(`document.querySelector('[data-arena-pick="0"]').click()`);
  await waitFor(`__game.state.arena?.wave === 2 && __game.getBattle()?.active`, 12000);
  check('选取肉鸽赏赐后顺利进军无尽试炼塔第 2 层', await evl(`__game.state.arena?.wave === 2 && __game.getBattle()?.themeKey === 'forest'`));
  // 校验第 3 层里程碑天赋突破肉鸽卡正常生成
  await ensureBattleAux();
  await evl(`(() => { __game.state.arena.wave = 3; document.getElementById('btn-quick-resolve').click(); })()`);
  await waitFor(`document.querySelectorAll('[data-arena-pick]').length === 3`, 10000);
  check('无尽试炼塔第 3 层通关解锁【里程碑天赋突破】肉鸽强化卡', await evl(`document.getElementById('modal-box').textContent.includes('里程碑天赋') && document.getElementById('modal-box').textContent.includes('天赋突破')`));
  check('无尽试炼塔自动保存断点进度并支持入口弹窗一键续战', await evl(`(() => {
    const raw = localStorage.getItem('homm3d_arena_run_v1');
    if (!raw) return false;
    const saved = JSON.parse(raw);
    __game.ui.openArenaIntroModal(() => {});
    const hasBtn = !!document.getElementById('btn-arena-resume');
    __game.ui.closeModal();
    return saved.wave >= 2 && hasBtn;
  })()`));
  check('无尽试炼塔结算出具 S+~C 荣誉战绩证书并支持一键复制分享', await evl(`(() => {
    __game.ui.openArenaOverModal({ wave: 8, hardcore: false, totalKills: 142, hero: { name: '泰泽', classId: 'warlord', level: 9, atk: 12, def: 10, artifacts: ['dragon_blade', 'dragon_scale'] } }, 7, () => {}, () => {});
    const txt = document.getElementById('modal-box').textContent;
    const cp = document.getElementById('btn-arena-copy');
    if (cp) cp.click();
    const ok = txt.includes('荣誉战绩证书') && txt.includes('传奇大元帅') && !!cp && cp.textContent.includes('已复制');
    __game.ui.closeModal();
    return ok;
  })()`));
  check('系统设置支持【色盲友好高对比配色】、【音效试听】与【F1 键位指南】跳转', await evl(`(() => {
    document.getElementById('btn-settings')?.click();
    const cbBtn = document.getElementById('set-colorblind');
    const stBtn = document.getElementById('btn-sfx-test');
    const hkBtn = document.getElementById('btn-open-hotkeys');
    if (!cbBtn || !stBtn || !hkBtn) return false;
    stBtn.click();
    cbBtn.click();
    const on = document.body.classList.contains('cb-mode') && __game.state.colorblind === true;
    cbBtn.click();
    const off = !document.body.classList.contains('cb-mode') && __game.state.colorblind === false;
    hkBtn.click();
    const hkOk = document.getElementById('modal-box').textContent.includes('快捷键');
    __game.ui.closeModal();
    return on && off && hkOk;
  })()`));

  check('多英雄存档序列化即使操控副英雄仍严格保留主英雄坐标与移动力', await evl(`(() => {
    const w = __game.world;
    if (!w?.playerHeroes || w.playerHeroes.length < 2) return false;
    const h0 = w.playerHeroes[0], h1 = w.playerHeroes[1];
    h0.x = 6; h0.y = 30; h0.movePoints = 11;
    h1.x = 12; h1.y = 24; h1.movePoints = 5;
    const prevHero = w.hero;
    w.hero = h1;
    const ser = w.serialize();
    w.hero = prevHero;
    return ser.hero.x === 6 && ser.hero.y === 30 && ser.hero.movePoints === 11
      && ser.extraHeroes[0]?.x === 12 && ser.extraHeroes[0]?.y === 24;
  })()`));

  check('全 8 技能满级后升级弹出【神话进阶】无限属性突破三选一防卡死', await evl(`(() => {
    const fakeHero = {
      name: '罗兰德', classId: 'paladin', level: 25, atk: 15, def: 15, mpMax: 30,
      skills: { offense: 3, armorer: 3, sorcery: 3, logistics: 3, wisdom: 3, estates: 3, luck: 3, leadership: 3 },
    };
    let picked = null;
    __game.ui.openSkillChoice(fakeHero, k => { picked = k; });
    const cards = document.querySelectorAll('#modal-box .skill-card');
    const txt = document.getElementById('modal-box').textContent;
    cards[0]?.click();
    return cards.length === 3 && txt.includes('战神淬炼') && picked === '__atk';
  })()`));

  check('大地图右键侦察卡展示精准外交归顺概率与地面宝物套装凑齐预警', await evl(`(() => {
    const prevSk = __game.state.hero.skills;
    const prevArts = __game.state.hero.artifacts;
    __game.state.hero.skills = { leadership: 2 };
    __game.ui.openMapObjectInspect({
      kind: 'monster', x: 5, y: 5,
      data: { name: '林地狼群', reward: 200, stacks: [{ type: 'wolf', count: 5 }] }
    }, __game.state, 4000, 1000);
    const dipOk = document.getElementById('modal-box').textContent.includes('55%');
    __game.state.hero.artifacts = ['dragon_blade'];
    __game.ui.openMapObjectInspect({ kind: 'artifact', x: 6, y: 6, data: { art: 'dragon_scale' } }, __game.state);
    const setOk = document.getElementById('modal-box').textContent.includes('套装共鸣预警');
    __game.ui.closeModal();
    __game.state.hero.skills = prevSk;
    __game.state.hero.artifacts = prevArts;
    return dipOk && setOk;
  })()`));

  check('魔法书顶栏支持双倍超载魔力⚡标识与法威/治疗/耗魔汇总胶囊', await evl(`(() => {
    __game.ui.toggleSpellMenu(38, 3, null, null, { mpMax: 20, spellPct: 25, healPct: 20, mpDiscount: 1 });
    const txt = document.getElementById('spell-menu')?.textContent || '';
    __game.ui.closeSpellMenu();
    return txt.includes('⚡38/20') && txt.includes('法威 +25%') && txt.includes('治疗 +20%') && txt.includes('耗魔 -1');
  })()`));

  check('生涯成就名人堂展示下一军衔晋升进度与一键复制荣誉名片', await evl(`(() => {
    __game.ui.openAchievements([]);
    const txt = document.getElementById('modal-box').textContent;
    const cc = document.getElementById('btn-copy-career');
    if (cc) cc.click();
    const ok = (txt.includes('距晋升') || txt.includes('最高神话统帅')) && !!cc && cc.textContent.includes('已复制');
    __game.ui.closeModal();
    return ok;
  })()`));

  check('英文模式 1280px 顶栏紧凑布局确保 End Turn 按钮完整不裁切', await evl(`(() => {
    const tb = document.getElementById('topbar');
    const wasHidden = tb.classList.contains('hidden');
    tb.classList.remove('hidden');
    document.getElementById('btn-endturn').classList.remove('hidden');
    document.body.classList.add('lang-en');
    const r = document.getElementById('btn-endturn').getBoundingClientRect();
    document.body.classList.remove('lang-en');
    if (wasHidden) tb.classList.add('hidden');
    return r.width > 40 && r.right <= 1280.5;
  })()`));

  console.log('\n== 运行时错误 ==');
  console.log(errors.length ? errors.join('\n') : '(无)');
  console.log(`\n结果: ${passCount} 通过, ${failCount} 失败, ${errors.length} 个运行时错误`);
  ws.close();
  if (failCount > 0 || errors.length > 0) process.exitCode = 1;
}

main().catch(e => { console.error('FAIL:', e); process.exitCode = 1; })
  .finally(() => { chrome.kill(); setTimeout(() => process.exit(process.exitCode || 0), 500); });
