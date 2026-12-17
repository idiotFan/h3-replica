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
          state.hero.mp = state.hero.mpMax;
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
];
