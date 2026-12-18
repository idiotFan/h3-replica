// ================= 王国随机奇遇与抉择事件系统（类似十字军之王 / H3 传说事件） =================
// 每隔数日破晓有概率触发，赋予每局游戏独一无二的故事感与策略抉择

export const KINGDOM_EVENTS = [
  {
    id: 'wandering_merchant',
    title: '神秘星界行商',
    icon: 'trophy',
    desc: '一位身披星纹斗篷的远方行商抵达营地，愿以优惠价出让一件尘封的传奇宝物。',
    choices: [
      {
        id: 'buy_art',
        label: '购入传奇宝物',
        costText: '花费 1200 金币',
        desc: '随机获得一件尚未拥有的稀有/史诗宝物并立刻装备',
        canPick: (state) => state.res.gold >= 1200,
        apply: (state, ctx) => {
          state.res.gold -= 1200;
          const artKey = ctx.grantRandomArtifact();
          return artKey ? `向星界行商购得传奇宝物【${artKey}】！` : '宝库已满，行商赠予 500 经验作为回礼！';
        },
      },
      {
        id: 'trade_lore',
        label: '交换旅途见闻',
        costText: '免费',
        desc: '当前英雄获得 +180 经验并回复全部魔法值',
        canPick: () => true,
        apply: (state, ctx) => {
          state.hero.mp = Math.max(state.hero.mp, state.hero.mpMax);
          ctx.grantXp(180);
          return '与星界行商彻夜长谈：经验 +180，魔力完全恢复！';
        },
      },
    ],
  },
  {
    id: 'dwarf_smith',
    title: '流浪矮人锻造大师',
    icon: 'sword',
    desc: '矮人大师路经军营，提出可以为你重铸军团锋刃或传授采矿秘术。',
    choices: [
      {
        id: 'forge_weapons',
        label: '重铸军团神兵',
        costText: '花费 700 金币',
        desc: '当前英雄永久 攻击 +1，全军士气大振',
        canPick: (state) => state.res.gold >= 700,
        apply: (state) => {
          state.res.gold -= 700;
          state.hero.atk += 1;
          return '矮人大师为全军重铸锋刃：英雄永久攻击 +1！';
        },
      },
      {
        id: 'mining_secret',
        label: '请教精矿冶炼',
        costText: '免费',
        desc: '立即获得 矿石 +6 与 木材 +4',
        canPick: () => true,
        apply: (state) => {
          state.res.ore += 6;
          state.res.wood += 4;
          return '习得矮人采掘秘术：矿石 +6、木材 +4！';
        },
      },
    ],
  },
  {
    id: 'elf_scouts',
    title: '林间翡翠斥候求援',
    icon: 'bow',
    desc: '一队躲避暗影追杀的林间弓手请求庇护，他们愿以精湛箭术或敌情地图作为回报。',
    choices: [
      {
        id: 'recruit_elves',
        label: '收编林间神射',
        costText: '花费 450 金币',
        desc: '立即获得 弓箭手 x8 加入当前英雄军团',
        canPick: (state) => state.res.gold >= 450 && (state.hero.army.some(a => a.type === 'archer') || state.hero.army.length < 7),
        apply: (state) => {
          state.res.gold -= 450;
          const ex = state.hero.army.find(a => a.type === 'archer');
          if (ex) ex.count += 8; else state.hero.army.push({ type: 'archer', count: 8 });
          return '林间斥候宣誓效忠：弓箭手 x8 加入军团！';
        },
      },
      {
        id: 'scout_map',
        label: '赠予盘缠换取军图',
        costText: '免费',
        desc: '驱散英雄周围 12 格战争迷雾，并获 经验 +120',
        canPick: () => true,
        apply: (state, ctx) => {
          ctx.revealAround(12);
          ctx.grantXp(120);
          return '获得林间斥候手绘军图：周围 12 格迷雾驱散，经验 +120！';
        },
      },
    ],
  },
  {
    id: 'royal_tax',
    title: '王国季初奏折',
    icon: 'crown',
    desc: '财政大臣呈上季度税册：减免赋税可激励乡勇从军，征收军费则可充盈国库。',
    choices: [
      {
        id: 'levy_troops',
        label: '轻徭薄赋·号召义勇',
        costText: '免费',
        desc: '免费征召 12 名枪兵（若已升级兵营则为精锐枪兵）',
        canPick: (state) => {
          const t = state.barracksUpgraded ? 'pikeman2' : 'pikeman';
          return state.hero.army.some(a => a.type === t) || state.hero.army.length < 7;
        },
        apply: (state) => {
          const t = state.barracksUpgraded ? 'pikeman2' : 'pikeman';
          const ex = state.hero.army.find(a => a.type === t);
          if (ex) ex.count += 12; else state.hero.army.push({ type: t, count: 12 });
          return `民心归附！免费征召 ${t === 'pikeman2' ? '精锐枪兵' : '枪兵'} x12！`;
        },
      },
      {
        id: 'collect_tax',
        label: '征收王国特别军税',
        costText: '免费',
        desc: '国库立即充盈：金币 +1200',
        canPick: () => true,
        apply: (state) => {
          state.res.gold += 1200;
          return '特别军税入库：金币 +1200！';
        },
      },
    ],
  },
  {
    id: 'griffin_nest',
    title: '悬崖狮鹫遇险',
    icon: 'fly',
    desc: '侦察兵发现几只年轻狮鹫被枯木困于断崖，及时施救必将赢得天空霸主的信任。',
    choices: [
      {
        id: 'save_griffins',
        label: '架设木桥解救狮鹫',
        costText: '消耗 4 木材',
        desc: '3 只狮鹫感恩加入当前英雄麾下！',
        canPick: (state) => state.res.wood >= 4 && (state.hero.army.some(a => a.type === 'griffin') || state.hero.army.length < 7),
        apply: (state) => {
          state.res.wood -= 4;
          const ex = state.hero.army.find(a => a.type === 'griffin');
          if (ex) ex.count += 3; else state.hero.army.push({ type: 'griffin', count: 3 });
          return '成功救出悬崖狮鹫：狮鹫 x3 展翅追随！';
        },
      },
      {
        id: 'blessing_wind',
        label: '遥祝乘风·整军疾行',
        costText: '免费',
        desc: '当前英雄永久 防御 +1 且今日移动力 +3',
        canPick: () => true,
        apply: (state, ctx) => {
          state.hero.def += 1;
          ctx.addMove(3);
          return '山风相助：英雄永久防御 +1，今日移动力 +3！';
        },
      },
    ],
  },
  {
    id: 'sunken_caravan',
    title: '沉没的商船遗骸',
    icon: 'gold',
    desc: '退潮露出一艘搁浅在暗礁上的王国古商船，船舱里似乎还封存着成箱金币与优质橡木。',
    choices: [
      {
        id: 'salvage_gold',
        label: '打捞沉船宝库',
        costText: '免费',
        desc: '立即获得 金币 +1400 与 经验 +80',
        canPick: () => true,
        apply: (state, ctx) => {
          state.res.gold += 1400;
          ctx.grantXp(80);
          return '打捞商船宝库：获得金币 +1400、经验 +80！';
        },
      },
      {
        id: 'salvage_mats',
        label: '拆解船木与铁锚',
        costText: '免费',
        desc: '立即获得 木材 +8 与 矿石 +6，加速雄城建设',
        canPick: () => true,
        apply: (state) => {
          state.res.wood += 8;
          state.res.ore += 6;
          return '收集优质船木与精铁：木材 +8、矿石 +6！';
        },
      },
    ],
  },
  {
    id: 'arcane_comet',
    title: '星界彗星划过天际',
    icon: 'book',
    desc: '一道蔚蓝彗尾照亮破晓苍穹，魔力潮汐涌动！法师们请求举行仪式汲取星界伟力。',
    choices: [
      {
        id: 'comet_ritual',
        label: '举行星界汲魔仪式',
        costText: '花费 500 金币',
        desc: '当前英雄魔力上限永久 +4，并提前领悟一项 2 阶强力法术',
        canPick: (state) => state.res.gold >= 500,
        apply: (state) => {
          state.res.gold -= 500;
          state.hero.mpMax += 4;
          state.hero.mp = Math.max(state.hero.mp + 4, state.hero.mpMax);
          const sp = ['frost', 'blind'].find(k => !(state.unlockedSpells || []).includes(k));
          if (sp) { state.unlockedSpells = state.unlockedSpells || []; state.unlockedSpells.push(sp); }
          return `星界仪式圆满！魔力上限 +4${sp ? `，并领悟【${sp === 'frost' ? '寒冰之环' : '失明术'}】` : ''}！`;
        },
      },
      {
        id: 'comet_inspire',
        label: '观星誓师·鼓舞全军',
        costText: '免费',
        desc: '当前英雄获得 +220 经验，并立即补满魔法值',
        canPick: () => true,
        apply: (state, ctx) => {
          state.hero.mp = Math.max(state.hero.mp, state.hero.mpMax);
          ctx.grantXp(220);
          return '全军望星宣誓：英雄经验 +220，魔力全满！';
        },
      },
    ],
  },
  {
    id: 'paladin_pilgrims',
    title: '圣殿朝圣骑士团',
    icon: 'shield',
    desc: '一支巡游大陆的圣殿朝圣骑士队听闻你的威名，慕名来到阵前愿助一臂之力。',
    choices: [
      {
        id: 'enlist_knights',
        label: '拨付军饷收编骑士',
        costText: '花费 650 金币',
        desc: '立即招募 5 名剑士（若已升级兵营则为 4 名十字军！）',
        canPick: (state) => {
          const t = state.barracksUpgraded ? 'swordsman2' : 'swordsman';
          return state.res.gold >= 650 && (state.hero.army.some(a => a.type === t) || state.hero.army.length < 7);
        },
        apply: (state) => {
          state.res.gold -= 650;
          const t = state.barracksUpgraded ? 'swordsman2' : 'swordsman';
          const cnt = state.barracksUpgraded ? 4 : 5;
          const ex = state.hero.army.find(a => a.type === t);
          if (ex) ex.count += cnt; else state.hero.army.push({ type: t, count: cnt });
          return `圣殿骑士团宣誓效忠：${t === 'swordsman2' ? '十字军' : '剑士'} x${cnt} 加入军团！`;
        },
      },
      {
        id: 'knight_blessing',
        label: '受礼圣光祝福',
        costText: '免费',
        desc: '英雄永久 防御 +1 且获得 +150 经验',
        canPick: () => true,
        apply: (state, ctx) => {
          state.hero.def += 1;
          ctx.grantXp(150);
          return '圣光护佑统帅：英雄永久防御 +1、经验 +150！';
        },
      },
    ],
  },
  {
    id: 'ancient_cartographer',
    title: '漂泊的古老测绘师',
    icon: 'compass',
    desc: '一位踏遍群岛的老测绘师在营火旁歇脚，他手中的羊皮卷绘有大片未知领地的秘道。',
    choices: [
      {
        id: 'buy_chart',
        label: '重金收购秘境海图',
        costText: '花费 400 金币',
        desc: '驱散英雄周围 16 格辽阔迷雾并获 +120 经验',
        canPick: (state) => state.res.gold >= 400,
        apply: (state, ctx) => {
          state.res.gold -= 400;
          ctx.revealAround(16);
          ctx.grantXp(120);
          return '展开古老海图：周围 16 格迷雾驱散，经验 +120！';
        },
      },
      {
        id: 'ask_shortcut',
        label: '请教林间捷径',
        costText: '免费',
        desc: '当前英雄今日立即恢复 +6 移动力！',
        canPick: () => true,
        apply: (state, ctx) => {
          ctx.addMove(6);
          return '掌握山川捷径：今日移动力 +6！';
        },
      },
    ],
  },
  {
    id: 'mercenary_envoy',
    title: '暗影佣兵密使',
    icon: 'skull',
    desc: '一名披黑斗篷的佣兵密使在黎明潜入营帐，愿以金银换取一批强悍的异族雇佣兵。',
    choices: [
      {
        id: 'hire_sellswords',
        label: '雇佣幽灵暗影小队',
        costText: '花费 900 金币',
        desc: '立即将 5 只会生命汲取的【幽灵】收入麾下！',
        canPick: (state) => state.res.gold >= 900 && (state.hero.army.some(a => a.type === 'ghost') || state.hero.army.length < 7),
        apply: (state) => {
          state.res.gold -= 900;
          const ex = state.hero.army.find(a => a.type === 'ghost');
          if (ex) ex.count += 5; else state.hero.army.push({ type: 'ghost', count: 5 });
          return '签订暗影契约：幽灵 x5 听候调遣！';
        },
      },
      {
        id: 'reject_envoy',
        label: '严词拒绝·彰显王道',
        costText: '免费',
        desc: '全军士气高涨：英雄永久 攻击 +1',
        canPick: () => true,
        apply: (state) => {
          state.hero.atk += 1;
          return '坚守王室荣耀：英雄永久攻击 +1！';
        },
      },
    ],
  },
  {
    id: 'dragon_relic_smuggler',
    title: '龙巢秘宝走私商',
    icon: 'dragon',
    desc: '一名浑身焦痕的冒险商人悄然求见，声称从黑龙领地边缘盗出了失落古神器，愿以高价转让。',
    choices: [
      {
        id: 'buy_relic',
        label: '重金收购上古神器',
        costText: '花费 1600 金币',
        desc: '立即随机获得 1 件尚未拥有的【稀有/史诗/传说】神器并装备！',
        canPick: (state) => state.res.gold >= 1600,
        apply: (state, ctx) => {
          state.res.gold -= 1600;
          const nm = ctx.grantRandomArtifact();
          return nm ? `重金收得失落古神器【${nm}】！` : '藏品已尽数收集，转为领悟 +500 经验！';
        },
      },
      {
        id: 'seize_contraband',
        label: '查抄违禁军资',
        costText: '免费',
        desc: '充公其携行财物：金币 +700、经验 +140',
        canPick: () => true,
        apply: (state, ctx) => {
          state.res.gold += 700;
          ctx.grantXp(140);
          return '查抄走私军资：国库充盈 +700 金币，经验 +140！';
        },
      },
    ],
  },
  {
    id: 'angel_shrine_pilgrim',
    title: '天界朝圣神迹',
    icon: 'grail',
    desc: '破晓金霞穿透云层，一名身披炽白圣翼的天界使者降临营地，愿为仁德之君赐下神佑。',
    choices: [
      {
        id: 'summon_angel_ally',
        label: '敬献军粮祈求圣翼同行',
        costText: '花费 1200 金币',
        desc: '1 名 6 阶神话兵种【圣殿天使】降临助战（自带圣光复苏与天界裁决）！',
        canPick: (state) => state.res.gold >= 1200 && (state.hero.army.some(a => a.type === 'angel') || state.hero.army.length < 7),
        apply: (state) => {
          state.res.gold -= 1200;
          const ex = state.hero.army.find(a => a.type === 'angel');
          if (ex) ex.count += 1; else state.hero.army.push({ type: 'angel', count: 1 });
          return '天界神迹显现：【圣殿天使 x1】展翼加入你的皇家军团！';
        },
      },
      {
        id: 'build_wayside_altar',
        label: '修筑圣光祭坛祈福',
        costText: '消耗 4 木材 + 4 矿石',
        desc: '当前英雄永久 防御 +2 且魔力全满！',
        canPick: (state) => state.res.wood >= 4 && state.res.ore >= 4,
        apply: (state) => {
          state.res.wood -= 4;
          state.res.ore -= 4;
          state.hero.def += 2;
          state.hero.mp = Math.max(state.hero.mp, state.hero.mpMax);
          return '圣光祭坛落成：英雄永久防御 +2，魔力全满！';
        },
      },
    ],
  },
  {
    id: 'arcane_eclipse',
    title: '星界月蚀异象',
    icon: 'book',
    desc: '天幕突现紫金月蚀，全大陆魔力脉络共鸣震颤！随军大法师建议趁机铭刻高阶禁咒。',
    choices: [
      {
        id: 'inscribe_t3_spell',
        label: '借月蚀铭刻 3 阶禁咒',
        costText: '花费 800 金币',
        desc: '英雄魔力上限永久 +4，并提前解锁 1 门 3 阶终极法术（神圣复活/天界祈祷/地狱火海）！',
        canPick: (state) => state.res.gold >= 800,
        apply: (state) => {
          state.res.gold -= 800;
          state.hero.mpMax += 4;
          state.hero.mp = Math.max(state.hero.mp + 4, state.hero.mpMax);
          state.unlockedSpells = state.unlockedSpells || [];
          const sp = ['prayer', 'resurrect', 'inferno', 'meteor'].find(k => !state.unlockedSpells.includes(k));
          const names = { prayer: '天界祈祷', resurrect: '神圣复活', inferno: '地狱火海', meteor: '陨石风暴' };
          if (sp) state.unlockedSpells.push(sp);
          return `月蚀汲魔成功：魔力上限 +4${sp ? `，并领悟 3 阶禁咒【${names[sp]}】` : ''}！`;
        },
      },
      {
        id: 'calm_citizens',
        label: '安抚民心·广纳商税',
        costText: '免费',
        desc: '稳定城邦秩序，各地商会进贡 金币 +1000',
        canPick: () => true,
        apply: (state) => {
          state.res.gold += 1000;
          return '民心安稳、商路畅通：获得商会献金 +1000！';
        },
      },
    ],
  },
  {
    id: 'deserted_armory',
    title: '古战场遗弃军械库',
    icon: 'sword',
    desc: '先遣斥候在旧战壕废墟中掘出一座封存完好的帝国军械库，内有精良攻城器械与百炼钢甲。',
    choices: [
      {
        id: 'salvage_siege_gear',
        label: '修复远古战争器械',
        costText: '免费',
        desc: '免费获得 1 台尚未拥有的战争器械（弩车/急救帐篷/弹药车）；若已全齐则折换 1300 金 + 6 矿',
        canPick: () => true,
        apply: (state) => {
          state.warMachines = state.warMachines || {};
          const miss = ['ballista', 'tent', 'ammo_cart'].find(k => !state.warMachines[k]);
          if (miss) {
            state.warMachines[miss] = true;
            const n = { ballista: '重型攻城弩车', tent: '战地急救帐篷', ammo_cart: '军需弹药车' }[miss];
            return `巧匠修复军械：免费装备【${n}】！`;
          }
          state.res.gold += 1300;
          state.res.ore += 6;
          return '全军器械已齐备，拆解遗库折现：金币 +1300、矿石 +6！';
        },
      },
      {
        id: 'forge_hero_blade',
        label: '熔炼精钢重铸佩剑',
        costText: '免费',
        desc: '当前英雄永久 攻击 +1 且获得 +120 经验',
        canPick: () => true,
        apply: (state, ctx) => {
          state.hero.atk += 1;
          ctx.grantXp(120);
          return '神锋出炉：英雄永久攻击 +1，经验 +120！';
        },
      },
    ],
  },
  {
    id: 'emerald_ranger_pact',
    title: '翡翠游侠林地誓约',
    icon: 'bow',
    desc: '隐居翡翠深林的王室神射手与狮鹫驯兽师愿与正义之师缔结同盟，助你荡平暗影。',
    choices: [
      {
        id: 'recruit_marksmen',
        label: '征召神射手精锐小队',
        costText: '花费 750 金币',
        desc: '立即将 6 名双连射【神射手】编入当前英雄军团！',
        canPick: (state) => state.res.gold >= 750 && (state.hero.army.some(a => a.type === 'archer2') || state.hero.army.length < 7),
        apply: (state) => {
          state.res.gold -= 750;
          const ex = state.hero.army.find(a => a.type === 'archer2');
          if (ex) ex.count += 6; else state.hero.army.push({ type: 'archer2', count: 6 });
          return '翡翠林地誓约生效：神射手 x6 携箭随行！';
        },
      },
      {
        id: 'recruit_royal_griffins',
        label: '以建巢建材换取皇家狮鹫',
        costText: '消耗 5 木材 + 5 矿石',
        desc: '立即将 3 只无限反击【皇家狮鹫】编入当前英雄军团！',
        canPick: (state) => state.res.wood >= 5 && state.res.ore >= 5 && (state.hero.army.some(a => a.type === 'griffin2') || state.hero.army.length < 7),
        apply: (state) => {
          state.res.wood -= 5;
          state.res.ore -= 5;
          const ex = state.hero.army.find(a => a.type === 'griffin2');
          if (ex) ex.count += 3; else state.hero.army.push({ type: 'griffin2', count: 3 });
          return '狮鹫巢穴回礼：皇家狮鹫 x3 展翅效忠！';
        },
      },
    ],
  },
  {
    id: 'elven_traders',
    title: '银月精灵远航商队',
    icon: 'wood',
    desc: '来自外海银月群岛的精灵商队停靠在海岸，他们愿以高价收购王国富余的木矿，或以秘酿灵泉为英雄祝福。',
    choices: [
      {
        id: 'sell_bulk_mats',
        label: '出售 6 木 + 6 矿换取重金',
        costText: '消耗 6 木 + 6 矿',
        desc: '立即获得 2200 金币，迅速填满国库！',
        canPick: (state) => state.res.wood >= 6 && state.res.ore >= 6,
        apply: (state) => {
          state.res.wood -= 6; state.res.ore -= 6; state.res.gold += 2200;
          return '精灵商队豪掷千金：金币 +2200！';
        },
      },
      {
        id: 'elven_elixir',
        label: '以礼相待·获赠银月灵泉',
        costText: '免费',
        desc: '英雄魔力上限永久 +2、立即补满魔法，且今日移动力 +4',
        canPick: () => true,
        apply: (state, ctx) => {
          state.hero.mpMax += 2; state.hero.mp = Math.max(state.hero.mp + 2, state.hero.mpMax);
          ctx.addMove(4);
          return '饮下银月灵泉：魔力上限 +2、魔力回满，今日移动力 +4！';
        },
      },
    ],
  },
  {
    id: 'ancient_monolith',
    title: '破晓远古星辰石碑',
    icon: 'compass',
    desc: '晨雾散尽，一座铭刻着星界古文的石碑在营地外发出璀璨微光，似乎回应着统帅的号令。',
    choices: [
      {
        id: 'monolith_vision',
        label: '共鸣星图·驱散大片迷雾',
        costText: '免费',
        desc: '驱散当前英雄周围 14 格超大范围战争迷雾，并获得 +150 经验',
        canPick: () => true,
        apply: (state, ctx) => {
          ctx.revealAround(14);
          ctx.grantXp(150);
          return '星图共鸣：周围 14 格战争迷雾尽散，经验 +150！';
        },
      },
      {
        id: 'monolith_might',
        label: '铭刻战意·强化统帅武艺',
        costText: '免费',
        desc: '当前英雄永久 攻击 +1、防御 +1',
        canPick: () => true,
        apply: (state) => {
          state.hero.atk += 1; state.hero.def += 1;
          return '石碑战意加持：英雄永久攻击 +1、防御 +1！';
        },
      },
    ],
  },
  {
    id: 'fallen_paladin',
    title: '陨落圣骑的遗愿',
    icon: 'shield',
    desc: '巡逻骑兵在古战场遗址发现一位昔日王国圣骑士的雕像与衣冠冢，石台供奉着一件尘封的军团遗物。',
    choices: [
      {
        id: 'claim_heirloom',
        label: '恭敬承接圣骑遗物',
        costText: '免费',
        desc: '立即免费获得 1 件尚未拥有的【稀有/精良】传奇宝物！',
        canPick: () => true,
        apply: (state, ctx) => {
          const owned = new Set(state.hero.artifacts || []);
          const pool = ['lion_banner', 'clover_luck', 'ring_haste', 'boots', 'book', 'sword', 'shield'].filter(k => !owned.has(k));
          const pick = pool[0] || 'sword';
          ctx.grantArtifact?.(pick);
          return '承接先烈遗志：免费装备传奇宝物一件！';
        },
      },
      {
        id: 'honor_guard',
        label: '厚葬忠魂·感召圣殿十字军',
        costText: '花费 400 金币',
        desc: '4 名双连斩【十字军】感佩统帅仁义加入麾下！',
        canPick: (state) => state.res.gold >= 400 && (state.hero.army.some(a => a.type === 'swordsman2') || state.hero.army.length < 7),
        apply: (state) => {
          state.res.gold -= 400;
          const ex = state.hero.army.find(a => a.type === 'swordsman2');
          if (ex) ex.count += 4; else state.hero.army.push({ type: 'swordsman2', count: 4 });
          return '忠魂感召：十字军 x4 挥剑加入我军！';
        },
      },
    ],
  },
  {
    id: 'royal_festival',
    title: '丰收节王国大庆典',
    icon: 'crown',
    desc: '王国领地迎来丰收庆典，百姓欢呼雀跃！你可以借机招募志愿民兵或减税蓄力。',
    choices: [
      {
        id: 'festival_levy',
        label: '号召热血青年从军报国',
        costText: '免费',
        desc: '立即免费招募 18 名精锐枪兵（或枪兵）投入战场！',
        canPick: (state) => state.hero.army.some(a => a.type === (state.barracksUpgraded ? 'pikeman2' : 'pikeman')) || state.hero.army.length < 7,
        apply: (state) => {
          const tp = state.barracksUpgraded ? 'pikeman2' : 'pikeman';
          const ex = state.hero.army.find(a => a.type === tp);
          if (ex) ex.count += 18; else state.hero.army.push({ type: tp, count: 18 });
          return `丰收庆典应征入伍：${tp === 'pikeman2' ? '精锐枪兵' : '枪兵'} x18 加入军团！`;
        },
      },
      {
        id: 'festival_treasury',
        label: '征收庆典商市税赋',
        costText: '免费',
        desc: '立即入账 金币 +1500、木材 +4、矿石 +4',
        canPick: () => true,
        apply: (state) => {
          state.res.gold += 1500; state.res.wood += 4; state.res.ore += 4;
          return '庆典商市繁盛：金币 +1500、木材 +4、矿石 +4！';
        },
      },
    ],
  },
  {
    id: 'shadow_spy',
    title: '暗影密探的高价情报',
    icon: 'skull',
    desc: '一名神秘斗篷客潜入大帐，声称掌握敌方城堡与黑龙巢穴的布防图，愿以金币或秘密交换。',
    choices: [
      {
        id: 'buy_intel',
        label: '重金买下敌军布防图',
        costText: '花费 500 金币',
        desc: '揭晓敌方要塞与黑龙巢穴周围迷雾，且英雄获得 +300 经验！',
        canPick: (state) => state.res.gold >= 500,
        apply: (state, ctx) => {
          state.res.gold -= 500;
          ctx.revealBoss?.();
          ctx.grantXp(300);
          return '掌控敌情！敌堡与黑龙巢穴视野已揭晓，经验 +300！';
        },
      },
      {
        id: 'capture_spy',
        label: '识破诡计·缴获随身盘缠',
        costText: '免费',
        desc: '当场识破双面间谍，缴获 750 金币并激发士气（+120 经验）',
        canPick: () => true,
        apply: (state, ctx) => {
          state.res.gold += 750;
          ctx.grantXp(120);
          return '缴获密探密金：金币 +750、经验 +120！';
        },
      },
    ],
  },
  {
    id: 'celestial_comet',
    title: '星陨天象·上古圣辉',
    icon: 'magic',
    desc: '破晓前夕一颗璀璨彗星划过天际，陨落在不远处的荒谷之中，散发出澎湃的星界魔力与星陨秘银矿脉！',
    choices: [
      {
        id: 'comet_mana',
        label: '引动星陨魔力潮汐',
        costText: '免费',
        desc: '当前英雄魔力立即超载至 2× 上限（次日不衰减），并获 +220 经验！',
        canPick: () => true,
        apply: (state, ctx) => {
          state.hero.mp = Math.max(state.hero.mp, state.hero.mpMax * 2);
          ctx.grantXp(220);
          return `沐浴星陨圣辉：魔力超载至 ${state.hero.mp}/${state.hero.mpMax}，经验 +220！`;
        },
      },
      {
        id: 'comet_ore',
        label: '开采星陨秘银矿坑',
        costText: '免费',
        desc: '立即收获 矿石 +10 与 1200 金币，大幅加速帝国建设！',
        canPick: () => true,
        apply: (state) => {
          state.res.ore += 10;
          state.res.gold += 1200;
          return '星陨秘银大丰收：矿石 +10、金币 +1200！';
        },
      },
    ],
  },
  {
    id: 'wandering_paladins',
    title: '巡礼圣殿十字军',
    icon: 'shield',
    desc: '一队远道巡礼的圣殿十字军路过营地，仰慕陛下的抗龙伟业，愿投效麾下或为全军举行战前圣光祝祷。',
    choices: [
      {
        id: 'hire_crusaders',
        label: '礼聘十字军入伍',
        costText: '花费 1100 金币',
        desc: '立即获得 十字军 x4 加入当前英雄（满编则自动入驻城堡驻防）！',
        canPick: (state) => state.res.gold >= 1100,
        apply: (state) => {
          state.res.gold -= 1100;
          const ex = state.hero.army.find(a => a.type === 'swordsman2');
          if (ex) ex.count += 4;
          else if (state.hero.army.length < 7) state.hero.army.push({ type: 'swordsman2', count: 4 });
          else {
            state.garrison = state.garrison || [];
            const gEx = state.garrison.find(g => g.type === 'swordsman2');
            if (gEx) gEx.count += 4; else state.garrison.push({ type: 'swordsman2', count: 4 });
          }
          return '巡礼圣殿十字军 x4 誓死追随陛下征战！';
        },
      },
      {
        id: 'paladin_blessing',
        label: '接受圣光骑士祝祷',
        costText: '免费',
        desc: '当前英雄永久 防御 +1，且下场战斗全军士气/幸运 +12%！',
        canPick: () => true,
        apply: (state) => {
          state.hero.def += 1;
          state.hero.rallyBuff = true;
          return '圣光祝祷降临：英雄永久防御 +1，下场战斗全军士气/幸运 +12%！';
        },
      },
    ],
  },
  {
    id: 'elven_fletcher',
    title: '翡翠精灵制箭宗师',
    icon: 'bow',
    desc: '隐居翡翠密林的精灵制箭大师愿为你打造一只失传的【永恒星羽箭袋】，或赠予一批优质铁桦木料。',
    choices: [
      {
        id: 'craft_quiver',
        label: '锻制【永恒星羽箭袋】',
        costText: '花费 900 金币',
        desc: '立即装备【神射追风套装】部件：远程部队享无限弹药且幸运 +6%！',
        canPick: (state) => state.res.gold >= 900,
        apply: (state, ctx) => {
          state.res.gold -= 900;
          ctx.grantArtifact?.('quiver_eternal');
          return '获得精灵神物【永恒星羽箭袋】（神射追风套装部件）！';
        },
      },
      {
        id: 'accept_timber',
        label: '接受铁桦良木与军资',
        costText: '免费',
        desc: '立即获得 木材 +8、金币 +500 与 经验 +150',
        canPick: () => true,
        apply: (state, ctx) => {
          state.res.wood += 8;
          state.res.gold += 500;
          ctx.grantXp(150);
          return '精灵宗师馈赠：木材 +8、金币 +500、经验 +150！';
        },
      },
    ],
  },
  {
    id: 'coastal_shipwreck',
    title: '失落皇家帆船残骸',
    icon: 'compass',
    desc: '退潮后的落日海岸露出一艘黄金纪元皇家商船的龙骨残骸，船舱中仍封存着远古航海图与财宝箱。',
    choices: [
      {
        id: 'salvage_gold',
        label: '打捞船舱皇家财宝',
        costText: '免费',
        desc: '立即收获 金币 +1500 与 木材 +5，迅速壮大帝国军费！',
        canPick: () => true,
        apply: (state) => {
          state.res.gold += 1500;
          state.res.wood += 5;
          return '打捞失落皇家帆船：金币 +1500、木材 +5！';
        },
      },
      {
        id: 'salvage_charts',
        label: '研读星象海图与远行秘笈',
        costText: '花费 400 金币',
        desc: '驱散英雄周围 14 格战争迷雾，当前英雄永久 移动力上限 +1！',
        canPick: (state) => state.res.gold >= 400,
        apply: (state, ctx) => {
          state.res.gold -= 400;
          ctx.revealAround(14);
          if (ctx.worldHero) {
            ctx.worldHero.moveMax += 1;
            ctx.worldHero.movePoints += 2;
          }
          return '破译黄金纪元星象海图：14 格迷雾驱散，当前英雄永久行军上限 +1！';
        },
      },
    ],
  },
  {
    id: 'obelisk_scholar',
    title: '远古方尖碑译经师',
    icon: 'book',
    desc: '一位白发考古学者带来半卷残缺的圣杯石碑拓片，愿为你指点秘境方位或传授秘法修行。',
    choices: [
      {
        id: 'scholar_lore',
        label: '赞助学者研读古卷',
        costText: '花费 600 金币',
        desc: '英雄永久 魔力上限 +4、经验 +260，并驱散周围 10 格迷雾！',
        canPick: (state) => state.res.gold >= 600,
        apply: (state, ctx) => {
          state.res.gold -= 600;
          state.hero.mpMax += 4;
          state.hero.mp = Math.max(state.hero.mp, state.hero.mpMax);
          ctx.revealAround(10);
          ctx.grantXp(260);
          return '古卷秘法顿悟：英雄魔力上限 +4、经验 +260、周围 10 格视野大开！';
        },
      },
      {
        id: 'scholar_relic_sell',
        label: '转售残缺石碑换取建材',
        costText: '免费',
        desc: '立即获得 矿石 +8、木材 +6 与 600 金币',
        canPick: () => true,
        apply: (state) => {
          state.res.ore += 8;
          state.res.wood += 6;
          state.res.gold += 600;
          return '交易古碑拓片入账：矿石 +8、木材 +6、金币 +600！';
        },
      },
    ],
  },
];
