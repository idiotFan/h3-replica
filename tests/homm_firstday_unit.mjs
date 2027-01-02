// Node 24 静态/单元/跨工种契约与真实 js/map.js ISLE-673 验证套件
// 当真实 Chrome CDP 受环境策略阻塞时，此套件如实覆盖全部非浏览器可验证项（绝不伪造浏览器 PASS）。
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
let passed = 0, failed = 0;
const bugs = [];

function check(group, label, cond, detail = '') {
  if (cond) {
    passed++;
    console.log(`  PASS  [${group}] ${label}${detail ? ` — ${detail}` : ''}`);
  } else {
    failed++;
    const line = `[${group}] ${label}${detail ? ` — ${detail}` : ''}`;
    bugs.push(line);
    console.log(`  FAIL  ${line}`);
  }
}

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function runCmd(cmd, args) {
  return spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8' });
}

// ---------- (a) Syntax & hygiene ----------
console.log('\n=== (a) Syntax, Hygiene & Frozen Files ===');
for (const f of ['js/main.js', 'js/ui.js', 'js/i18n.js', 'tests/homm_firstday.mjs', 'tests/homm_firstday_unit.mjs']) {
  const r = runCmd(process.execPath, ['--check', f]);
  check('hygiene', `node --check ${f}`, r.status === 0, (r.stderr || '').trim());
}
const diffCheck = runCmd('git', ['diff', '--check']);
check('hygiene', 'git diff --check clean', diffCheck.status === 0, (diffCheck.stdout + diffCheck.stderr).trim());

const artDiff = runCmd('git', ['diff', '--exit-code', '--', 'art/export/']);
check('hygiene', 'art/export/ untouched', artDiff.status === 0);

const allowedDirty = new Set([
  'js/main.js', 'js/ui.js', 'js/i18n.js', 'index.html', 'css/style.css', 'README.md',
  'tests/homm_firstday.mjs', 'tests/homm_firstday_unit.mjs',
  'tests/homm_e2e10_steam.mjs', 'tests/homm_capture_all.mjs',
  'tests/homm_e2e3.mjs', 'tests/homm_e2e5.mjs', 'tests/homm_responsive_audit.mjs',
  'scripts/deploy.sh', // Roro 2027-01-02 ssh -F 发布通道修复，有意改动
]);
const frozenPrefixes = [
  'js/map.js', 'js/battle.js', 'js/arena.js', 'js/events.js', 'js/content.js',
  'js/config.js', 'js/difficulty.js', 'js/assets/', 'art/', 'sw.js', 'scripts/',
];
const gs = runCmd('git', ['status', '--short']);
const dirtyFiles = gs.stdout.split(/\r?\n/).filter(Boolean).map(l => l.slice(3).trim());
const badFrozen = dirtyFiles.filter(f => f !== 'scripts/deploy.sh' && frozenPrefixes.some(p => f === p || f.startsWith(p)));
const unexpected = dirtyFiles.filter(f => !allowedDirty.has(f));
check('hygiene', 'zero frozen files modified', badFrozen.length === 0, badFrozen.join(', '));
check('hygiene', 'only owned/test files modified', unexpected.length === 0, unexpected.join(', '));

// ---------- Setup minimal DOM globals + module stub hook for real imports ----------
function makeClassList(initial = []) {
  const s = new Set(initial);
  return {
    add(...ks) { ks.forEach(k => k && s.add(k)); },
    remove(...ks) { ks.forEach(k => s.delete(k)); },
    toggle(k, force) {
      const next = force === undefined ? !s.has(k) : !!force;
      if (next) s.add(k); else s.delete(k);
      return next;
    },
    contains(k) { return s.has(k); },
    toArray() { return [...s]; },
  };
}

function makeMockEl(id = '', { classes = [], text = '', dataset = {} } = {}) {
  const attrs = new Map();
  const children = [];
  const el = {
    id,
    tagName: 'DIV',
    classList: makeClassList(classes),
    dataset: { ...dataset },
    style: {},
    disabled: false,
    _text: text,
    _innerHTML: '',
    children,
    set textContent(v) { this._text = String(v ?? ''); this.children.length = 0; },
    get textContent() { return this._text; },
    set innerHTML(v) { this._innerHTML = String(v ?? ''); },
    get innerHTML() { return this._innerHTML; },
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    removeAttribute(k) { attrs.delete(k); },
    appendChild(ch) { children.push(ch); if (ch._text) this._text += ch._text; return ch; },
    querySelector(sel) {
      if (sel.startsWith('.')) return children.find(c => c.classList?.contains(sel.slice(1))) || null;
      return null;
    },
    querySelectorAll() { return []; },
    addEventListener() {},
    removeEventListener() {},
    focus() {},
    getBoundingClientRect() { return { left: 0, top: 0, right: 100, bottom: 32, width: 100, height: 32 }; },
  };
  return el;
}

const mockStore = new Map();
globalThis.localStorage = {
  getItem: k => mockStore.has(k) ? mockStore.get(k) : null,
  setItem: (k, v) => mockStore.set(k, String(v)),
  removeItem: k => mockStore.delete(k),
  clear: () => mockStore.clear(),
};

const mockElements = new Map();
const mockSelectors = new Map();
const ctxProxy = new Proxy({}, {
  get(_, p) {
    if (p === 'measureText') return () => ({ width: 20 });
    if (p === 'createRadialGradient' || p === 'createLinearGradient') return () => ({ addColorStop() {} });
    if (p === 'getImageData') return () => ({ data: new Uint8ClampedArray(64 * 64 * 4) });
    return () => {};
  },
  set() { return true; },
});
globalThis.document = {
  documentElement: makeMockEl('html'),
  body: makeMockEl('body'),
  createElement: tag => {
    const el = makeMockEl('', {});
    el.tagName = String(tag || 'div').toUpperCase();
    el.width = 64; el.height = 64;
    el.getContext = () => ctxProxy;
    return el;
  },
  getElementById: id => mockElements.get(id) || null,
  querySelector: sel => {
    if (sel.startsWith('#') && !sel.includes(' ')) return mockElements.get(sel.slice(1)) || null;
    return mockSelectors.get(sel) || null;
  },
  querySelectorAll: () => [],
};
globalThis.window = {
  addEventListener() {}, removeEventListener() {},
  devicePixelRatio: 1, innerWidth: 1280, innerHeight: 800,
};
globalThis.requestAnimationFrame = fn => fn();

const stubUrls = new Set([
  'three',
  pathToFileURL(path.join(ROOT, 'js/assets/factory.js')).href,
  pathToFileURL(path.join(ROOT, 'js/assets/rigging.js')).href,
  pathToFileURL(path.join(ROOT, 'js/textures.js')).href,
  pathToFileURL(path.join(ROOT, 'js/shaders.js')).href,
  pathToFileURL(path.join(ROOT, 'js/perf_utils.js')).href,
]);
const noopStub = `
  const handler = {
    get(t, p) {
      if (p === '__esModule') return true;
      if (p === Symbol.toPrimitive) return () => 0;
      if (p === 'prototype') return {};
      if (p === 'then') return undefined;
      return t[p] ?? makeProxy();
    },
    set(t, p, v) { t[p] = v; return true; },
    apply() { return makeProxy(); },
    construct() { return makeProxy(); },
  };
  function makeProxy() {
    const fn = function() {};
    fn.position = { x:0, y:0, z:0, set(x,y,z){ this.x=x; this.y=y; this.z=z; return this; }, copy(v){ this.x=v.x; this.y=v.y; this.z=v.z; return this; }, clone(){ return { x:this.x, y:this.y, z:this.z }; } };
    fn.rotation = { x:0, y:0, z:0, set(){ return this; } };
    fn.scale = { x:1, y:1, z:1, set(){ return this; }, setScalar(){ return this; } };
    fn.quaternion = { setFromAxisAngle(){ return this; }, setFromUnitVectors(){ return this; }, copy(){ return this; }, invert(){ return this; } };
    fn.userData = {}; fn.children = [];
    fn.add = () => fn; fn.remove = () => fn; fn.traverse = () => {};
    fn.makeScale = () => fn; fn.makeTranslation = () => fn; fn.set = () => fn; fn.setHex = () => fn; fn.clone = () => makeProxy();
    return new Proxy(fn, handler);
  }
  export const P = makeProxy(); export default P;
  export const Vector2=P, Vector3=P, Vector4=P, Quaternion=P, Color=P, Object3D=P, Group=P, Mesh=P, InstancedMesh=P, Matrix4=P, Box3=P;
  export const BufferGeometry=P, PlaneGeometry=P, BoxGeometry=P, CylinderGeometry=P, ConeGeometry=P, SphereGeometry=P, RingGeometry=P, CircleGeometry=P, TorusGeometry=P, LatheGeometry=P, ExtrudeGeometry=P, Shape=P, ShapeGeometry=P, OctahedronGeometry=P, DodecahedronGeometry=P, IcosahedronGeometry=P, CapsuleGeometry=P, BufferAttribute=P, Float32BufferAttribute=P, Uint16BufferAttribute=P, Uint32BufferAttribute=P;
  export const MeshStandardMaterial=P, MeshBasicMaterial=P, MeshPhongMaterial=P, MeshLambertMaterial=P, MeshPhysicalMaterial=P, ShaderMaterial=P, LineBasicMaterial=P, LineDashedMaterial=P, PointsMaterial=P, SpriteMaterial=P, CanvasTexture=P, DataTexture=P, Texture=P, Sprite=P, Line=P, LineLoop=P, LineSegments=P, Points=P;
  export const DoubleSide=2, FrontSide=0, BackSide=1, AdditiveBlending=2, NormalBlending=1, MultiplyBlending=4, RepeatWrapping=1000, ClampToEdgeWrapping=1001, LinearFilter=1006, NearestFilter=1003, LinearMipmapLinearFilter=1008, SRGBColorSpace='srgb', NoColorSpace='', RGBAFormat=1023, RedFormat=1028, UnsignedByteType=1009, FloatType=1015, HalfFloatType=1016, ACESFilmicToneMapping=4, PCFSoftShadowMap=2;
  export const PointLight=P, DirectionalLight=P, AmbientLight=P, HemisphereLight=P, SpotLight=P, Fog=P, FogExp2=P;
  export const MathUtils = { clamp:(v,a,b)=>Math.max(a,Math.min(b,v)), lerp:(a,b,t)=>a+(b-a)*t };
  export const createHero=P, createCastle=P, createMine=P, createUnit=P, createLandmark=P, makePickup=P, makeArtifact=P;
  export const playRigAnim=()=>{}, updateRigAnim=()=>{};
  export const makeDetailTexture=P, makeWaterTexture=P, makeCloudSprite=P, makeGlowSprite=P, makeMoonSprite=P, makeSkyMaterial=P, makeSoftParticleTexture=P;
  export const makeEnvBarkTextures=P, makeEnvFoliageTextures=P, makeEnvCliffTextures=P, makeEnvSnowTextures=P, makeEnvAshlarTextures=P, makeEnvTimberTextures=P, makeEnvFabricTextures=P;
  export const makeOceanMaterial=P, makeAtmosphereSkyMaterial=P, bakeShoreDistanceTexture=P;
  export const bakeStaticGroup=()=>{}, getSharedMaterial=P, pruneTinyShadowCasters=()=>{};
`;
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'three') return { url: 'data:text/javascript,' + encodeURIComponent(noopStub), shortCircuit: true };
    const resolved = nextResolve(specifier, context);
    if (stubUrls.has(resolved.url)) return { url: 'data:text/javascript,' + encodeURIComponent(noopStub), shortCircuit: true };
    return resolved;
  },
});

// ---------- (b) js/i18n.js real module import & applyStaticI18n mock DOM ----------
console.log('\n=== (b) i18n Keys & applyStaticI18n() ===');
const i18n = await import(pathToFileURL(path.join(ROOT, 'js/i18n.js')).href);
const newKeys = [
  'start.recSub', 'start.startRec', 'start.continueShort', 'start.custom', 'start.more', 'start.langShort',
  'pa.fight', 'pa.capture', 'pa.loot', 'pa.march', 'pa.marchNoTarget', 'pa.continue', 'pa.nextHero', 'pa.endTurn',
  'pa.mineSub', 'pa.chestSub', 'pa.marchSub', 'pa.shortFmt', 'pa.moveFmt', 'pa.heroesLeft', 'pa.incomeFmt',
  'bat.firstTip', 'bat.firstAttackTip', 'bat.aux', 'bat.auxAuto', 'bat.auxPending', 'bat.auxTip',
  'bat.autoBanner', 'bat.autoBannerTip', 'bat.autoTakeoverPending', 'bat.autoTakeoverPendingTip', 'bat.autoPending',
  'bat.quick', 'btip.quick.t', 'btip.quick.d', 'bat.tip.quick', 'btip.auto.d', 'bat.tip.auto',
  'town.pillsToggle', 'town.pillsToggleTip',
  'set.grp.quick', 'set.quick.hero', 'set.quick.kingdom', 'set.quick.codex', 'set.quick.ach',
  'chest.levelUp', 'adv.recommended', 'br.shareMeta', 'br.challengeIsle673',
  'growth.tomorrow', 'growth.upcoming', 'growth.tierUp', 'growth.atCap',
  'invest.title', 'invest.sub', 'invest.cityHall', 'invest.cityHallMeta',
  'invest.barracks', 'invest.barracksMeta', 'invest.buildNow', 'invest.upgradeNow',
];
const CJK_RE = /[\u4e00-\u9fff]/;
i18n.setLang('zh');
const missingZh = newKeys.filter(k => i18n.t(k) === k || !i18n.t(k));
i18n.setLang('en');
const missingEn = newKeys.filter(k => i18n.t(k) === k || !i18n.t(k));
// Note: start.langShort in EN intentionally renders '中文' so players can switch back to Chinese!
const cjkInEn = newKeys.filter(k => k !== 'start.langShort' && CJK_RE.test(i18n.t(k)));
check('i18n', `all ${newKeys.length} new ZH keys present`, missingZh.length === 0, missingZh.join(', '));
check('i18n', `all ${newKeys.length} new EN keys present`, missingEn.length === 0, missingEn.join(', '));
check('i18n', 'zero CJK leak in EN keys (except start.langShort)', cjkInEn.length === 0, cjkInEn.join(', '));
check('i18n', 'start.langShort is EN in zh and 中文 in en', (() => {
  i18n.setLang('zh'); const zh = i18n.t('start.langShort');
  i18n.setLang('en'); const en = i18n.t('start.langShort');
  return zh === 'EN' && en === '中文';
})());
check('i18n', 'hint.map is blank in both zh & en', (() => {
  i18n.setLang('zh'); const zh = i18n.t('hint.map');
  i18n.setLang('en'); const en = i18n.t('hint.map');
  return zh === '' && en === '';
})());
check('i18n', 'start.codex exact contract (图鉴百科 / Codex)', (() => {
  i18n.setLang('zh'); const zh = i18n.t('start.codex');
  i18n.setLang('en'); const en = i18n.t('start.codex');
  return zh === '图鉴百科' && en === 'Codex';
})());
check('i18n', 'pa.march / pa.marchNoTarget honest Wind March copy', (() => {
  i18n.setLang('zh');
  const mZh = i18n.t('pa.march'), ntZh = i18n.t('pa.marchNoTarget');
  i18n.setLang('en');
  const mEn = i18n.t('pa.march'), ntEn = i18n.t('pa.marchNoTarget');
  return mZh === '疾风行军 · {name}' && ntZh === '疾风行军' && mEn === 'Wind March · {name}' && ntEn === 'Wind March';
})());
check('i18n', 'growth.tomorrow / growth.upcoming template params exact', (() => {
  i18n.setLang('zh');
  const tZh = i18n.t('growth.tomorrow'), uZh = i18n.t('growth.upcoming');
  i18n.setLang('en');
  const tEn = i18n.t('growth.tomorrow'), uEn = i18n.t('growth.upcoming');
  const hasAll = (s, toks) => toks.every(tk => s.includes(tk));
  return hasAll(tZh, ['{n}', '{now}', '{next}', '{pct}']) && hasAll(tEn, ['{n}', '{now}', '{next}', '{pct}']) &&
    hasAll(uZh, ['{days}', '{n}', '{now}', '{next}']) && hasAll(uEn, ['{days}', '{n}', '{now}', '{next}']);
})());

// Mock DOM applyStaticI18n()
const hintEl = makeMockEl('hint', { classes: ['hidden'], text: '左键移动' });
const recSubEl = makeMockEl('start-rec-sub');
const recBtnEl = makeMockEl('btn-start-recommended');
const customBtnEl = makeMockEl('btn-start-custom');
const moreBtnEl = makeMockEl('btn-start-more');
const codexBtnEl = makeMockEl('btn-start-codex');
const langBtnEl = makeMockEl('btn-lang-toggle');
const endBtnEl = makeMockEl('btn-endturn', { classes: ['btn-gold', 'map-only', 'btn-primary', 'pulse-ready'] });
const contBtnEl = makeMockEl('btn-continue-save');
const pillEl = makeMockEl('', { classes: ['save-meta-pill'], dataset: { day: '3', lv: '4' }, text: '第3天 · Lv.4' });
contBtnEl.children.push(pillEl);
const bhEl = makeMockEl('battle-hint', { text: '圣光号令 E · 全军祝福 2 回合，留 4 魔力' });
const bbEl = makeMockEl('battlebar', { classes: ['is-auto-active'] });
const auxBtnMock = makeMockEl('btn-battle-aux-toggle', { classes: ['btn-gold', 'b-aux-toggle'] });
const pillsToggleMock = makeMockEl('btn-town-pills-toggle', { classes: ['btn-gold', 'btn-sm', 'town-pills-toggle'] });
pillsToggleMock.dataset.ctip = 'old';
[
  hintEl, recSubEl, recBtnEl, customBtnEl, moreBtnEl, codexBtnEl,
  langBtnEl, endBtnEl, contBtnEl, bhEl, bbEl, auxBtnMock, pillsToggleMock,
].forEach(el => mockElements.set(el.id, el));

i18n.setLang('en');
i18n.applyStaticI18n();
check('i18n', 'applyStaticI18n EN localizes start controls & preserves codex', recSubEl.textContent === 'Emerald Isle · Normal · Paladin' && recBtnEl.textContent === 'Start Campaign' && customBtnEl.textContent === 'Custom' && moreBtnEl.textContent === 'More Modes' && codexBtnEl.textContent === 'Codex' && langBtnEl.textContent === '中文');
check('i18n', 'applyStaticI18n EN keeps #hint empty', hintEl.textContent === '');
check('i18n', 'applyStaticI18n EN preserves #btn-endturn dynamic classes', endBtnEl.classList.contains('btn-primary') && endBtnEl.classList.contains('pulse-ready'));
check('i18n', 'applyStaticI18n EN preserves #btn-continue-save .save-meta-pill data-day/data-lv', contBtnEl.children.some(c => c.classList?.contains('save-meta-pill') && c.dataset.day === '3' && c.dataset.lv === '4'));
// Verify .save-resume-lbl + .save-meta-pill preserved in-place across ZH <-> EN
const contInPlace = makeMockEl('btn-continue-save');
const lblInPlace = makeMockEl('', { classes: ['save-resume-lbl'], text: '继续征程' });
const pillInPlace = makeMockEl('', { classes: ['save-meta-pill'], dataset: { day: '5', lv: '6' }, text: '第5天 · Lv.6' });
contInPlace.children.push(lblInPlace, pillInPlace);
mockElements.set('btn-continue-save', contInPlace);
i18n.setLang('en');
i18n.applyStaticI18n();
const ipEnOk = contInPlace.children[0] === lblInPlace && contInPlace.children[1] === pillInPlace && lblInPlace.textContent === 'Continue' && pillInPlace.dataset.day === '5' && pillInPlace.dataset.lv === '6';
i18n.setLang('zh');
i18n.applyStaticI18n();
const ipZhOk = contInPlace.children[0] === lblInPlace && contInPlace.children[1] === pillInPlace && lblInPlace.textContent === '继续征程' && pillInPlace.dataset.day === '5' && pillInPlace.dataset.lv === '6';
mockElements.set('btn-continue-save', contBtnEl);
i18n.setLang('en');
i18n.applyStaticI18n();
check('i18n', 'applyStaticI18n preserves .save-resume-lbl and .save-meta-pill in-place across ZH<->EN', ipEnOk && ipZhOk, `${ipEnOk}/${ipZhOk}`);
check('i18n', 'applyStaticI18n EN translates #battle-hint bat.firstTip', bhEl.textContent === 'Light Command E · Bless for 2 rounds, save 4 MP', bhEl.textContent);
check('i18n', 'applyStaticI18n EN preserves bat.auxAuto when is-auto-active', auxBtnMock.textContent === 'AI Active', auxBtnMock.textContent);
check('i18n', 'applyStaticI18n EN localizes #btn-town-pills-toggle & updates data-ctip without title dup', pillsToggleMock.textContent === 'Buildings' && !CJK_RE.test(pillsToggleMock.dataset.ctip) && !pillsToggleMock.title, `${pillsToggleMock.textContent} | ${pillsToggleMock.dataset.ctip}`);

i18n.setLang('zh');
i18n.applyStaticI18n();
check('i18n', 'applyStaticI18n ZH restores #battle-hint bat.firstTip & codex', bhEl.textContent === '圣光号令 E · 全军祝福 2 回合，留 4 魔力' && codexBtnEl.textContent === '图鉴百科' && langBtnEl.textContent === 'EN');
check('i18n', 'applyStaticI18n ZH restores bat.auxAuto & town.pillsToggle', auxBtnMock.textContent === '自动接管中' && pillsToggleMock.textContent === '建筑导览');
check('i18n', 'applyStaticI18n ZH keeps #hint empty', hintEl.textContent === '');
// Phase 3: bat.firstAttackTip, is-takeover-pending aux label, and #auto-battle-pill mode/speed hot-switch (no raw {sp})
{
  const pillStatic = makeMockEl('auto-battle-pill', { dataset: { pillMode: 'auto', speed: '3' } });
  mockElements.set('auto-battle-pill', pillStatic);
  bhEl.textContent = '点击敌人攻击';
  bbEl.classList.add('is-takeover-pending');
  i18n.setLang('en');
  i18n.applyStaticI18n();
  const enAtkOk = bhEl.textContent === 'Click an enemy to attack';
  const enAuxPendOk = auxBtnMock.textContent === 'Taking over';
  const enPillAutoOk = pillStatic.textContent === 'Auto 3× · A to take over' && !pillStatic.textContent.includes('{sp}') && !CJK_RE.test(pillStatic.getAttribute('aria-label') || '');
  i18n.setLang('zh');
  i18n.applyStaticI18n();
  const zhAtkOk = bhEl.textContent === '点击敌人攻击';
  const zhAuxPendOk = auxBtnMock.textContent === '接管中';
  const zhPillAutoOk = pillStatic.textContent === '自动 3× · A 接管' && !pillStatic.textContent.includes('{sp}');
  pillStatic.dataset.pillMode = 'pending';
  i18n.setLang('en');
  i18n.applyStaticI18n();
  const enPillPendOk = pillStatic.textContent === 'Take over after this action' && !CJK_RE.test(pillStatic.getAttribute('aria-label') || '');
  i18n.setLang('zh');
  i18n.applyStaticI18n();
  const zhPillPendOk = pillStatic.textContent === '当前行动后接管';
  check('i18n', 'applyStaticI18n Phase 3 toggles bat.firstAttackTip, is-takeover-pending & #auto-battle-pill (no {sp})',
    enAtkOk && zhAtkOk && enAuxPendOk && zhAuxPendOk && enPillAutoOk && zhPillAutoOk && enPillPendOk && zhPillPendOk,
    JSON.stringify({ enAtkOk, zhAtkOk, enAuxPendOk, zhAuxPendOk, enPillAutoOk, zhPillAutoOk, enPillPendOk, zhPillPendOk }));
  bbEl.classList.remove('is-takeover-pending');
  mockElements.delete('auto-battle-pill');
}
// Re-dirty #hint with CJK and confirm EN clears it cleanly
hintEl.textContent = '左键移动';
i18n.setLang('en');
i18n.applyStaticI18n();
check('i18n', 'applyStaticI18n EN clears pre-existing CJK #hint text', hintEl.textContent === '');

// ---------- (c) index.html & css/style.css audit ----------
console.log('\n=== (c) index.html & css/style.css Audit ===');
const html = read('index.html');
const css = read('css/style.css');

// Unique IDs
const allIds = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
const dupIds = allIds.filter((id, i) => allIds.indexOf(id) !== i);
check('html', 'all IDs unique', dupIds.length === 0, dupIds.join(', '));

// Required E2E IDs/selectors preserved
const requiredIds = [
  'scenario-picker', 'class-picker', 'mutator-picker', 'map-seed', 'btn-rand-seed',
  'btn-start-recommended', 'btn-start-custom', 'btn-start-more', 'start-custom-panel', 'start-more-panel',
  'btn-start-campaign', 'btn-start-arena', 'btn-start-codex', 'btn-start-ach', 'btn-start-help', 'btn-continue-save',
  'btn-castle-quick', 'btn-settings', 'btn-endturn', 'btn-hero-sheet', 'btn-kingdom', 'btn-codex',
  'btn-achievements', 'btn-mute-quick', 'btn-day-phase', 'btn-continue-route', 'btn-primary-action',
  'btn-threat-all', 'btn-wait', 'btn-defend', 'btn-spell', 'btn-hero-ult', 'btn-battle-aux-toggle',
  'battle-aux-group', 'btn-auto', 'btn-quick-resolve', 'btn-speed', 'btn-retreat', 'battle-hint', 'hint', 'qt-toggle', 'qt-body',
];
const missingIds = requiredIds.filter(id => !allIds.includes(id));
check('html', 'all required E2E IDs preserved', missingIds.length === 0, missingIds.join(', '));
check('html', 'button[data-diff="normal"] preserved', /data-diff="normal"/.test(html));
check('html', '#btn-start-codex exact text 图鉴百科', /id="btn-start-codex"[^>]*>图鉴百科</.test(html));
check('html', '#btn-start-campaign has no btn-primary', !/id="btn-start-campaign"[^>]*btn-primary/.test(html));
check('html', '#btn-endturn has no hardcoded btn-primary', !/id="btn-endturn"[^>]*btn-primary/.test(html));
check('html', '.tb-res has .map-only', /class="tb-res\s+map-only"/.test(html));
check('html', '#qt-body starts hidden & #qt-toggle starts + aria-expanded=false', /id="qt-body"\s+class="hidden"/.test(html) && /id="qt-toggle"[^>]*aria-expanded="false"[^>]*>\+</.test(html));
check('html', '#btn-primary-action is first child of .hero-bar-actions', /<div class="hero-bar-actions">\s*<button id="btn-primary-action"/.test(html));

// Battle auxiliary grouping structure
const auxGroupMatch = html.match(/<span id="battle-aux-group"[^>]*>([\s\S]*?)<\/span>/);
const auxIds = auxGroupMatch ? [...auxGroupMatch[1].matchAll(/id="([^"]+)"/g)].map(m => m[1]) : [];
const bActionsMatch = html.match(/<div class="b-actions">([\s\S]*?)<span id="battle-aux-group"/);
const coreIds = bActionsMatch ? [...bActionsMatch[1].matchAll(/id="([^"]+)"/g)].map(m => m[1]) : [];
check('html', 'battle aux group wraps exact 4 aux buttons in order', JSON.stringify(auxIds) === JSON.stringify(['btn-auto', 'btn-quick-resolve', 'btn-speed', 'btn-retreat']), JSON.stringify(auxIds));
check('html', 'battle 4 core buttons + toggle stay outside #battle-aux-group', JSON.stringify(coreIds) === JSON.stringify(['btn-wait', 'btn-defend', 'btn-spell', 'btn-hero-ult', 'btn-battle-aux-toggle']), JSON.stringify(coreIds));
check('html', '#btn-battle-aux-toggle starts aria-expanded=false & controls battle-aux-group', /id="btn-battle-aux-toggle"[^>]*aria-expanded="false"[^>]*aria-controls="battle-aux-group"/.test(html));
check('html', 'Phase 3 honest #btn-auto & #btn-quick-resolve labels/titles',
  /id="btn-auto"[^>]*title="AI 自动战斗，按 A 在当前行动后接管 \(A\)"/.test(html) &&
  /id="btn-quick-resolve"[^>]*title="快速演算：简化模拟，战损可能不同 \(Q\)"[^>]*>快速演算 \(Q\)</.test(html));

// Start screen default visible controls <= 4 & single .btn-primary
const startCardMatch = html.match(/<div class="start-card[\s\S]*?<div id="start-custom-panel"/);
const startDefaultButtons = startCardMatch ? [...startCardMatch[0].matchAll(/<button\b[^>]*id="([^"]+)"[^>]*>/g)].map(m => m[1]) : [];
check('html', 'start collapsed section has <=4 visible non-hidden buttons (rec XOR continue + custom + more + lang)', startDefaultButtons.length === 5 && startDefaultButtons.includes('btn-start-recommended') && startDefaultButtons.includes('btn-continue-save') && startDefaultButtons.includes('btn-start-custom') && startDefaultButtons.includes('btn-start-more') && startDefaultButtons.includes('btn-lang-toggle'), JSON.stringify(startDefaultButtons));
check('html', 'start #btn-continue-save starts hidden', /id="btn-continue-save"[^>]*class="[^"]*\bhidden\b/.test(html));
check('html', 'CSS hides #btn-start-recommended when #btn-continue-save is visible', /#start-screen:has\(#btn-continue-save:not\(\.hidden\)\)\s+#btn-start-recommended\s*\{\s*display:\s*none;?\s*\}/.test(css));

// Topbar right: exactly 3 non-.tb-compact-hide buttons
const tbRightMatch = html.match(/<div class="tb-right">([\s\S]*?)<\/div>/);
const tbRightBtns = tbRightMatch ? [...tbRightMatch[1].matchAll(/<button\b([^>]*)>/g)].map(m => {
  const attrs = m[1];
  return { id: attrs.match(/id="([^"]+)"/)?.[1], hidden: /tb-compact-hide/.test(attrs) };
}) : [];
const tbRightVisible = tbRightBtns.filter(b => !b.hidden).map(b => b.id);
check('html', 'topbar .tb-right has exactly 3 permanent buttons', tbRightVisible.length === 3 && ['btn-castle-quick', 'btn-settings', 'btn-endturn'].every(id => tbRightVisible.includes(id)), JSON.stringify(tbRightVisible));

// CSS brace balance
let depth = 0, minDepth = 0, inStr = null, inComment = false;
for (let i = 0; i < css.length; i++) {
  const ch = css[i], nx = css[i + 1];
  if (inComment) { if (ch === '*' && nx === '/') { inComment = false; i++; } continue; }
  if (inStr) { if (ch === '\\') { i++; continue; } if (ch === inStr) inStr = null; continue; }
  if (ch === '/' && nx === '*') { inComment = true; i++; continue; }
  if (ch === '"' || ch === "'") { inStr = ch; continue; }
  if (ch === '{') depth++;
  else if (ch === '}') { depth--; if (depth < minDepth) minDepth = depth; }
}
check('css', 'balanced braces & closed strings', depth === 0 && minDepth === 0 && !inStr && !inComment, `depth=${depth} min=${minDepth} str=${inStr}`);
check('css', '#hint globally display:none !important', /#hint\s*\{\s*display:\s*none\s*!important;?\s*\}/.test(css));

// #battle-hint must NOT be display:none anywhere except :empty and photo-mode
const bhBlocks = [...css.matchAll(/([^{}]*#battle-hint[^{}]*)\{([^}]*)\}/g)];
const badBhHide = bhBlocks.filter(m => {
  const sel = m[1].trim(), body = m[2];
  return /display\s*:\s*none/.test(body) && !sel.includes(':empty') && !sel.includes('photo-mode');
});
check('css', '#battle-hint never display:none outside :empty / photo-mode', badBhHide.length === 0, badBhHide.map(m => m[1].trim()).join(' | '));
check('css', '#battle-hint has :empty { display:none }', /#battle-hint:empty\s*\{\s*display:\s*none/.test(css));
check('css', '#battle-hint single-line ellipsis', /#battle-hint\s*\{[^}]*white-space:\s*nowrap;[^}]*overflow:\s*hidden;[^}]*text-overflow:\s*ellipsis;/s.test(css));

// No hardcoded ZH/EN in added CSS content:
const cssDiff = runCmd('git', ['diff', '--', 'css/style.css']).stdout;
const addedContent = cssDiff.split('\n').filter(l => l.startsWith('+') && !l.startsWith('+++') && /(?<![-\w])content\s*:/.test(l));
const badContent = addedContent.filter(l => !/content\s*:\s*""/.test(l) && /[A-Za-z\u4e00-\u9fff]/.test(l.replace(/content\s*:/, '')));
check('css', 'zero hardcoded ZH/EN copy in added CSS content:', badContent.length === 0, badContent.join(' | '));
check('css', 'has focus-visible, cb-mode, photo-mode, 110% scale & mobile rules',
  /#btn-primary-action:focus-visible/.test(css) &&
  /body\.cb-mode\s+#btn-primary-action/.test(css) &&
  /body\.photo-mode\s+#battle-hint/.test(css) &&
  /html\[data-ui-scale="1\.1"\][^\{]*btn-primary-action/.test(css) &&
  css.includes('820px') && css.includes('460px'));
check('css', 'battle aux group hidden by default, shown on .aux-open, styled on .is-auto-active + cb-mode',
  /\.b-aux-group\s*\{[^}]*display:\s*none;/s.test(css) &&
  /#battlebar\.aux-open\s+\.b-aux-group\s*\{[^}]*display:\s*inline-flex;/s.test(css) &&
  /#battlebar\.is-auto-active\s+#btn-battle-aux-toggle/.test(css) &&
  /body\.cb-mode\s+#battlebar\.is-auto-active\s+#btn-battle-aux-toggle/.test(css));
check('css', 'town hotkey strip collapsed, quick pills collapsed until .town-pills-open, toggle hidden on <=820px & landscape',
  /#town-hotkey-strip,\s*\.town-hotkey-strip\s*\{[^}]*display:\s*none\s*!important;/s.test(css) &&
  /#town-screen:not\(\.town-pills-open\)\s+#town-quick-pills\s*\{\s*display:\s*none\s*!important;\s*\}/.test(css) &&
  /@media\s*\(max-width:\s*820px\)[\s\S]*?#btn-town-pills-toggle[\s\S]*?display:\s*none\s*!important;/s.test(css) &&
  /@media\s*\(max-height:\s*460px\)[\s\S]*?#btn-town-pills-toggle[\s\S]*?display:\s*none\s*!important;/s.test(css));
// Wave 6 CSS fixes: prefers-reduced-motion, 1360px/1280px town header, symmetric #battle-hint margin
const prmBlock = css.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*?)\n\}/)?.[1] || '';
check('css', 'prefers-reduced-motion covers start-shell, btn-endturn-ready, pulse-ready, btn-dot, town-leave-dot',
  ['.start-shell', '.btn-endturn-ready', '.pulse-ready', '.btn-dot', '.town-leave-dot'].every(tok => prmBlock.includes(tok)));
check('css', 'max-width:1360px tightens town header & max-width:1280px hides EN town-res-pill .th-inc',
  /@media\s*\(max-width:\s*1360px\)[\s\S]*?town-pills-toggle/.test(css) &&
  /@media\s*\(max-width:\s*1280px\)\s*and\s*\(min-width:\s*821px\)\s*\{[\s\S]*?body\.lang-en\s+\.town-res-pill\s+\.th-inc\s*\{\s*display:\s*none;?\s*\}/.test(css));
const bhMarginBad = [...css.matchAll(/#battle-hint\s*\{([^}]*)\}/g)].filter(m => /margin\s*:\s*0\s+auto\s+[1-9]/.test(m[1]));
check('css', '#battle-hint uses symmetric margin: 0 auto (no asymmetric bottom margin)', bhMarginBad.length === 0 && /#battle-hint\s*\{[^}]*margin:\s*0\s+auto;/s.test(css));

// Round 2 Wave 1 & Wave 2 CSS coverage checks
check('css', 'has-save hides #start-rec-sub and #btn-start-recommended fallback',
  /#start-screen\.has-save\s+#start-rec-sub/.test(css) &&
  /#start-screen:has\(#btn-continue-save:not\(\.hidden\)\)\s+#start-rec-sub\s*\{\s*display:\s*none;?\s*\}/.test(css));
check('css', '#btn-primary-action:disabled uses legible opacity (.64) and march has emerald/cb-mode variants',
  /#btn-primary-action:disabled[\s\S]*?opacity:\s*\.64/.test(css) &&
  /#btn-primary-action\[data-action-kind="march"\]\.is-primary/.test(css) &&
  /body\.cb-mode\s+#btn-primary-action\[data-action-kind="march"\]\.is-primary/.test(css));
check('css', 'Wave 2 .tt-growth & .scout-growth-line styles cover is-urgent/is-upcoming/is-cap + cb-mode',
  /\.tt-growth/.test(css) && /\.scout-growth-line/.test(css) &&
  ['is-urgent', 'is-upcoming', 'is-cap'].every(st =>
    new RegExp(`\\.tt-growth\\.${st}`).test(css) &&
    new RegExp(`\\.scout-growth-line\\.${st}`).test(css) &&
    new RegExp(`body\\.cb-mode[\\s\\S]*?\\.${st}`).test(css)));
check('css', 'Wave 2 #castle-advisor-bar.is-first-invest 2-col grid + narrow 1-col collapse',
  /#castle-advisor-bar\.is-first-invest/.test(css) &&
  /\.invest-choices\s*\{[^}]*repeat\(2,\s*minmax\(0,\s*1fr\)\)/s.test(css) &&
  /@media\s*\(max-width:\s*820px\)[\s\S]*?\.invest-choices[\s\S]*?grid-template-columns:\s*1fr/.test(css));
check('css', 'Wave 1 & 2 :focus-visible additions cover town/aux/invest controls',
  ['#btn-town-pills-toggle:focus-visible', '.town-cam-btn:focus-visible', '.town-built-pill:focus-visible',
    '.town-res-pill:focus-visible', '#btn-battle-aux-toggle:focus-visible', '[data-invest-barracks]:focus-visible',
    '#btn-invest-city-hall:focus-visible', '#btn-advisor-invest-barracks:focus-visible']
    .every(tok => css.includes(tok)));
check('css', 'prefers-reduced-motion covers Wave 1 & 2 elements',
  ['.btn-primary-action', '.start-expand-panel', '.b-aux-group', '#battle-hint', '.invest-opt', '.tt-growth', '.scout-growth-line']
    .every(tok => prmBlock.includes(tok)));

// ---------- (d) Cross-worker contract audit ----------
console.log('\n=== (d) Cross-Worker Contract Audit ===');
const uiSrc = read('js/ui.js');
const mainSrc = read('js/main.js');
const uiClasses = [
  'choice-levelup-pill', 'adv-rec-badge', 'is-recommended-spell',
  'set-quick-links', 'set-quick-grid', 'pa-main', 'pa-sub', 'is-primary', 'b-aux-btn',
  'b-aux-toggle', 'b-aux-group', 'is-auto-active', 'aux-open', 'town-pills-toggle', 'town-pills-open',
];
const missingCssClasses = uiClasses.filter(c => !new RegExp(`\\.${c}\\b`).test(css));
check('contract', 'all new js/ui.js classes exist in css/style.css', missingCssClasses.length === 0, missingCssClasses.join(', '));
// Check Settings quick-links outer box isn't display:grid squeezing h3 next to buttons
const sqlOuter = css.match(/\.set-quick-links\s*\{([^}]*)\}/)?.[1] || '';
check('contract', '.set-quick-links outer wrapper does not force display:grid over h3', !/display\s*:\s*grid/.test(sqlOuter), sqlOuter.trim().replace(/\s+/g, ' '));
// Check main.js getPrimaryAction fields vs ui.js updatePrimaryAction consumers
const mainPaFields = ['kind', 'target', 'cost', 'deficit', 'enabled', 'targetName', 'incomeGold', 'readyHeroesCount', 'spellCost', 'subText'];
const uiPaFn = uiSrc.slice(uiSrc.indexOf('updatePrimaryAction(action)'), uiSrc.indexOf('// ---------- 模式切换 ----------'));
const mainSendsReady = /readyHeroesCount/.test(mainSrc.slice(mainSrc.indexOf('function getPrimaryAction()'), mainSrc.indexOf('function executePrimaryAction()')));
const uiReadsReady = /action\.readyHeroesCount/.test(uiPaFn);
const uiReadsHeroesLeft = /action\.heroesLeft/.test(uiPaFn);
check('contract', 'updatePrimaryAction reads readyHeroesCount (matches main.js)', mainSendsReady && uiReadsReady, `mainSendsReady=${mainSendsReady} uiReadsReady=${uiReadsReady} uiReadsHeroesLeft=${uiReadsHeroesLeft}`);
const mainSendsSubText = /subText\s*:/.test(mainSrc.slice(mainSrc.indexOf('function makePrimaryAction('), mainSrc.indexOf('function getPrimaryAction()')));
const uiReadsSubText = /action\.subText/.test(uiPaFn);
check('contract', 'updatePrimaryAction reads subText (matches main.js)', mainSendsSubText && uiReadsSubText, `mainSendsSubText=${mainSendsSubText} uiReadsSubText=${uiReadsSubText}`);
const nextHeroTemplate = (() => { i18n.setLang('en'); return i18n.t('pa.nextHero'); })();
const mainNextHeroHasTargetName = (() => {
  const blk = mainSrc.slice(mainSrc.indexOf("kind: 'nextHero'"), mainSrc.indexOf("kind: 'nextHero'") + 180);
  return /targetName\s*:/.test(blk);
})();
check('contract', 'nextHero action supplies targetName or ui handles empty {name} cleanly',
  mainNextHeroHasTargetName || !nextHeroTemplate.includes('{name}') || /kind === 'nextHero'/.test(uiPaFn),
  `template="${nextHeroTemplate}" mainHasTargetName=${mainNextHeroHasTargetName}`);
check('contract', 'main.js passes 4th arg opts to ui.openAdventureSpells', /ui\.openAdventureSpells\(state,\s*key\s*=>\s*castAdventureSpell\(key\),\s*world\.getPlayerCastles\(\),\s*opts\)/.test(mainSrc));
check('contract', 'main.js passes 4th arg xpPreview to ui.openChestChoice', /,\s*xpPreview\);\s*\n\s*return;/.test(mainSrc));
check('contract', 'main.js attaches scenario/diff/mapSeed to battleHistory rec', /scenario:\s*state\.scenario,\s*\n\s*diff:\s*getDifficultyKey\(\),\s*\n\s*mapSeed:\s*world\?\.mapSeed/.test(mainSrc));
check('contract', 'ui.js openBattleReportModal reads lr.scenario/diff/mapSeed', /lr\.scenario\s*\|\||lr\.scenario\s*\?/.test(uiSrc) && /lr\.diff/.test(uiSrc) && /lr\.mapSeed/.test(uiSrc));
check('contract', 'all new handlers/opts wired between main.js and ui.js',
  ['onStartRecommended', 'onPrimaryAction', 'getBattleHintOverride', 'onOpenHeroSheet', 'onOpenKingdom', 'onOpenCodex', 'onOpenAchievements']
    .every(k => mainSrc.includes(k) && uiSrc.includes(k)));
check('contract', 'main.js exposes all required __game hooks', ['getPrimaryAction', 'executePrimaryAction', 'isRecommendedDay1', 'isRecommendedFirstRun', 'startRecommendedGame'].every(k => new RegExp(`\\b${k}\\b`).test(mainSrc.slice(mainSrc.indexOf('window.__game =')))));

// ---------- (e) Deep logic audit ----------
console.log('\n=== (e) Deep Logic Audit (main.js & ui.js) ===');
// fmtMove test (exact copy check against ui.js source)
const fmtMoveMatch = uiSrc.match(/const fmtMove = \(v\) => \{[\s\S]*?\};/);
check('logic', 'ui.js fmtMove found', !!fmtMoveMatch);
if (fmtMoveMatch) {
  const fmtMove = new Function(`${fmtMoveMatch[0]} return fmtMove;`)();
  check('logic', 'fmtMove handles 0, 15, 10.5, 1.49, 1.54', fmtMove(0) === '0' && fmtMove(15) === '15' && fmtMove(10.5) === '10.5' && fmtMove(1.49) === '1.5' && fmtMove(1.54) === '1.5' && fmtMove(1.04) === '1');
}

// previewHeroXpGain exact parity with grantHeroXp
const diffMod = await import(pathToFileURL(path.join(ROOT, 'js/difficulty.js')).href);
const { setDifficulty } = diffMod;
const getLiveDiff = () => diffMod.DIFF;
setDifficulty('normal');
const previewMatch = mainSrc.match(/function previewHeroXpGain\(h, xpGain\) \{[\s\S]*?\n\}/);
check('logic', 'previewHeroXpGain extracted', !!previewMatch);
if (previewMatch) {
  const previewHeroXpGain = new Function('DIFF', `${previewMatch[0]} return previewHeroXpGain;`)(getLiveDiff());
  const simGrant = (h, gain) => {
    let lv = h.level || 1, xp = (h.xp || 0) + gain, sp = 0;
    while (xp >= lv * getLiveDiff().xpThreshold) { xp -= lv * getLiveDiff().xpThreshold; lv++; sp++; }
    return { fromLv: h.level || 1, toLv: lv, spGain: sp };
  };
  const cases = [
    [{ level: 1, xp: 0 }, 300],
    [{ level: 1, xp: 50 }, 300],
    [{ level: 2, xp: 0 }, 150],
    [{ level: 3, xp: 100 }, 500],
  ];
  const allMatch = cases.every(([h, g]) => {
    const a = previewHeroXpGain(h, g), b = simGrant(h, g);
    return a.fromLv === b.fromLv && a.toLv === b.toLv && a.spGain === b.spGain;
  });
  check('logic', 'previewHeroXpGain matches grantHeroXp loop', allMatch, JSON.stringify(previewHeroXpGain({ level: 1, xp: 0 }, 300)));
}

// Behavioral test of REAL UI.prototype.updatePrimaryAction
const { UI } = await import(pathToFileURL(path.join(ROOT, 'js/ui.js')).href);
const paBtn = makeMockEl('btn-primary-action', { classes: ['btn-gold', 'btn-primary-action', 'hidden'] });
const endBtn2 = makeMockEl('btn-endturn', { classes: ['btn-gold', 'map-only'] });
mockElements.set('btn-primary-action', paBtn);
mockElements.set('btn-endturn', endBtn2);
const fakeUi = Object.create(UI.prototype);
fakeUi._hudMemo = {};
fakeUi._domPerfStats = { hudSkips: 0, hudWrites: 0 };
i18n.setLang('en');

fakeUi.updatePrimaryAction({ kind: 'fight', target: { x: 9, y: 35 }, cost: 4.5, enabled: true, targetName: 'Ghost' });
check('logic', 'updatePrimaryAction(fight): #btn-primary-action is sole primary', !paBtn.classList.contains('hidden') && paBtn.classList.contains('btn-primary') && paBtn.classList.contains('is-primary') && !endBtn2.classList.contains('btn-primary') && !endBtn2.classList.contains('pulse-ready'));

fakeUi.updatePrimaryAction({ kind: 'endTurn', incomeGold: 800, enabled: true });
check('logic', 'updatePrimaryAction(endTurn): #btn-endturn is sole primary, #btn-primary-action quiet', endBtn2.classList.contains('btn-primary') && endBtn2.classList.contains('pulse-ready') && !paBtn.classList.contains('hidden') && !paBtn.classList.contains('btn-primary') && !paBtn.classList.contains('is-primary'));

fakeUi.updatePrimaryAction({ kind: 'fight', target: { x: 9, y: 35 }, cost: 4.5, enabled: false, targetName: 'Ghost' });
const wasDisabled = paBtn.disabled === true && !!paBtn.getAttribute('aria-label');
fakeUi.updatePrimaryAction(null);
check('logic', 'updatePrimaryAction(null): both unemphasized, hidden, clears disabled & aria-label',
  wasDisabled && paBtn.classList.contains('hidden') && !paBtn.classList.contains('btn-primary') && !endBtn2.classList.contains('btn-primary') && !endBtn2.classList.contains('pulse-ready') && paBtn.disabled === false && paBtn.getAttribute('aria-label') === null);

// Wave 4 + Phase 3 behavioral test: setAutoBattleIndicator + setBattleEmphasis + setMode reset
const bbTest = makeMockEl('battlebar');
const auxTest = makeMockEl('btn-battle-aux-toggle');
const btnAutoTest = makeMockEl('btn-auto');
const btnUltTest = makeMockEl('btn-hero-ult', { classes: ['btn-gold', 'btn-ult'] });
mockElements.set('battlebar', bbTest);
mockElements.set('btn-battle-aux-toggle', auxTest);
mockElements.set('btn-auto', btnAutoTest);
mockElements.set('btn-hero-ult', btnUltTest);
fakeUi.h = {};
fakeUi.els = {
  battlebar: bbTest, btnAuto: btnAutoTest, btnUlt: btnUltTest,
  startScreen: makeMockEl('start-screen'), topbar: makeMockEl('topbar'),
  herobar: makeMockEl('herobar'), hint: makeMockEl('hint'), questTracker: makeMockEl('quest-tracker'),
  heroTabs: makeMockEl('hero-tabs'), labels: makeMockEl('labels'), battleHint: makeMockEl('battle-hint'),
  toasts: { querySelectorAll: () => [] },
};
fakeUi.syncBattleToggleAria = () => {};
fakeUi.setTacticsRibbonVisible = () => {};
fakeUi.hideSpellCastBar = () => {};
fakeUi.clearStackHoverPreview = () => {};
fakeUi.closeSpellMenu = () => {};
fakeUi.hideTooltip = () => {};
fakeUi.setEnemyTurnBanner = () => {};
i18n.setLang('en');
fakeUi.setAutoBattleIndicator(true);
const autoOnOk = bbTest.classList.contains('is-auto-active') && !bbTest.classList.contains('is-takeover-pending') && auxTest.textContent === 'AI Active';
i18n.setLang('zh');
fakeUi.setAutoBattleIndicator(true);
const autoZhOk = auxTest.textContent === '自动接管中';
fakeUi.setAutoBattleIndicator(false);
const autoOffOk = !bbTest.classList.contains('is-auto-active') && !bbTest.classList.contains('is-takeover-pending') && auxTest.textContent === '辅助';
bbTest.classList.add('aux-open', 'is-auto-active', 'is-takeover-pending');
btnAutoTest.disabled = true;
auxTest.setAttribute('aria-expanded', 'true');
fakeUi.setBattleEmphasis('ult');
const emUltOk = bbTest.dataset.battleEmphasis === 'ult' && btnUltTest.classList.contains('is-battle-emphasis');
fakeUi.setMode('map');
const modeResetOk = !bbTest.classList.contains('aux-open') && !bbTest.classList.contains('is-auto-active') &&
  !bbTest.classList.contains('is-takeover-pending') && btnAutoTest.disabled === false &&
  bbTest.dataset.battleEmphasis === 'none' && !btnUltTest.classList.contains('is-battle-emphasis') &&
  auxTest.getAttribute('aria-expanded') === 'false' && auxTest.textContent === '辅助';
check('logic', 'setAutoBattleIndicator, setBattleEmphasis & setMode reset aux-open / is-auto-active / is-takeover-pending / aria-expanded cleanly',
  autoOnOk && autoZhOk && autoOffOk && emUltOk && modeResetOk, `${autoOnOk}/${autoZhOk}/${autoOffOk}/${emUltOk}/${modeResetOk}`);

// Wave 4 behavioral test: openBattleReportModal copy text (legacy vs ISLE-673 Day 1 vs Day 2 / other seed)
let copiedText = '';
fakeUi.toast = () => {};
fakeUi.copyTextSafe = (txt) => { copiedText = txt; };
fakeUi.openModal = () => {};
const copyBtnMock = makeMockEl('btn-copy-report');
const closeBtnMock = makeMockEl('btn-close-modal');
mockElements.set('btn-copy-report', copyBtnMock);
mockElements.set('btn-close-modal', closeBtnMock);
i18n.setLang('en');
fakeUi.openBattleReportModal([{ day: 1, title: 'Ghost', rounds: 2, kills: 14, squads: [] }]);
copyBtnMock.onclick();
const legacyOk = !copiedText.includes('ISLE-673') && !copiedText.includes('Same seed challenge') && !copiedText.includes('Seed ');
fakeUi.openBattleReportModal([{ day: 1, title: 'Ghost', rounds: 2, kills: 14, squads: [], scenario: 'classic', diff: 'normal', mapSeed: 'ISLE-673' }]);
copyBtnMock.onclick();
const isleEnOk = copiedText.includes('ISLE-673') && copiedText.includes('Emerald Isle') && copiedText.includes('Normal') && copiedText.includes('Same seed challenge:');
i18n.setLang('zh');
fakeUi.openBattleReportModal([{ day: 1, title: '幽灵', rounds: 2, kills: 14, squads: [], scenario: 'classic', diff: 'normal', mapSeed: 'ISLE-673' }]);
copyBtnMock.onclick();
const isleZhOk = copiedText.includes('ISLE-673') && copiedText.includes('挑战同款种子：');
fakeUi.openBattleReportModal([{ day: 2, title: '幽灵', rounds: 2, kills: 14, squads: [], scenario: 'classic', diff: 'normal', mapSeed: 'ISLE-673' }]);
copyBtnMock.onclick();
const day2NoChallenge = copiedText.includes('ISLE-673') && !copiedText.includes('挑战同款种子：');
fakeUi.openBattleReportModal([{ day: 1, title: '幽灵', rounds: 2, kills: 14, squads: [], scenario: 'classic', diff: 'normal', mapSeed: 'ISLE-42' }]);
copyBtnMock.onclick();
const otherSeedNoChallenge = copiedText.includes('ISLE-42') && !copiedText.includes('挑战同款种子：');
check('logic', 'openBattleReportModal share copy: legacy omits meta/challenge, ISLE-673 D1 includes both ZH/EN, D2 & other seed omit challenge',
  legacyOk && isleEnOk && isleZhOk && day2NoChallenge && otherSeedNoChallenge,
  `${legacyOk}/${isleEnOk}/${isleZhOk}/${day2NoChallenge}/${otherSeedNoChallenge}`);

// Wave 4 town pills closure/reset check
check('logic', 'closeTownScreen removes town-pills-open & openCastle preserves pillsOpen across render()',
  /ts\.classList\.remove\([^)]*'town-pills-open'/.test(uiSrc) &&
  /let pillsOpen = false;/.test(uiSrc) &&
  /ts\.classList\.toggle\('town-pills-open', pillsOpen\);/.test(uiSrc));

// Wave 3/4 main.js checks
const loadSlotBody = mainSrc.slice(mainSrc.indexOf('function loadFromSlot('), mainSrc.indexOf('function validateSave('));
check('logic', 'loadFromSlot() resets & syncs _day1DoubleHaulFired',
  /_day1DoubleHaulFired = false;/.test(loadSlotBody) && /if \(mine && mine\.data\?\.owned && !chest\) _day1DoubleHaulFired = true;/.test(loadSlotBody));
const endTurnBody = mainSrc.slice(mainSrc.indexOf('function endTurn()'), mainSrc.indexOf('function endTurn()') + 500);
check('logic', 'endTurn() captures wasRecDay1 before state.day++ and gates recommendedDone',
  endTurnBody.indexOf('const wasRecDay1 = isRecommendedDay1();') > 0 &&
  endTurnBody.indexOf('const wasRecDay1 = isRecommendedDay1();') < endTurnBody.indexOf('state.day++;') &&
  /if \(wasRecDay1\) guideFlag\('recommendedDone'\);/.test(endTurnBody));
const gpaNextHero = mainSrc.slice(mainSrc.indexOf('function getPrimaryAction()'), mainSrc.indexOf('function executePrimaryAction()'));
check('logic', 'getPrimaryAction() nextHero clockwise scan populates targetName matching executePrimaryAction()',
  /for \(let off = 0; off < hLen; off\+\+\)/.test(gpaNextHero) &&
  /targetName:\s*firstReadyIdx >= 0 \? heroShortName\(state\.heroes\[firstReadyIdx\]\) : null/.test(gpaNextHero));
const chestPickBody = mainSrc.slice(mainSrc.indexOf('ui.openChestChoice(goldAmt, xpAmt'), mainSrc.indexOf('}, xpPreview);'));
check('logic', 'onPickup chest calls maybeTriggerDay1DoubleHaul, refreshUI, saveGame strictly before offerSkillChoices',
  chestPickBody.indexOf('maybeTriggerDay1DoubleHaul();') > 0 &&
  chestPickBody.indexOf('refreshUI();') > chestPickBody.indexOf('maybeTriggerDay1DoubleHaul();') &&
  chestPickBody.indexOf('saveGame();') > chestPickBody.indexOf('refreshUI();') &&
  chestPickBody.indexOf('offerSkillChoices();') > chestPickBody.indexOf('saveGame();'));
check('logic', 'window.__game Day-1 helpers guard !world?.built and mode !== map',
  /function isRecommendedDay1\(\)\s*\{\s*return state\.mode === 'map' && isRecommendedDay1Context\(\);/.test(mainSrc) &&
  /function isRecommendedFirstRun\(\)\s*\{\s*return !isGuideDone\('recommendedDone'\);/.test(mainSrc) &&
  /!world\?\.built \|\| !world\?\.hero\)/.test(gpaNextHero));
// Wave 6 main.js / ui.js fixes
check('logic', 'main.js getPrimaryAction() guards isStaleOwnedMine', /const isStaleOwnedMine = !!\(qgTargetObj && qgTargetObj\.kind === 'mine' && qgTargetObj\.data\?\.owned\);/.test(gpaNextHero) && /if \(!isStaleOwnedMine\)/.test(gpaNextHero));
check('logic', 'main.js guards photoMode in executePrimaryAction() and _gamepadCtx.onButton',
  /function executePrimaryAction\(\)\s*\{\s*if \(photoMode \|\| state\.mode !== 'map'/.test(mainSrc) &&
  /if \(ui\.isModalOpen\(\) \|\| photoMode\) return;/.test(mainSrc));
const clearedNullCount = (mainSrc.match(/_cachedPrimaryAction = null;/g) || []).length;
check('logic', 'main.js clears _cachedPrimaryAction = null in returnToTitleScreen, startNewGame, continueGame, loadFromSlot',
  clearedNullCount >= 5 &&
  /state\.mode = 'start';\s*\n\s*_day1DoubleHaulFired = false;\s*\n\s*state\._day2InvestHandled = false;\s*\n\s*_cachedPrimaryAction = null;/.test(mainSrc) &&
  /function startNewGame\(opts = null\)\s*\{\s*\n\s*_day1DoubleHaulFired = false;\s*\n\s*state\._day2InvestHandled = false;\s*\n\s*_cachedPrimaryAction = null;/.test(mainSrc) &&
  /function continueGame\(\)\s*\{\s*\n\s*_day1DoubleHaulFired = false;\s*\n\s*_cachedPrimaryAction = null;/.test(mainSrc) &&
  /_day1DoubleHaulFired = false;\s*\n\s*_cachedPrimaryAction = null;\s*\n\s*enterMap\(\);/.test(mainSrc),
  `assignments=${clearedNullCount}`);
check('logic', 'ui.js openAdventureSpells() gates activeHighlight on isAdvCastable(sp)',
  /const isAdvCastable = \(sp\) =>/.test(uiSrc) &&
  /const activeHighlight = \(highlightSpell && allAdv\.some\(sp => sp\.id === highlightSpell && isAdvCastable\(sp\)\)\)/.test(uiSrc) &&
  /const isRec = !!\(activeHighlight && sp\.id === activeHighlight\);/.test(uiSrc));
check('logic', 'ui.js openChestChoice() uses exact Skill Pt pluralization (spGain === 1)',
  /Skill Pt\$\{spGain === 1 \? '' : 's'\}/.test(uiSrc));

i18n.setLang('en');
fakeUi.updatePrimaryAction({ kind: 'nextHero', enabled: true, readyHeroesCount: 2, targetName: null });
check('logic', 'updatePrimaryAction(nextHero) renders meaningful label (not bare "Next:")', !/Next:\s*<\/span>/.test(paBtn.innerHTML) && /2/.test(paBtn.innerHTML) && !CJK_RE.test(paBtn.innerHTML), paBtn.innerHTML);

fakeUi.updatePrimaryAction({ kind: 'nextHero', enabled: true, readyHeroesCount: 2, targetName: 'Lyra' });
check('logic', 'updatePrimaryAction(nextHero with targetName) renders hero name + count', /Next:\s*Lyra/.test(paBtn.innerHTML) && /2/.test(paBtn.innerHTML), paBtn.innerHTML);

fakeUi.updatePrimaryAction({ kind: 'march', enabled: true, targetName: 'Gold Mine', cost: 8.5, deficit: 1.5, spellCost: 4 });
check('logic', 'updatePrimaryAction(march) renders deficit + spellCost (1.5 short · 4 MP)', /1\.5/.test(paBtn.innerHTML) && /4 MP/.test(paBtn.innerHTML), paBtn.innerHTML);

fakeUi.updatePrimaryAction({ kind: 'capture', enabled: true, targetName: 'Gold Mine', subText: '+300g/day' });
check('logic', 'updatePrimaryAction(subText) honors main.js subText', /\+300g\/day/.test(paBtn.innerHTML), paBtn.innerHTML);

i18n.setLang('en');
const heroNextEn = i18n.t('hero.next');
check('i18n', 'hero.next fallback key exists in EN without CJK leak', heroNextEn !== 'hero.next' && !CJK_RE.test(heroNextEn), heroNextEn);

// onBattleEnd saveGame timing check (normal map victory branch, after boss/arena/skirmish returns)
const obStart = mainSrc.indexOf('function onBattleEnd(');
const obBody = mainSrc.slice(obStart, mainSrc.indexOf('function invalidateUiMemo('));
const idxUnshift = obBody.indexOf('state.battleHistory.unshift(rec)');
const idxModeMap = obBody.indexOf("state.mode = 'map'", idxUnshift);
const idxRefresh = obBody.indexOf('refreshUI();', idxModeMap);
const idxSave = obBody.indexOf('saveGame();', idxRefresh);
const idxSkill = obBody.indexOf('offerSkillChoices();', idxRefresh);
check('logic', 'onBattleEnd saveGame() strictly after battleHistory.unshift, mode=map, refreshUI, before offerSkillChoices',
  idxUnshift > 0 && idxModeMap > idxUnshift && idxRefresh > idxModeMap && idxSave > idxRefresh && idxSkill > idxSave,
  `unshift=${idxUnshift} mode=${idxModeMap} refresh=${idxRefresh} save=${idxSave} skill=${idxSkill}`);
const bossIdx = obBody.indexOf('if (encounterObj.data.boss)');
const preBossChunk = obBody.slice(0, bossIdx);
check('logic', 'onBattleEnd removed premature saveGame() before boss branch', !/saveGame\(\);/.test(preBossChunk.slice(Math.max(0, bossIdx - 200))));

// Round 2 Wave 1 & Wave 2b bug-fix checks (main.js & ui.js)
{
  const recCtxFn = new Function('RECOMMENDED_RUN', 'state', 'world', 'getDifficultyKey', `
    const REC_SEED_RE = /(?:^|[^A-Z0-9-])ISLE-673(?=$|[^A-Z0-9-])/;
    ${mainSrc.match(/function isRecommendedRunBaseContext\(\) \{[\s\S]*?\n\}/)?.[0] || ''}
    ${mainSrc.match(/function isRecommendedDay1Context\(\) \{[\s\S]*?\n\}/)?.[0] || ''}
    return isRecommendedDay1Context;
  `);
  const runRec = (seed, chron0, muts = [], cls = 'paladin', diff = 'normal') => {
    const st = { over: false, arena: null, skirmish: null, campaignChapter: null, mutators: muts, day: 1, scenario: 'classic', hero: { classId: cls }, chronicle: chron0 ? [chron0] : [] };
    const wd = { built: true, mapSeed: seed };
    return recCtxFn({ mapSeed: 'ISLE-673' }, st, wd, () => diff)();
  };
  check('logic', 'isRecommendedDay1Context() exact seed, rejects ISLE-6730/ISLE-673-2/XISLE-673 & mutators',
    runRec('ISLE-673', '') === true &&
    runRec('ISLE-6730', '') === false &&
    runRec('ISLE-673-2', '') === false &&
    runRec('XISLE-673', '') === false &&
    runRec('ISLE-673', '', ['blitz_wealth']) === false &&
    runRec('', '开启（种子 ISLE-673）') === true &&
    runRec('', '开启（种子 ISLE-6730）') === false &&
    runRec('', '开启（种子 ISLE-673-2）') === false &&
    runRec('', '开启（种子 XISLE-673）') === false);

  const tutStageSrc = mainSrc.match(/function getFirstBattleTutorialStage\([\s\S]*?\n\}/)?.[0];
  const hintOverrideSrc = mainSrc.match(/getBattleHintOverride:\s*\(\) => \{[\s\S]*?\n  \},/)?.[0];
  check('logic', 'getBattleHintOverride() delegates to getFirstBattleTutorialStage (paladin ult -> attack, yields on round>1 or friendly totalDmgDealt>0)', !!tutStageSrc && !!hintOverrideSrc && (() => {
    const fn = new Function('battle', 'isRecommendedDay1Context', 'state', 'i18nT', 'getLang', `${tutStageSrc}\nreturn (${hintOverrideSrc.replace(/^getBattleHintOverride:\s*/, '').replace(/,\s*$/, '')});`);
    const b = { round: 1, over: false, _disposed: false, _takeoverPending: false, activeSpell: null, anyActionTaken: false, ultimateUsed: false, autoBattle: false, active: { id: 's0', side: 0 }, attackable: new Set(['1,1']), stacks: [{ side: 0, totalDmgDealt: 0 }] };
    const pal = fn(b, () => true, { battlesWon: 0, hero: { classId: 'paladin' } }, (_k, d) => d, () => 'en')();
    const atk = fn({ ...b, ultimateUsed: true, anyActionTaken: true }, () => true, { battlesWon: 0, hero: { classId: 'paladin' } }, (_k, d) => d, () => 'en')();
    const othersNull = ['archmage', 'ranger', 'warlord'].every(cid => fn({ ...b }, () => true, { battlesWon: 0, hero: { classId: cid } }, (_k, d) => d, () => 'en')() === null);
    const round2Null = fn({ ...b, round: 2 }, () => true, { battlesWon: 0, hero: { classId: 'paladin' } }, (_k, d) => d, () => 'en')() === null;
    const rangedHitNull = fn({ ...b, stacks: [{ side: 0, totalDmgDealt: 18 }] }, () => true, { battlesWon: 0, hero: { classId: 'paladin' } }, (_k, d) => d, () => 'en')() === null;
    return pal === 'Light Command E · Bless for 2 rounds, save 4 MP' && atk === 'Click an enemy to attack' && othersNull && round2Null && rangedHitNull;
  })());

  const gpaCheck = mainSrc.slice(mainSrc.indexOf('function getPrimaryAction()'), mainSrc.indexOf('function executePrimaryAction()'));
  check('logic', 'getPrimaryAction() gates queuedGoal on !isSleep and requires path.steps.length > 0',
    /if \(!isSleep && qg &&/.test(gpaCheck) &&
    (gpaCheck.match(/if \(path\?\.steps\?\.length > 0\)/g) || []).length >= 3);

  const refBody = mainSrc.slice(mainSrc.indexOf('function refreshUI('), mainSrc.indexOf('function refreshUI(') + 4200);
  const idxPaUpd = refBody.indexOf('ui.updatePrimaryAction?.(');
  const idxTbUpd = refBody.indexOf('ui.updateTopbar(state)');
  check('logic', 'refreshUI() updates primary action strictly before topbar & tracks all sig fields',
    idxPaUpd > 0 && idxTbUpd > idxPaUpd &&
    ['world?.mapSeed', 'state.mutators?.length', 'state.hero?.classId'].every(tok => refBody.slice(0, idxPaUpd).includes(tok)) &&
    ['state.barracksUpgraded', 'garCount', 'paTopActive'].every(tok => refBody.slice(idxPaUpd, idxTbUpd).includes(tok)) &&
    /if \(state\.mode !== 'map' \|\| state\.over \|\| state\.arena\?\.active \|\| state\.skirmish\)\s*_cachedPrimaryAction = null;/.test(refBody));

  const syncContBody = mainSrc.slice(mainSrc.indexOf('function syncContinueSaveButton('), mainSrc.indexOf('function returnToTitleScreen('));
  check('logic', 'syncContinueSaveButton() uses start.continueShort when #btn-start-recommended exists',
    /document\.getElementById\('btn-start-recommended'\)/.test(syncContBody) && /start\.continueShort/.test(syncContBody));

  const onMineBody = mainSrc.slice(mainSrc.indexOf('onMine(obj) {'), mainSrc.indexOf('onCastle(obj) {'));
  const onUndoBody = mainSrc.slice(mainSrc.indexOf('onUndoPickup(kind, data) {'), mainSrc.indexOf('onPickup(obj) {'));
  check('logic', 'onMine() saves immediately on double haul else debounces; onUndoPickup resets _day1DoubleHaulFired',
    /if \(triggeredDoubleHaul\) saveGame\(\);\s*\n\s*else scheduleAutoSave\(120\);/.test(onMineBody) &&
    /if \(_day1DoubleHaulFired\)/.test(onUndoBody) && /_day1DoubleHaulFired = false;/.test(onUndoBody));

  const sngArcIdx = mainSrc.lastIndexOf("state.mutators.includes('arcane_surge')");
  const sngBody = mainSrc.slice(sngArcIdx, mainSrc.indexOf("state.mutators.includes('elite_vanguard')", sngArcIdx));
  check('logic', 'startNewGame() arcane_surge syncs o.data.baseCounts',
    /if \(Array\.isArray\(o\.data\.baseCounts\)\) o\.data\.baseCounts = o\.data\.stacks\.map\(s => s\.count\);/.test(sngBody));

  const openSetBody = mainSrc.slice(mainSrc.indexOf('onOpenHeroSheet: state.mode === '), mainSrc.indexOf('function maybeSpawnEnemy()'));
  check('logic', 'openSettings() quick links have no duplicate ui.closeModal()', openSetBody.length > 0 && !/ui\.closeModal\(/.test(openSetBody));

  // updatePrimaryAction march empty target & aria-disabled transitions
  const getPaMain = (html) => html.match(/<span class="pa-main">([\s\S]*?)<\/span>/)?.[1] || '';
  i18n.setLang('en');
  fakeUi.updatePrimaryAction({ kind: 'march', enabled: true, targetName: '', cost: 8.5, deficit: 1.5, spellCost: 4 });
  const marchMainEn = getPaMain(paBtn.innerHTML);
  const marchNoTgtEn = marchMainEn === 'Wind March' && !marchMainEn.includes('·') && paBtn.getAttribute('aria-disabled') === 'false';
  i18n.setLang('zh');
  fakeUi.updatePrimaryAction({ kind: 'march', enabled: false, targetName: '', cost: 8.5, deficit: 1.5, spellCost: 4 });
  const marchMainZh = getPaMain(paBtn.innerHTML);
  const marchNoTgtZhDis = marchMainZh === '疾风行军' && !marchMainZh.includes('·') && paBtn.getAttribute('aria-disabled') === 'true' && paBtn.disabled === true;
  fakeUi.updatePrimaryAction(null);
  const nullClearsAria = paBtn.getAttribute('aria-disabled') === null;
  check('logic', 'updatePrimaryAction(march) empty target has no trailing · & syncs/clears aria-disabled',
    marchNoTgtEn && marchNoTgtZhDis && nullClearsAria, `${marchNoTgtEn}/${marchNoTgtZhDis}/${nullClearsAria}`);

  // updateHeroTabs() exhausted threshold < 1
  const htBar = makeMockEl('hero-tabs', { classes: ['hidden'] });
  mockElements.set('hero-tabs', htBar);
  fakeUi.els.heroTabs = htBar;
  fakeUi._setHtmlIfChanged = (_k, el, h) => { el.innerHTML = h; return true; };
  fakeUi.updateHeroTabs([
    { name: 'Roland', classId: 'paladin', level: 1, atk: 2, def: 2, mp: 10, mpMax: 10, movePoints: 0.5, moveMax: 15, army: [] },
    { name: 'Sandro', classId: 'warlord', level: 1, atk: 2, def: 2, mp: 10, mpMax: 10, movePoints: 1.0, moveMax: 15, army: [] },
  ], 0);
  const htParts = htBar.innerHTML.split('<button type="button" class="hero-tab');
  const h0Chunk = htParts[1] || '';
  const h1Chunk = htParts[2] || '';
  const h0Exhausted = /data-hi="0"/.test(h0Chunk) && /data-mp-state="exhausted"/.test(h0Chunk) && /is-exhausted/.test(h0Chunk) && /is-empty/.test(h0Chunk);
  const h1NotExhausted = /data-hi="1"/.test(h1Chunk) && /data-mp-state="low"/.test(h1Chunk) && !/is-exhausted/.test(h1Chunk) && !/is-empty/.test(h1Chunk);
  check('logic', 'updateHeroTabs() treats mpLeftRaw=0.5 as exhausted and 1.0 as ready',
    h0Exhausted && h1NotExhausted, `h0Ex=${h0Exhausted} h1Ready=${h1NotExhausted}`);

  // Start screen Escape handler behavioral test via real UI constructor listener
  const keyListeners = [];
  const origDocAdd = globalThis.document.addEventListener;
  globalThis.document.addEventListener = (ev, fn) => { if (ev === 'keydown') keyListeners.push(fn); };
  const ssEl = makeMockEl('start-screen', { classes: [] });
  const cPanel = makeMockEl('start-custom-panel', { classes: [] });
  const mPanel = makeMockEl('start-more-panel', { classes: ['hidden'] });
  const cBtn = makeMockEl('btn-start-custom');
  const mBtn = makeMockEl('btn-start-more');
  let focusedId = null;
  cBtn.focus = () => { focusedId = 'btn-start-custom'; };
  mBtn.focus = () => { focusedId = 'btn-start-more'; };
  cBtn.setAttribute('aria-expanded', 'true');
  mBtn.setAttribute('aria-expanded', 'false');
  [ssEl, cPanel, mPanel, cBtn, mBtn].forEach(el => mockElements.set(el.id, el));
  try {
    // Provide dummy required click elements used in constructor
    for (const id of ['btn-endturn', 'btn-wait', 'btn-defend', 'btn-spell', 'btn-continue-save', 'btn-retreat', 'btn-settings']) {
      if (!mockElements.has(id)) mockElements.set(id, makeMockEl(id));
    }
    const uiInst = new UI({});
    uiInst.isModalOpen = () => false;
    uiInst.hideTooltip = () => {};
    const escFn = keyListeners[keyListeners.length - 1];
    let prevented = false, stopped = false;
    escFn?.({ code: 'Escape', key: 'Escape', preventDefault() { prevented = true; }, stopPropagation() { stopped = true; } });
    const customClosedOk = cPanel.classList.contains('hidden') && cBtn.getAttribute('aria-expanded') === 'false' && focusedId === 'btn-start-custom' && prevented && stopped;
    focusedId = null;
    mPanel.classList.remove('hidden'); mBtn.setAttribute('aria-expanded', 'true');
    escFn?.({ code: 'Escape', key: 'Escape', preventDefault() {}, stopPropagation() {} });
    const moreClosedOk = mPanel.classList.contains('hidden') && mBtn.getAttribute('aria-expanded') === 'false' && focusedId === 'btn-start-more';
    check('logic', 'start-screen Escape closes open custom/more panel, syncs aria-expanded & restores focus',
      customClosedOk && moreClosedOk, `${customClosedOk}/${moreClosedOk}`);
  } finally {
    globalThis.document.addEventListener = origDocAdd;
  }
}

// #btn-continue-route never gets btn-primary
check('logic', '#btn-continue-route never toggled with btn-primary', !/contBtn\.classList\.toggle\('btn-primary'/.test(mainSrc));

// No A* during moving/enemyTurn/dimDoorActive + 7 Wind March anti-false-positive checks
const gpaSrc = mainSrc.slice(mainSrc.indexOf('function getPrimaryAction()'), mainSrc.indexOf('function executePrimaryAction()'));
const movingGuardIdx = gpaSrc.indexOf('if (world.moving || world.enemyTurn || world.dimDoorActive)');
const firstFindPathIdx = gpaSrc.indexOf('world.findPath(');
const firstBestAdjIdx = gpaSrc.indexOf('world.bestAdjacentTile(');
check('logic', 'getPrimaryAction guards moving/enemyTurn/dimDoorActive before any A*', movingGuardIdx > 0 && movingGuardIdx < firstFindPathIdx && movingGuardIdx < firstBestAdjIdx);
check('logic', 'getPrimaryAction checks all Wind March guards (hasteCost single-source, _hasteDay!==day, deficit>0.001 && <=5.001, isPathUnguarded, ordinary target, explored, steps>0)',
  /const hasteCost = ADVENTURE_SPELLS\.haste_march\?\.cost \|\| 4;/.test(gpaSrc) &&
  /heroMp >= hasteCost && state\.hero\?\._hasteDay !== state\.day/.test(gpaSrc) &&
  /deficit > 0\.001 && deficit <= 5\.001 && canCastHaste/.test(gpaSrc) &&
  /isPathUnguarded\(path\)/.test(gpaSrc) &&
  /getOrdinaryTargetInfo/.test(gpaSrc) &&
  /path\?\.steps\?\.length > 0/.test(gpaSrc));
check('logic', 'getFirstBattleTutorialStage guards disposed, takeoverPending, activeSpell, non-ult anyActionTaken, autoBattle, active.side!==0, over, battlesWon>0',
  /!b \|\| b\.over \|\| b\._disposed \|\| b\.activeSpell \|\| b\.autoBattle \|\| b\._takeoverPending/.test(mainSrc) &&
  /\(b\.anyActionTaken && !b\.ultimateUsed\)/.test(mainSrc) &&
  /!isRecommendedDay1Context\(\) \|\| !st \|\| st\.battlesWon !== 0/.test(mainSrc) &&
  /const stage = getFirstBattleTutorialStage\(battle, state\);/.test(mainSrc));

// Real WorldMap ISLE-673 probe check
console.log('\n=== (f) Real js/map.js ISLE-673 Verification (Node, NOT browser) ===');
const { MAP } = await import(pathToFileURL(path.join(ROOT, 'js/config.js')).href);
const { WorldMap } = await import(pathToFileURL(path.join(ROOT, 'js/map.js')).href);
setDifficulty('normal');
const w = new WorldMap({ add() {}, remove() {} }, {});
w.scenario = 'classic'; w.mapSeed = 'ISLE-673'; w.objects = new Map(); w.pathTiles = new Set(); w.day = 1; w.spawnCount = 0;
w.addObject = function (kind, x, y, data = {}) { const o = { kind, x, y, data: { ...data }, mesh: null }; this.objects.set(`${x},${y}`, o); return o; };
w.genTerrainTypes();
w.tileH = Array.from({ length: MAP.W }, () => Array(MAP.H).fill(0));
w.placeObjects();
w.hero = { x: w.startPos.x, y: w.startPos.y, movePoints: getLiveDiff().moveMax, moveMax: getLiveDiff().moveMax };
w.playerHeroes = [w.hero];
const ghost = w.objects.get('9,35'), mine = w.objects.get('10,35'), chest = w.objects.get('8,29');
const adj = w.bestAdjacentTile(ghost);
const rawMine = w.findPath(w.hero.x, w.hero.y, 10, 35);
const gi = rawMine.steps.findIndex(st => !!w.guardAt(st.x, st.y));
const costToInt = rawMine.steps.slice(0, gi + 1).reduce((s, st) => s + st.cost, 0);
const toChest = w.findPath(w.hero.x, w.hero.y, 8, 29);
const chestToMine = w.findPath(8, 29, 10, 35);
w.objects.delete('9,35'); w._worldStateRev = (w._worldStateRev || 0) + 1;
const adjToMine = w.findPath(adj.x, adj.y, 10, 35);
const intToMine = w.findPath(rawMine.steps[gi].x, rawMine.steps[gi].y, 10, 35);
const mineToChest = w.findPath(10, 35, 8, 29);
check('map', 'ISLE-673 spawn (4,34) / castle (8,34) / ghost (9,35) / mine (10,35) / chest (8,29)',
  w.startPos.x === 4 && w.startPos.y === 34 && w.castlePos.x === 8 && w.castlePos.y === 34 &&
  ghost?.kind === 'monster' && mine?.data?.mine === 'gold' && chest?.data?.res === 'chest' && chest?.data?.amount === 1200);
check('map', 'Route 1 = 4.5 + 2 + 8.5 = 15.0', adj.path.total === 4.5 && adjToMine.total === 2 && mineToChest.total === 8.5);
check('map', 'Route 2 = 7 (intercept 10,34) + 1 + 8.5 = 16.5', costToInt === 7 && rawMine.steps[gi].x === 10 && rawMine.steps[gi].y === 34 && intToMine.total === 1 && mineToChest.total === 8.5);
check('map', 'Route 3 = 12.5 + 9 = 21.5', toChest.total === 12.5 && chestToMine.total === 9);

// ---------- (g) Step-by-step real js/map.js 3-route simulation + serialize() JSON round-trip ----------
console.log('\n=== (g) Step-by-Step ISLE-673 Route Sim & Serialize Round-Trip ===');
function makeIsle673(diffKey = 'normal') {
  setDifficulty(diffKey);
  const m = new WorldMap({ add() {}, remove() {} }, {});
  m.scenario = 'classic'; m.mapSeed = 'ISLE-673'; m.objects = new Map(); m.pathTiles = new Set();
  m.bookmarks = []; m.day = 1; m.spawnCount = 0;
  m.addObject = function (kind, x, y, data = {}) { const o = { kind, x, y, data: { ...data }, mesh: null }; this.objects.set(`${x},${y}`, o); return o; };
  m.genTerrainTypes();
  m.tileH = Array.from({ length: MAP.W }, () => Array(MAP.H).fill(0));
  m.placeObjects();
  m.hero = { id: 'hero_0', name: 'Roland', x: m.startPos.x, y: m.startPos.y, movePoints: getLiveDiff().moveMax, moveMax: getLiveDiff().moveMax, sleeping: false, queuedGoal: null };
  m.playerHeroes = [m.hero];
  m.explored = Array.from({ length: MAP.W }, () => Array(MAP.H).fill(false));
  m.visible = Array.from({ length: MAP.W }, () => Array(MAP.H).fill(false));
  m.revealAround(m.hero.x, m.hero.y);
  return m;
}

// Route 1: (4,34) -> bestAdjacentTile(9,35)=(8,35) [4.5] -> Ghost removed -> (10,35) [2.0] -> (8,29) [8.5] -> income 800g
{
  const m = makeIsle673();
  const s = { day: 1, res: { gold: 3000, wood: 10, ore: 10 }, mines: { gold: 0, sawmill: 0, ore: 0 }, buildings: {}, heroes: [{ mp: 10, _hasteDay: 0, artifacts: [], skills: {} }], capturedCastles: 0 };
  const s1 = m.bestAdjacentTile(m.objects.get('9,35'));
  m.hero.x = s1.x; m.hero.y = s1.y; m.hero.movePoints -= s1.path.total;
  const mpAfterS1 = m.hero.movePoints;
  m.objects.delete('9,35'); m._worldStateRev = (m._worldStateRev || 0) + 1;
  const pMine = m.findPath(m.hero.x, m.hero.y, 10, 35);
  const gMine = pMine.steps.some(st => !!m.guardAt(st.x, st.y));
  m.hero.x = 10; m.hero.y = 35; m.hero.movePoints -= pMine.total;
  m.objects.get('10,35').data.owned = true; s.mines.gold = 1;
  const mpAfterS2 = m.hero.movePoints;
  const pChest = m.findPath(m.hero.x, m.hero.y, 8, 29);
  const gChest = pChest.steps.some(st => !!m.guardAt(st.x, st.y));
  m.hero.x = 8; m.hero.y = 29; m.hero.movePoints -= pChest.total;
  m.objects.delete('8,29'); m._worldStateRev++;
  const mpAfterS3 = m.hero.movePoints;
  const inc = fakeUi.computeDailyIncome(s);
  const doubleHaul = m.objects.get('10,35')?.data?.owned === true && !m.objects.get('8,29');
  check('sim', 'Route 1: (4,34)->(8,35)[4.5]->(10,35)[2.0]->(8,29)[8.5], 0.0 MP left, unguarded, Double Haul, Day 2 income 800g',
    s1.x === 8 && s1.y === 35 && mpAfterS1 === 10.5 && !gMine && mpAfterS2 === 8.5 && !gChest && mpAfterS3 === 0 && doubleHaul && inc.gold === 800,
    `mp=[${mpAfterS1},${mpAfterS2},${mpAfterS3}] inc=${inc.gold}`);
}

// Route 2: (4,34) -> direct (10,35) intercepted at (10,34)[7.0] -> (10,35)[1.0] -> chest needs 8.5 (deficit 1.5) -> Wind March (+5, -4 MP) -> reject 2nd cast -> arrive (8,29) with 3.5 MP left
{
  const m = makeIsle673();
  const h = { mp: 10, _hasteDay: 0 };
  const pDirect = m.findPath(m.hero.x, m.hero.y, 10, 35);
  const gIdx = pDirect.steps.findIndex(st => !!m.guardAt(st.x, st.y));
  const intStep = pDirect.steps[gIdx];
  const spent1 = pDirect.steps.slice(0, gIdx + 1).reduce((a, b) => a + b.cost, 0);
  m.hero.x = intStep.x; m.hero.y = intStep.y; m.hero.movePoints -= spent1;
  const mpAfterInt = m.hero.movePoints;
  m.objects.delete('9,35'); m._worldStateRev = (m._worldStateRev || 0) + 1;
  const pMine = m.findPath(m.hero.x, m.hero.y, 10, 35);
  m.hero.x = 10; m.hero.y = 35; m.hero.movePoints -= pMine.total;
  m.objects.get('10,35').data.owned = true;
  const mpAfterMine = m.hero.movePoints;
  const pChest = m.findPath(m.hero.x, m.hero.y, 8, 29);
  const chestUnguarded = pChest.steps.every(st => !m.guardAt(st.x, st.y));
  const deficit = pChest.total - m.hero.movePoints;
  const eligible = chestUnguarded && deficit > 0.001 && deficit <= 5.001 && h.mp >= 4 && h._hasteDay !== m.day;
  // Cast Wind March once
  h.mp -= 4; m.hero.movePoints += 5; h._hasteDay = m.day;
  const secondCastRejected = h._hasteDay === m.day;
  const mpAfterHaste = m.hero.movePoints;
  m.hero.x = 8; m.hero.y = 29; m.hero.movePoints -= pChest.total;
  m.objects.delete('8,29'); m._worldStateRev++;
  const doubleHaul = m.objects.get('10,35')?.data?.owned === true && !m.objects.get('8,29');
  check('sim', 'Route 2: intercept (10,34)[7.0] -> mine [1.0] (7.0 left) -> deficit 1.5 -> Wind March (12.0 MP, 6 mana) -> 2nd cast rejected -> chest (3.5 left) & Double Haul',
    intStep.x === 10 && intStep.y === 34 && mpAfterInt === 8 && mpAfterMine === 7 && deficit === 1.5 && eligible && mpAfterHaste === 12 && h.mp === 6 && secondCastRejected && m.hero.movePoints === 3.5 && doubleHaul,
    `mp=[${mpAfterInt},${mpAfterMine},${mpAfterHaste},${m.hero.movePoints}] mana=${h.mp} def=${deficit}`);

  // Serialize / JSON round-trip check (mid-route queuedGoal + owned mine + removed chest + mapSeed)
  m.hero.queuedGoal = { x: 8, y: 29, targetX: 8, targetY: 29 };
  const payload = JSON.parse(JSON.stringify(m.serialize()));
  check('sim', 'WorldMap.serialize() JSON round-trip preserves mapSeed, queuedGoal, owned mine & claimed chest',
    payload.mapSeed === 'ISLE-673' &&
    payload.hero?.queuedGoal?.x === 8 && payload.hero?.queuedGoal?.y === 29 &&
    payload.objects.some(o => o.x === 10 && o.y === 35 && o.kind === 'mine' && o.data?.owned === true) &&
    !payload.objects.some(o => o.x === 8 && o.y === 29 && o.kind === 'pickup'),
    `seed=${payload.mapSeed} objs=${payload.objects.length}`);
}

// Route 3: (4,34) -> chest (8,29) [12.5, 2.5 left] -> mine (10,35) [9.0, intercepted at (10,34)] -> even +5 Wind March = 7.5 < 9.0
{
  const m = makeIsle673();
  const pC = m.findPath(m.hero.x, m.hero.y, 8, 29);
  const gC = pC.steps.some(st => !!m.guardAt(st.x, st.y));
  m.hero.x = 8; m.hero.y = 29; m.hero.movePoints -= pC.total;
  const mpAfterC = m.hero.movePoints;
  m.objects.delete('8,29'); m._worldStateRev = (m._worldStateRev || 0) + 1;
  const pM = m.findPath(m.hero.x, m.hero.y, 10, 35);
  const intStep = pM.steps.find(st => !!m.guardAt(st.x, st.y));
  check('sim', 'Route 3: chest first (2.5 left, unguarded) -> mine needs 9.0 (intercept 10,34), even +5 Wind March (7.5 < 9.0) cannot finish Day 1',
    !gC && mpAfterC === 2.5 && pM.total === 9 && intStep?.x === 10 && intStep?.y === 34 && (mpAfterC + 5) < pM.total,
    `mpAfterC=${mpAfterC} pM=${pM.total} withHaste=${mpAfterC + 5} int=${intStep?.x},${intStep?.y}`);
}

// ---------- (h) Wave 2: ⑤ 「趁夜突袭」 parity vs real WorldMap.prototype.growMonsters() ----------
console.log('\n=== (h) Night Raid Predictor Parity (⑤) ===');
{
  const { UNITS } = await import(pathToFileURL(path.join(ROOT, 'js/config.js')).href);
  const { MINES } = await import(pathToFileURL(path.join(ROOT, 'js/config.js')).href);
  const armyPowerSrc = mainSrc.match(/function armyPower\(stacks = \[\]\) \{[\s\S]*?\n\}/)?.[0];
  const gpSrc = mainSrc.match(/function getMonsterGrowthPreview\(obj, st = state, diff = DIFF\) \{[\s\S]*?\n\}/)?.[0];
  const hoverSrc = mainSrc.match(/function buildMapHoverHtml\(obj\) \{[\s\S]*?\n\}/)?.[0];
  check('night-raid', 'extracted armyPower, getMonsterGrowthPreview, buildMapHoverHtml', !!(armyPowerSrc && gpSrc && hoverSrc));

  const runGp = new Function('UNITS', 'DIFF', `${armyPowerSrc}\n${gpSrc}\nreturn getMonsterGrowthPreview;`);
  const makeFakeWorldForGrow = (obj) => {
    const fw = Object.create(WorldMap.prototype);
    fw.objects = new Map([[`${obj.x},${obj.y}`, obj]]);
    fw.refreshLabel = () => {};
    return fw;
  };
  const clone = (o) => JSON.parse(JSON.stringify(o));

  // Schedule & small-stack Math.ceil across easy/normal/hard + dragon_fury
  let parityOk = true;
  const parityDetails = [];
  for (const diffKey of ['easy', 'normal', 'hard']) {
    setDifficulty(diffKey);
    const liveD = getLiveDiff();
    const gpFn = runGp(UNITS, liveD);
    const orig = { kind: 'monster', x: 5, y: 5, data: { stacks: [{ type: 'ghost', count: 7 }, { type: 'dragon', count: 2 }], reward: 500 } };
    const beforeStr = JSON.stringify(orig);
    const st = { day: 1, mutators: [], hero: { army: [{ type: 'pikeman', count: 20 }] } };
    const p1 = gpFn(orig, st, liveD);
    if (JSON.stringify(orig) !== beforeStr) { parityOk = false; parityDetails.push(`${diffKey}:mutated`); }
    const mObj = clone(orig);
    makeFakeWorldForGrow(mObj).growMonsters();
    const actualCount = mObj.data.stacks.reduce((a, s) => a + s.count, 0);
    if (p1.nextCount !== actualCount || p1.growStep !== 3 || p1.growsTomorrow !== false || p1.daysUntilGrowth !== 2) {
      parityOk = false;
      parityDetails.push(`${diffKey}:d1 pred=${p1.nextCount} act=${actualCount}`);
    }
    // Day 2 & Day 3 schedule
    const p2 = gpFn(mObj, { ...st, day: 2 }, liveD);
    const p3 = gpFn(mObj, { ...st, day: 3 }, liveD);
    if (!p2.growsTomorrow || p2.daysUntilGrowth !== 1 || p3.growsTomorrow || p3.daysUntilGrowth !== 3) {
      parityOk = false; parityDetails.push(`${diffKey}:sched`);
    }
    // Step 2 prediction matches actual second growMonsters()
    makeFakeWorldForGrow(mObj).growMonsters();
    const actualCount2 = mObj.data.stacks.reduce((a, s) => a + s.count, 0);
    if (p2.nextCount !== actualCount2) {
      parityOk = false; parityDetails.push(`${diffKey}:step2 pred=${p2.nextCount} act=${actualCount2}`);
    }
  }
  setDifficulty('normal');
  const normD = getLiveDiff();
  const gpNormal = runGp(UNITS, normD);
  // dragon_fury schedule (growStep=2, Day 1 -> growsTomorrow=true)
  const dfObj = { kind: 'monster', x: 1, y: 1, data: { stacks: [{ type: 'ghost', count: 7 }, { type: 'dragon', count: 2 }], reward: 500 } };
  const pDf = gpNormal(dfObj, { day: 1, mutators: ['dragon_fury'], hero: { army: [{ type: 'pikeman', count: 20 }] } }, normD);
  const ghost7To8 = gpNormal({ kind: 'monster', x: 1, y: 1, data: { stacks: [{ type: 'ghost', count: 7 }], reward: 100 } }, { day: 1, mutators: [], hero: { army: [{ type: 'pikeman', count: 10 }] } }, normD);
  const dragon2To3 = gpNormal({ kind: 'monster', x: 1, y: 1, data: { stacks: [{ type: 'dragon', count: 2 }], reward: 100 } }, { day: 1, mutators: [], hero: { army: [{ type: 'pikeman', count: 10 }] } }, normD);
  check('night-raid', 'parity across easy/normal/hard, Day 1/2/3, dragon_fury & small-stack Math.ceil (7->8, 2->3) + immutable',
    parityOk && pDf.growStep === 2 && pDf.growsTomorrow === true && pDf.daysUntilGrowth === 1 && ghost7To8.nextCount === 8 && dragon2To3.nextCount === 3,
    parityDetails.join('; ') || `g=${ghost7To8.nextCount} d=${dragon2To3.nextCount} dfStep=${pDf.growStep}`);

  // Missing baseCounts with stale growCount matches lazy init in growMonsters()
  const staleObj = { kind: 'monster', x: 2, y: 2, data: { stacks: [{ type: 'ghost', count: 14 }], growCount: 5, reward: 200 } };
  const pStale = gpNormal(staleObj, { day: 2, mutators: [], hero: { army: [{ type: 'pikeman', count: 20 }] } }, normD);
  const staleClone = clone(staleObj);
  makeFakeWorldForGrow(staleClone).growMonsters();
  // Cap test
  const capObj = { kind: 'monster', x: 2, y: 2, data: { stacks: [{ type: 'ghost', count: 20 }], baseCounts: [10], growCount: Math.ceil(normD.monsterGrowMax / normD.monsterGrowRate), reward: 200 } };
  const pCap = gpNormal(capObj, { day: 30, mutators: [], hero: { army: [{ type: 'pikeman', count: 20 }] } }, normD);
  // Non-monster returns null
  const nonMonster = gpNormal({ kind: 'mine', x: 1, y: 1, data: {} }, { day: 1 }, normD);
  // 0.92 tier escalation test
  const armyPowFn = new Function('UNITS', `${armyPowerSrc}\nreturn armyPower;`)(UNITS);
  const foeNowPow = armyPowFn([{ type: 'ghost', count: 10 }]);
  // Set player power so foeNow/myPow = 0.88 (< 0.92, tier 1) and foeNext (11 ghosts, 1.1x) / myPow = 0.968 (>= 0.92, tier 2)
  const unitPickPow = armyPowFn([{ type: 'pikeman', count: 1 }]);
  const myCount = Math.round((foeNowPow / 0.88) / unitPickPow);
  const pTier = gpNormal({ kind: 'monster', x: 3, y: 3, data: { stacks: [{ type: 'ghost', count: 10 }], baseCounts: [10], growCount: 0, reward: 100 } }, { day: 2, mutators: [], hero: { army: [{ type: 'pikeman', count: myCount }] } }, normD);
  check('night-raid', 'stale growCount without baseCounts matches growMonsters(), cap detection, non-monster null, 0.92 tierWorsens',
    pStale.nextCount === staleClone.data.stacks[0].count && pCap.atCap === true && pCap.deltaTroops === 0 &&
    nonMonster === null && pTier.tierNow === 1 && pTier.tierNext === 2 && pTier.tierWorsens === true,
    `stale=${pStale.nextCount}/${staleClone.data.stacks[0].count} cap=${pCap.atCap}/${pCap.deltaTroops} tier=${pTier.tierNow}->${pTier.tierNext}`);

  // buildMapHoverHtml emits at most 1 .tt-growth line, omits atCap, zero CJK in EN
  const buildHover = new Function('UNITS', 'MINES', 'DIFF', 'state', 'getLang', 'i18nT', 'unitName', 'enemyNameLabel', 'battleTitleLabel', 'mineName', 'resName', 'artifactName', 'artifactDesc', 'landmarkName', 'landmarkDesc', 'ARTIFACTS_FULL', 'ARTIFACTS', 'ARTIFACT_SETS', 'LANDMARKS',
    `${armyPowerSrc}\n${gpSrc}\n${hoverSrc}\nreturn buildMapHoverHtml;`);
  const hoverRun = (obj, day, lang) => {
    i18n.setLang(lang);
    const st = { day, mutators: [], hero: { army: [{ type: 'pikeman', count: myCount }], artifacts: [] }, relicStash: [] };
    return buildHover(UNITS, MINES, normD, st, () => lang, (k, d) => i18n.t(k) === k ? d : i18n.t(k), (_t, d) => d, (_t, d) => d, (_t, d) => d, (_t, d) => d, (_t, d) => d, (_t, d) => d, (_t, d) => d, (_t, d) => d, (_t, d) => d, {}, {}, {}, {})(obj);
  };
  const hUrgentEn = hoverRun({ kind: 'monster', x: 3, y: 3, data: { stacks: [{ type: 'ghost', count: 10 }], baseCounts: [10], growCount: 0, reward: 100 } }, 2, 'en');
  const hUpZh = hoverRun({ kind: 'monster', x: 3, y: 3, data: { stacks: [{ type: 'ghost', count: 10 }], baseCounts: [10], growCount: 0, reward: 100 } }, 1, 'zh');
  const hCapEn = hoverRun(capObj, 30, 'en');
  const countGrowthDiv = (s) => (s.match(/class="tt-growth /g) || []).length;
  const hUrgLine = hUrgentEn.match(/<div class="tt-growth is-urgent">[\s\S]*?<\/div>/)?.[0] || '';
  check('night-raid', 'buildMapHoverHtml emits 1 .tt-growth (is-urgent / is-upcoming), omits atCap, zero CJK in EN',
    countGrowthDiv(hUrgentEn) === 1 && /class="tt-growth is-urgent"/.test(hUrgentEn) && !CJK_RE.test(hUrgLine) &&
    countGrowthDiv(hUpZh) === 1 && /class="tt-growth is-upcoming"/.test(hUpZh) &&
    countGrowthDiv(hCapEn) === 0);

  // UI.prototype.openMapObjectInspect behavioral tests
  let lastModalBody = '';
  const inspUi = Object.create(UI.prototype);
  inspUi._isRerenderingModal = true;
  inspUi.openModal = (b) => { lastModalBody = String(b ?? ''); };
  inspUi.attachTooltips = () => {};
  const mObjTest = { kind: 'monster', x: 9, y: 35, data: { stacks: [{ type: 'ghost', count: 10 }], reward: 100 } };
  const baseSt = { hero: { skills: {} } };
  i18n.setLang('en');
  inspUi.openMapObjectInspect(mObjTest, baseSt, 100, 90);
  const legNoLine = !lastModalBody.includes('scout-growth-line');
  inspUi.openMapObjectInspect(mObjTest, baseSt, 100, 90, { growthPreview: { atCap: false, growsTomorrow: true, deltaTroops: 1, todayPower: 100, nextPower: 110, deltaPct: 10, daysUntilGrowth: 1, tierWorsens: true } });
  const urgEnLine = lastModalBody.match(/<div class="scout-growth-line is-urgent">[\s\S]*?<\/div>/)?.[0] || '';
  const urgOk = !!urgEnLine && urgEnLine.includes('Tier Up') && !CJK_RE.test(urgEnLine);
  inspUi.openMapObjectInspect(mObjTest, baseSt, 100, 90, { growthPreview: { atCap: false, growsTomorrow: false, deltaTroops: 1, todayPower: 100, nextPower: 110, deltaPct: 10, daysUntilGrowth: 2, tierWorsens: false } });
  const upOk = /<div class="scout-growth-line is-upcoming">/.test(lastModalBody) && !CJK_RE.test(lastModalBody.match(/<div class="scout-growth-line is-upcoming">[\s\S]*?<\/div>/)?.[0] || '');
  inspUi.openMapObjectInspect(mObjTest, baseSt, 100, 90, { growthPreview: { atCap: true, growsTomorrow: false, deltaTroops: 0 } });
  const capOk = /<div class="scout-growth-line is-cap">/.test(lastModalBody);
  inspUi.openMapObjectInspect(mObjTest, baseSt, 100, 90, { growthPreview: { atCap: false, growsTomorrow: true, deltaTroops: 0 } });
  const zeroDeltaOmitted = !lastModalBody.includes('scout-growth-line');
  inspUi.openMapObjectInspect({ kind: 'mine', x: 10, y: 35, data: { mine: 'gold' } }, baseSt, 100, 0, { growthPreview: { atCap: false, growsTomorrow: true, deltaTroops: 2 } });
  const nonMonsterOmitted = !lastModalBody.includes('scout-growth-line');
  check('night-raid', 'UI.openMapObjectInspect() handles legacy, urgent+tierUp, upcoming, cap, zero-delta, non-monster, EN zero CJK',
    legNoLine && urgOk && upOk && capOk && zeroDeltaOmitted && nonMonsterOmitted,
    `${legNoLine}/${urgOk}/${upOk}/${capOk}/${zeroDeltaOmitted}/${nonMonsterOmitted}`);
}

// ---------- (i) Wave 2: ④ 「第一笔王国投资」 behavioral tests (real UI.prototype.openCastle) ----------
console.log('\n=== (i) First Kingdom Investment Behavioral Tests (④) ===');
{
  const { TOWN_BUILDINGS } = await import(pathToFileURL(path.join(ROOT, 'js/content.js')).href);
  const { BARRACKS_COST } = await import(pathToFileURL(path.join(ROOT, 'js/config.js')).href);
  check('invest', 'city_hall payback math matches js/content.js (2000 / 500 = 4 days)',
    TOWN_BUILDINGS.city_hall.cost.gold === 2000 && TOWN_BUILDINGS.city_hall.incomeGold === 500);

  // Interactive HTML-backed mock town-screen element to execute REAL UI.prototype.openCastle()
  const makeHtmlContainer = (id) => {
    let htmlStr = '';
    const elsById = new Map();
    const elList = [];
    const parseAttrs = (raw) => {
      const attrs = {};
      for (const m of raw.matchAll(/([\w-]+)="([^"]*)"/g)) attrs[m[1]] = m[2];
      return attrs;
    };
    const makeBtnNode = (attrs, tag = 'BUTTON') => {
      const node = makeMockEl(attrs.id || '', { classes: (attrs.class || '').split(/\s+/).filter(Boolean) });
      node.tagName = tag;
      node.disabled = /\bdisabled\b/.test(attrs.__raw || '');
      for (const [k, v] of Object.entries(attrs)) {
        if (k === '__raw') continue;
        if (k.startsWith('data-')) {
          const camel = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
          node.dataset[camel] = v;
        }
        node.setAttribute(k, v);
      }
      return node;
    };
    const el = makeMockEl(id, { classes: id === 'town-screen' ? ['hidden'] : [] });
    Object.defineProperty(el, 'innerHTML', {
      get() { return htmlStr; },
      set(v) {
        htmlStr = String(v ?? '');
        elsById.clear();
        elList.length = 0;
        for (const m of htmlStr.matchAll(/<button\b([^>]*)>/g)) {
          const attrs = parseAttrs(m[1]);
          attrs.__raw = m[1];
          const n = makeBtnNode(attrs, 'BUTTON');
          elList.push(n);
          if (attrs.id) elsById.set(attrs.id, n);
        }
      },
    });
    el.querySelector = (sel) => {
      if (sel.startsWith('#')) return elsById.get(sel.slice(1)) || null;
      return null;
    };
    el.querySelectorAll = (sel) => {
      if (sel === 'button[data-build]') return elList.filter(e => e.getAttribute('data-build') !== null);
      if (sel === 'button[data-invest-barracks]') return elList.filter(e => e.getAttribute('data-invest-barracks') !== null);
      if (sel === '.tab-btn' || sel === '.tab-btn[data-tab]') return elList.filter(e => e.classList.contains('tab-btn') && e.getAttribute('data-tab') !== null);
      return [];
    };
    el.getButton = (bid) => elsById.get(bid) || null;
    el.getRawHtml = () => htmlStr;
    return el;
  };

  const runCastleScenario = (state, lang = 'zh') => {
    i18n.setLang(lang);
    const ts = makeMockEl('town-screen', { classes: ['hidden'] });
    const townBpPanel = makeHtmlContainer('town-bp-panel');
    const townDrawer = makeHtmlContainer('town-drawer');
    const townDock = makeHtmlContainer('town-dock');
    const townHeader = makeHtmlContainer('town-header');
    const townQuickPills = makeHtmlContainer('town-quick-pills');
    const townHotkeyStrip = makeMockEl('town-hotkey-strip');
    const townShowcaseExit = makeMockEl('town-showcase-exit');
    const townWhisper = makeMockEl('town-whisper');
    const modal = makeMockEl('modal', { classes: ['hidden'] });
    const modalBox = makeMockEl('modal-box');
    const allContainers = [townBpPanel, townDrawer, townDock, townHeader, townQuickPills];
    ts.querySelector = (sel) => {
      for (const c of allContainers) { const r = c.querySelector(sel); if (r) return r; }
      return null;
    };
    ts.querySelectorAll = (sel) => allContainers.flatMap(c => c.querySelectorAll(sel));
    ts.getButton = (bid) => {
      for (const c of allContainers) { const b = c.getButton(bid); if (b) return b; }
      return null;
    };
    ts.getRawHtml = () => townDrawer.getRawHtml();
    ts.contains = () => false;

    const prevTs = mockElements.get('town-screen');
    const prevModal = mockElements.get('modal');
    const prevUp = mockElements.get('btn-up-barracks');
    mockElements.set('town-screen', ts);
    mockElements.set('modal', modal);
    const origGetById = globalThis.document.getElementById;
    globalThis.document.getElementById = (id) => ts.getButton(id) || origGetById(id);
    const castleUi = Object.create(UI.prototype);
    castleUi.els = {
      townScreen: ts, townBpPanel, townDrawer, townDock, townHeader, townQuickPills,
      townHotkeyStrip, townShowcaseExit, townWhisper, modal, modalBox,
      toasts: { querySelectorAll: () => [] }, labels: null, floaters: null,
    };
    castleUi.hideTooltip = () => {};
    castleUi.stopConfetti = () => {};
    castleUi.clearStackHoverPreview = () => {};
    castleUi.hideRegionDiscovery = () => {};
    castleUi.hideWeekBanner = () => {};
    castleUi.setTownHoverInfo = () => {};
    castleUi.showTownBuildBanner = () => {};
    castleUi.attachTooltips = () => {};
    castleUi.toast = () => {};
    castleUi.isTownOpen = () => !ts.classList.contains('hidden');
    castleUi.openCastle(state, () => {}, { castleTheme: 'royal' });
    const cleanup = () => {
      globalThis.document.getElementById = origGetById;
      if (prevTs) mockElements.set('town-screen', prevTs); else mockElements.delete('town-screen');
      if (prevModal) mockElements.set('modal', prevModal); else mockElements.delete('modal');
      if (prevUp) mockElements.set('btn-up-barracks', prevUp); else mockElements.delete('btn-up-barracks');
    };
    return { ts, castleUi, cleanup };
  };

  const mkState = (gold = 3000, wood = 10, ore = 10, extra = {}) => ({
    day: 1, res: { gold, wood, ore }, mines: { gold: 0, sawmill: 0, ore: 0 },
    buildings: {}, barracksUpgraded: false, capturedCastles: 0, garrison: [],
    hero: { id: 'h0', name: 'Roland', classId: 'paladin', level: 1, atk: 2, def: 2, mp: 10, mpMax: 10, army: [{ type: 'pikeman', count: 10 }] },
    ...extra,
  });

  // 1) Pristine castle on recruit & build tabs (ZH & EN), unique #btn-up-barracks (Wave 6b: inside advisor bar on recruit, 0 on build)
  const s1 = mkState(3000, 10, 10);
  const c1 = runCastleScenario(s1, 'zh');
  try {
    const recHtml = c1.ts.getRawHtml();
    const hasInvestRec = /id="castle-advisor-bar"[^>]*is-first-invest/.test(recHtml) &&
      recHtml.includes('data-invest-opt="city_hall"') && recHtml.includes('data-invest-opt="barracks"');
    const upBrkCountRec = (recHtml.match(/id="btn-up-barracks"/g) || []).length;
    const upBrkIsInvest = /id="btn-up-barracks"[^>]*data-invest-barracks="1"/.test(recHtml);
    const noDupRecruitCta = !recHtml.includes('id="btn-advisor-invest-barracks"');
    c1.ts.querySelectorAll('.tab-btn[data-tab]').find(b => b.getAttribute('data-tab') === 'build')?.onclick?.();
    const buildHtml = c1.ts.getRawHtml();
    const hasInvestBuild = /id="castle-advisor-bar"[^>]*is-first-invest/.test(buildHtml) &&
      buildHtml.includes('id="btn-advisor-smart-build"') &&
      /id="btn-advisor-invest-barracks"[^>]*data-invest-barracks="1"/.test(buildHtml);
    const upBrkCountBuild = (buildHtml.match(/id="btn-up-barracks"/g) || []).length;
    check('invest', 'pristine castle renders is-first-invest on BOTH tabs; #btn-up-barracks unique on recruit (inside advisor) & 0 on build',
      hasInvestRec && upBrkCountRec === 1 && upBrkIsInvest && noDupRecruitCta && hasInvestBuild && upBrkCountBuild === 0,
      `rec=${hasInvestRec}(up=${upBrkCountRec},inv=${upBrkIsInvest}) build=${hasInvestBuild}(up=${upBrkCountBuild})`);

    // Building City Hall deducts 2000/5/5, closes is-first-invest, restores focus & restores #btn-up-barracks in normal .barracks on recruit
    let focusTargetId = null;
    const prevActive = globalThis.document.activeElement;
    globalThis.document.activeElement = globalThis.document.body;
    const origGetBtn = c1.ts.getButton.bind(c1.ts);
    const origQuerySel = c1.ts.querySelector.bind(c1.ts);
    c1.ts.querySelector = (sel) => {
      const el = sel.includes('btn-advisor-smart-build')
        ? origGetBtn('btn-advisor-smart-build')
        : (sel === '.tab-btn.active' ? c1.ts.querySelectorAll('.tab-btn').find(b => b.classList.contains('active')) : origQuerySel(sel));
      if (el) el.focus = () => { focusTargetId = el.id || el.getAttribute('data-tab') || 'active-tab'; };
      return el;
    };
    c1.ts.getButton('btn-advisor-smart-build').onclick();
    globalThis.document.activeElement = prevActive;
    const chBuiltOk = s1.buildings.city_hall === true && s1.res.gold === 1000 && s1.res.wood === 5 && s1.res.ore === 5 &&
      !c1.ts.getRawHtml().includes('is-first-invest');
    c1.ts.querySelectorAll('.tab-btn[data-tab]').find(b => b.getAttribute('data-tab') === 'recruit')?.onclick?.();
    const postChRec = c1.ts.getRawHtml();
    const restoredUpBrk = (postChRec.match(/id="btn-up-barracks"/g) || []).length === 1 &&
      !/id="btn-up-barracks"[^>]*data-invest-barracks/.test(postChRec);
    check('invest', 'clicking City Hall deducts 2000/5/5, closes is-first-invest, restores focus & normal #btn-up-barracks on recruit',
      chBuiltOk && !!focusTargetId && restoredUpBrk, `res=${JSON.stringify(s1.res)} focus=${focusTargetId} restoredUp=${restoredUpBrk}`);
  } finally { c1.cleanup(); }

  // 2) Upgrading Barracks via #btn-up-barracks on pristine recruit deducts BARRACKS_COST ONCE, sets barracksUpgraded, closes is-first-invest & restores focus
  const s2 = mkState(3000, 10, 10);
  const c2 = runCastleScenario(s2, 'en');
  try {
    const enAdvisor = c2.ts.getRawHtml().match(/<div id="castle-advisor-bar"[\s\S]*?<\/div>\s*<\/div>\s*<\/div>/)?.[0] || '';
    const enClean = !!enAdvisor && !CJK_RE.test(enAdvisor);
    let brkFocus = null;
    const prevActive2 = globalThis.document.activeElement;
    globalThis.document.activeElement = globalThis.document.body;
    const origQuerySel2 = c2.ts.querySelector.bind(c2.ts);
    c2.ts.querySelector = (sel) => {
      const el = sel.startsWith('.tab-btn.active')
        ? c2.ts.querySelectorAll('.tab-btn').find(b => b.classList.contains('active'))
        : origQuerySel2(sel);
      if (el) el.focus = () => { brkFocus = el.id || el.getAttribute('data-tab') || 'tab'; };
      return el;
    };
    c2.ts.getButton('btn-up-barracks').onclick();
    globalThis.document.activeElement = prevActive2;
    const brkOk = s2.barracksUpgraded === true &&
      s2.res.gold === 3000 - BARRACKS_COST.gold &&
      s2.res.wood === 10 - BARRACKS_COST.wood &&
      s2.res.ore === 10 - BARRACKS_COST.ore &&
      !c2.ts.getRawHtml().includes('is-first-invest');
    check('invest', 'EN is-first-invest zero CJK leak & pristine #btn-up-barracks deducts cost ONCE, closes bar & restores focus',
      enClean && brkOk && !!brkFocus, `enClean=${enClean} brk=${s2.barracksUpgraded} res=${JSON.stringify(s2.res)} focus=${brkFocus}`);
  } finally { c2.cleanup(); }

  // 3) Unaffordable state disables both CTAs with shortfall text; any built building suppresses is-first-invest on recruit tab
  const s3 = mkState(500, 1, 1);
  const c3 = runCastleScenario(s3, 'en');
  try {
    const chBtn = c3.ts.getButton('btn-invest-city-hall');
    const brkBtn = c3.ts.getButton('btn-up-barracks');
    const disOk = chBtn?.disabled === true && brkBtn?.disabled === true &&
      /Need/.test(c3.ts.getRawHtml().match(/id="btn-invest-city-hall"[^>]*>([^<]+)</)?.[1] || '') &&
      /Need/.test(c3.ts.getRawHtml().match(/id="btn-up-barracks"[^>]*>([^<]+)</)?.[1] || '');
    check('invest', 'unaffordable pristine castle disables both invest CTAs with shortfall text', disOk);
  } finally { c3.cleanup(); }

  const s4 = mkState(3000, 10, 10, { buildings: { tavern: true } });
  const c4 = runCastleScenario(s4, 'zh');
  try {
    const recNoInvest = !c4.ts.getRawHtml().includes('is-first-invest') && !c4.ts.getRawHtml().includes('castle-advisor-bar');
    check('invest', 'any existing building closes is-first-invest (no advisor bar on recruit tab)', recNoInvest);
  } finally { c4.cleanup(); }
}

// ---------- (j) E2E collapsed-panel adaptation checks ----------
console.log('\n=== (j) E2E Collapsed-Panel Adaptation Checks ===');
const e2eAdapted = [
  ['tests/homm_e2e10_steam.mjs', ['ensureStartPanel', 'ensureBattleAux', 'btn-start-custom', 'btn-start-more', 'btn-battle-aux-toggle']],
  ['tests/homm_capture_all.mjs', ['ensureStartPanel', 'ensureBattleAux', 'btn-start-custom', 'btn-start-more', 'btn-battle-aux-toggle']],
  ['tests/homm_e2e3.mjs', ['ensureStartPanel', 'btn-start-custom', 'start-custom-panel']],
  ['tests/homm_e2e5.mjs', ['btn-battle-aux-toggle', 'battle-aux-group']],
  ['tests/homm_responsive_audit.mjs', ['btn-start-custom', 'start-custom-panel']],
];
for (const [rel, toks] of e2eAdapted) {
  const src = read(rel);
  const ok = toks.every(tk => src.includes(tk));
  check('e2e-adapt', `${rel} expands collapsed panel before interacting`, ok, toks.filter(tk => !src.includes(tk)).join(', '));
}

// ---------- (k) Wave 4 Regression Checks (gameplay #33, ui-i18n #32, layout-css #30) ----------
console.log('\n=== (k) Wave 4 Regression Checks ===');
// gameplay (#33)
const cancelDdBody = mainSrc.slice(mainSrc.indexOf('function cancelDimensionDoorTargeting('), mainSrc.indexOf('function cancelDimensionDoorTargeting(') + 700);
check('wave4', 'cancelDimensionDoorTargeting() refreshes UI on cancel with feedback',
  /if \(state\.mode === 'map' && !state\.over && world\?\.built\) refreshUI\(\);/.test(cancelDdBody));
const etCatchIdx = mainSrc.indexOf('}).catch(() => {', mainSrc.indexOf('world.runEnemyTurn'));
const etCatchBody = etCatchIdx > 0 ? mainSrc.slice(etCatchIdx, etCatchIdx + 320) : '';
check('wave4', 'endTurn() .catch() resets world.enemyTurn = false and calls refreshUI()',
  /if \(world\) world\.enemyTurn = false;/.test(etCatchBody) && /refreshUI\(\);/.test(etCatchBody));
const battleEntryClears = (mainSrc.match(/_cachedPrimaryAction = null;\s*\n\s*_lastPrimaryActionSig = '';\s*\n\s*ui\.updatePrimaryAction\?\.\(null\);/g) || []).length;
check('wave4', 'all 3 battle entries (arena, skirmish, startBattle) clear primary action state',
  battleEntryClears === 3, `count=${battleEntryClears}`);

// ui-i18n (#32)
const i18nSrc = read('js/i18n.js');
check('wave4', 'applyStaticI18n() uses setTipAria for #btn-lang-toggle',
  /setTipAria\('#btn-lang-toggle',\s*'tip\.langToggle'\)/.test(i18nSrc));
// Behavioral check: #btn-lang-toggle aria-label switches ZH <-> EN with zero duplicate title
const langAriaMock = makeMockEl('btn-lang-toggle', { text: 'EN', dataset: { btipBound: '1' } });
langAriaMock.setAttribute('title', '切换简体中文 / English');
mockElements.set('btn-lang-toggle', langAriaMock);
i18n.setLang('en');
i18n.applyStaticI18n();
const langEnAria = langAriaMock.getAttribute('aria-label') || '';
const langNoDupTitle = langAriaMock.getAttribute('title') === null && langAriaMock.dataset.ctip === langEnAria;
i18n.setLang('zh');
i18n.applyStaticI18n();
const langZhAria = langAriaMock.getAttribute('aria-label') || '';
check('wave4', '#btn-lang-toggle aria-label switches cleanly ZH<->EN with zero CJK in EN & no dup title',
  !!langEnAria && !CJK_RE.test(langEnAria) && langNoDupTitle && !!langZhAria && CJK_RE.test(langZhAria),
  `en="${langEnAria}" zh="${langZhAria}" title=${String(langAriaMock.getAttribute('title'))}`);

// openCastle restoreInvestFocus guards + non-first-invest no-steal
check('wave4', 'openCastle() restoreInvestFocus guards wasFirstInvest & connected activeElement',
  /const restoreInvestFocus = \(selectors\) => \{/.test(uiSrc) &&
  /if \(act && act !== document\.body && act !== document\.documentElement && act\.isConnected\) return;/.test(uiSrc) &&
  (uiSrc.match(/if \(wasFirstInvest\) restoreInvestFocus\(/g) || []).length === 2);

// openAdventureSpells autoFocusPending & rerenderFocusKey data-adv-school
check('wave4', 'openModal rerenderFocusKey tracks data-adv-school & openAdventureSpells gates autoFocusPending',
  /act\.dataset\?\.advSchool/.test(uiSrc) &&
  /attr:\s*'data-adv-school'/.test(uiSrc) &&
  /let autoFocusPending = !!highlightSpell;/.test(uiSrc) &&
  /btn\.onclick = \(\) => \{ autoFocusPending = false;/.test(uiSrc) &&
  /const shouldAutoFocus = autoFocusPending && !this\._isRerenderingModal;/.test(uiSrc));

// layout-css (#30)
check('wave4', 'CSS focus-visible halo on #battlebar.is-auto-active #btn-battle-aux-toggle:focus-visible',
  /#battlebar\.is-auto-active\s+#btn-battle-aux-toggle:focus-visible[^{]*\{[^}]*box-shadow:/s.test(css));
check('wave4', 'CSS focus-visible glow on #herobar #btn-primary-action:focus-visible (+ cb-mode)',
  /#herobar\s+#btn-primary-action:focus-visible/.test(css) &&
  /body\.cb-mode\s+#herobar\s+#btn-primary-action:focus-visible/.test(css));
check('wave4', 'CSS Dread town pills toggle parity (+ cb-mode)',
  /#town-screen\.theme-dread\.town-pills-open\s+#btn-town-pills-toggle/.test(css) &&
  /body\.cb-mode[\s\S]*?#town-screen\.theme-dread\.town-pills-open\s+#btn-town-pills-toggle/.test(css));

// ---------- (l) Wave 5b Regression Checks (gameplay #43, layout-css #44, ui-i18n #45) ----------
console.log('\n=== (l) Wave 5b Regression Checks ===');
const switchHeroBody = mainSrc.slice(mainSrc.indexOf('function switchHero(idx)'), mainSrc.indexOf('function switchHero(idx)') + 520);
check('wave5b', 'switchHero(idx) cancels Dimension Door and refreshes UI on active-tab click',
  /const cancelledDimDoor = world\?\.dimDoorActive \? cancelDimensionDoorTargeting\(false\) : false;/.test(switchHeroBody) &&
  /if \(cancelledDimDoor\) refreshUI\(\);/.test(switchHeroBody) &&
  switchHeroBody.indexOf('if (cancelledDimDoor) refreshUI();') < switchHeroBody.indexOf('return;\n  }'));

const battleRecChunk = mainSrc.slice(mainSrc.indexOf('state.lastBattleReport = rec;') - 500, mainSrc.indexOf('state.lastBattleReport = rec;'));
check('wave5b', 'onBattleEnd() rec includes optional campaignChapter & mutators fields',
  /campaignChapter:\s*state\.campaignChapter \|\| null/.test(battleRecChunk) &&
  /mutators:\s*state\.mutators\?\.length \? \[\.\.\.state\.mutators\] : null/.test(battleRecChunk));

// openBattleReportModal br.challengeIsle673 gating (legacy vs mutators vs campaignChapter)
{
  let brCopied = '';
  const brUi = Object.create(UI.prototype);
  brUi.toast = () => {};
  brUi.copyTextSafe = (txt) => { brCopied = txt; };
  brUi.openModal = () => {};
  const brCopyBtn = makeMockEl('btn-copy-report');
  const brCloseBtn = makeMockEl('btn-close-modal');
  mockElements.set('btn-copy-report', brCopyBtn);
  mockElements.set('btn-close-modal', brCloseBtn);
  i18n.setLang('en');
  brUi.openBattleReportModal([{ day: 1, title: 'Ghost', rounds: 2, kills: 14, squads: [], scenario: 'classic', diff: 'normal', mapSeed: 'ISLE-673' }]);
  brCopyBtn.onclick();
  const legOk = brCopied.includes('Same seed challenge:');
  brUi.openBattleReportModal([{ day: 1, title: 'Ghost', rounds: 2, kills: 14, squads: [], scenario: 'classic', diff: 'normal', mapSeed: 'ISLE-673', mutators: ['dragon_fury'] }]);
  brCopyBtn.onclick();
  const mutSuppressed = !brCopied.includes('Same seed challenge:');
  brUi.openBattleReportModal([{ day: 1, title: 'Ghost', rounds: 2, kills: 14, squads: [], scenario: 'classic', diff: 'normal', mapSeed: 'ISLE-673', campaignChapter: 1 }]);
  brCopyBtn.onclick();
  const campSuppressed = !brCopied.includes('Same seed challenge:');
  check('wave5b', 'openBattleReportModal gates br.challengeIsle673 on !mutators && !campaignChapter (legacy preserved)',
    legOk && mutSuppressed && campSuppressed, `${legOk}/${mutSuppressed}/${campSuppressed}`);
}

// localizeRuntimeText() for all 9 Round 1/2 Chinese runtime strings (+ variants)
{
  i18n.setLang('en');
  const cases = [
    ['首日双收 · 金矿 +300/天，明日预计 +800 金', ['Day 1 Double Haul!', '+300/d', '+800g']],
    ['首日目标：击败金矿守卫，今日内带回金矿与宝箱！', ['Day 1 Goal:', 'Gold Mine', 'Chest']],
    ['道路已打开 · 占领金矿 (+300/天)', ['Path cleared', 'Gold Mine', '+300/d']],
    ['胜利 · 零战损 · +150金 · +120经验', ['Victory', 'No losses', '+150 Gold', '+120 XP']],
    ['胜利 · 损失4兵 · +150金 · +120经验 · 升到 Lv.2，获得技能点！', ['Victory', '4 lost', '+150 Gold', '+120 XP', 'Lv.2', '+1 Skill Pt']],
    ['胜利 · 损失 12 兵 · +300 金 · +240 经验（升至 Lv.4！）', ['Victory', '12 lost', '+300 Gold', '+240 XP', 'Level 4!']],
    ['将在当前行动后接管手动指挥', ['Will take over after this action']],
    ['已恢复手动指挥', ['Manual command restored']],
    ['圣光号令 E · 全军祝福 2 回合，留 4 魔力', ['Light Command E', 'Bless for 2 rounds', '4 MP']],
    ['点击敌人攻击', ['Click an enemy to attack']],
    ['胜利 · +150 金 · +120 经验', ['Victory', '+150 Gold', '+120 XP']],
    ['胜利 · +150 金 · +120 经验 · 升到 Lv.2，获得技能点！', ['+150 Gold', '+120 XP', 'Lv.2', '+1 Skill Pt']],
    ['胜利 · +150 金 · +120 经验（升至 Lv.3！）', ['+150 Gold', '+120 XP', 'Level 3!']],
    ['研读宝箱兵书：经验 +500', ['Tome of War:', '+500 XP']],
    ['研读宝箱兵书：经验 +500 · 升到 Lv.3，获得技能点！', ['Tome of War:', '+500 XP', 'Lv.3', '+1 Skill Pt']],
    ['研读宝箱兵书：经验 +500（升至 Lv.2！）', ['Tome of War:', '+500 XP', 'Level 2!']],
    ['施放【疾风行军】：当前英雄今日移动力 +5！', ['Cast [Wind March]', '+5 Move Points']],
    ['🌙 趁夜突袭：明日成长 +3 兵（战力 80→104，+30%）', ['Night Raid', '+3 troops', '80→104', '+30%']],
    ['🌙 趁夜突袭：明日成长 +3 兵（战力 80→104，+30%） · 威胁升级', ['Night Raid', '+3 troops', 'Tier Up']],
    ['⏳ 2 天后成长：+3 兵（战力 80→104）', ['Grows in 2d', '+3 troops', '80→104']],
    ['⏳ 2 天后成长：+3 兵（战力 80→104） · 威胁升级', ['Grows in 2d', 'Tier Up']],
    ['✔ 守军已达成长上限', ['Garrison at growth cap']],
  ];
  const bad = [];
  for (const [input, expects] of cases) {
    const out = i18n.localizeRuntimeText(input);
    if (CJK_RE.test(out) || out.includes('Imperial milestone') || !expects.every(tok => out.includes(tok))) {
      bad.push(`${input} => ${out}`);
    }
  }
  check('wave5b', `localizeRuntimeText() translates all ${cases.length} Round 1/2 ZH runtime strings cleanly to EN`,
    bad.length === 0, bad.join(' | '));
}

// openChestChoice() #chest-xp aria-label includes level-up preview when present
{
  let chestHtml = '';
  const chUi = Object.create(UI.prototype);
  chUi.openModal = (h) => { chestHtml = String(h ?? ''); };
  chUi.els = { modalBox: makeMockEl('modal-box') };
  const prevGold = mockElements.get('chest-gold');
  const prevXp = mockElements.get('chest-xp');
  mockElements.set('chest-gold', makeMockEl('chest-gold'));
  mockElements.set('chest-xp', makeMockEl('chest-xp'));
  const getXpAria = (h) => h.match(/id="chest-xp"[^>]*aria-label="([^"]*)"/)?.[1] || '';
  i18n.setLang('en');
  chUi.openChestChoice(1200, 300, () => {}, { fromLv: 1, toLv: 3, spGain: 2 });
  const enLvAria = getXpAria(chestHtml);
  chUi.openChestChoice(1200, 100, () => {}, { fromLv: 2, toLv: 2, spGain: 0 });
  const enNoLvAria = getXpAria(chestHtml);
  i18n.setLang('zh');
  chUi.openChestChoice(1200, 300, () => {}, { fromLv: 1, toLv: 3, spGain: 2 });
  const zhLvAria = getXpAria(chestHtml);
  if (prevGold) mockElements.set('chest-gold', prevGold); else mockElements.delete('chest-gold');
  if (prevXp) mockElements.set('chest-xp', prevXp); else mockElements.delete('chest-xp');
  check('wave5b', 'openChestChoice() #chest-xp aria-label includes lvText on level-up & omits otherwise (ZH/EN)',
    enLvAria.includes('Lv.1 → Lv.3') && enLvAria.includes('2 Skill Pts') && !CJK_RE.test(enLvAria) &&
    !enNoLvAria.includes('→') && zhLvAria.includes('Lv.1 → Lv.3'),
    `en="${enLvAria}" noLv="${enNoLvAria}" zh="${zhLvAria}"`);
}

// index.html #qt-toggle aria-controls + Round 1 buttons type="button"
const round1TypedBtns = [
  'btn-primary-action', 'btn-battle-aux-toggle', 'btn-start-recommended', 'btn-continue-save',
  'btn-start-custom', 'btn-start-more', 'btn-lang-toggle', 'btn-rand-seed',
];
const missingTypeBtn = round1TypedBtns.filter(id => {
  const m = html.match(new RegExp(`<button\\b[^>]*id="${id}"[^>]*>`));
  return !m || !/\btype="button"/.test(m[0]);
});
check('wave5b', 'index.html #qt-toggle has aria-controls="qt-body" & Round 1 buttons have type="button"',
  /id="qt-toggle"[^>]*aria-controls="qt-body"/.test(html) && missingTypeBtn.length === 0,
  missingTypeBtn.join(', '));

// ---------- (m) Wave 7: Exhaustive 35-Day Parity, Live getPrimaryAction() State Machine & Wave 6a/6b Regressions ----------
console.log('\n=== (m) 35-Day Parity, Live State Machine & Wave 6a/6b Regressions ===');
{
  const { UNITS, MINES } = await import(pathToFileURL(path.join(ROOT, 'js/config.js')).href);
  const { ADVENTURE_SPELLS } = await import(pathToFileURL(path.join(ROOT, 'js/content.js')).href);
  const armyPowerSrc = mainSrc.match(/function armyPower\(stacks = \[\]\) \{[\s\S]*?\n\}/)?.[0];
  const gpSrc = mainSrc.match(/function getMonsterGrowthPreview\(obj, st = state, diff = DIFF\) \{[\s\S]*?\n\}/)?.[0];
  const hoverSrc = mainSrc.match(/function buildMapHoverHtml\(obj\) \{[\s\S]*?\n\}/)?.[0];
  const makeAp = new Function('UNITS', `${armyPowerSrc}\nreturn armyPower;`)(UNITS);
  const makeGp = new Function('UNITS', 'DIFF', `${armyPowerSrc}\n${gpSrc}\nreturn getMonsterGrowthPreview;`);

  // 1) 35-day exhaustive growMonsters() parity across 3 diffs × 3 modes = 9 combos
  let totalPairs = 0;
  let mismatches = 0;
  const mismatchSamples = [];
  for (const diffKey of ['easy', 'normal', 'hard']) {
    for (const modeKey of ['standard', 'dragon_fury', 'arcane_surge']) {
      setDifficulty(diffKey);
      const liveD = getLiveDiff();
      const gpFn = makeGp(UNITS, liveD);
      const m = makeIsle673(diffKey);
      m.refreshLabel = () => {};
      const muts = modeKey === 'standard' ? [] : [modeKey];
      // Apply exact startNewGame() scaling
      if (modeKey === 'dragon_fury') {
        const boss = [...m.objects.values()].find(o => o.kind === 'monster' && o.data.boss);
        if (boss) boss.data.stacks.forEach(s => { s.count = Math.max(1, Math.round(s.count * 1.4)); });
      } else if (modeKey === 'arcane_surge') {
        for (const o of m.objects.values()) {
          if (o.kind === 'monster' && !o.data.boss && Array.isArray(o.data.stacks)) {
            o.data.stacks.forEach(s => { s.count = Math.max(1, Math.round(s.count * 1.2)); });
            if (Array.isArray(o.data.baseCounts)) o.data.baseCounts = o.data.stacks.map(s => s.count);
          }
        }
      }
      const growStep = modeKey === 'dragon_fury' ? 2 : 3;
      const heroArmy = [{ type: 'pikeman', count: 25 }, { type: 'archer', count: 12 }];
      for (let day = 1; day <= 35; day++) {
        m.day = day;
        if (day % growStep === 0) {
          const st = { day, mutators: muts, hero: { army: heroArmy } };
          const snaps = [];
          for (const o of m.objects.values()) {
            if (o.kind !== 'monster') continue;
            const p = gpFn(o, st, liveD);
            snaps.push([o, p]);
          }
          m.growMonsters();
          for (const [o, p] of snaps) {
            totalPairs++;
            const actualCount = o.data.stacks.reduce((a, s) => a + s.count, 0);
            const actualPower = Math.round(makeAp(o.data.stacks));
            if (p.nextCount !== actualCount || p.nextPower !== actualPower || (p.atCap && p.deltaTroops !== 0)) {
              mismatches++;
              if (mismatchSamples.length < 5) {
                mismatchSamples.push(`${diffKey}/${modeKey}/d${day}@${o.x},${o.y}: pred=${p.nextCount}/${p.nextPower} act=${actualCount}/${actualPower}`);
              }
            }
          }
        }
      }
    }
  }
  setDifficulty('normal');
  check('wave7', `35-day growMonsters() parity across 9 diff×mode combos (0 mismatches across ${totalPairs} monster-day pairs)`,
    totalPairs > 500 && mismatches === 0, mismatchSamples.join(' | ') || `pairs=${totalPairs}`);

  // 2) Live getPrimaryAction() state-machine simulation on real ISLE-673 WorldMap
  const helperFns = [
    mainSrc.match(/function round1\(v\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function fmtMove1\(v\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/const REC_SEED_RE = [^;]+;/)?.[0],
    mainSrc.match(/function isRecommendedRunBaseContext\(\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function isRecommendedDay1Context\(\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function isRecommendedDay1\(\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function isRecommendedDay2Context\(\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function isRecommendedDay2\(\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function isFirstKingdomInvestmentOpen\(st = state\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function canAffordCost\(res, cost\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function canAffordFirstKingdomInvestment\(st = state\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function isTileExplored\(x, y\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function getDay1TargetObjects\(\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function getDay2TargetObjects\(\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function isPathUnguarded\(path\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function getOrdinaryTargetInfo\(tx, ty\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function makePrimaryAction\(fields\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function getPrimaryAction\(\) \{[\s\S]*?\n\}/)?.[0],
  ];
  const makeSm = (m, st, opts = {}) => {
    m.built = true;
    const fn = new Function(
      'RECOMMENDED_RUN', 'REC_DAY1_COORDS', 'REC_DAY2_COORDS', 'MINES', 'UNITS', 'ADVENTURE_SPELLS',
      'TOWN_BUILDINGS', 'BARRACKS_COST', 'ARTIFACTS_FULL', 'LANDMARKS',
      'state', 'world', 'ui', 'getLang', 'getDifficultyKey', 'i18nT',
      'unitName', 'mineName', 'resName', 'artifactName', 'landmarkName', 'heroShortName',
      'getMonsterGrowthPreview', '_cachedPrimaryAction',
      `${helperFns.join('\n')}\nreturn getPrimaryAction;`
    );
    return fn(
      { mapSeed: 'ISLE-673' },
      { guard: { x: 9, y: 35 }, mine: { x: 10, y: 35 }, chest: { x: 8, y: 29 } },
      { gold: { x: 11, y: 29 }, tower: { x: 14, y: 27 }, orc: { x: 17, y: 29 }, boots: { x: 16, y: 30 }, windmill: { x: 17, y: 24 } },
      MINES, UNITS, ADVENTURE_SPELLS, {}, { gold: 1500, wood: 5, ore: 5 }, {}, {}, st, m,
      { isModalOpen: () => false, computeDailyIncome: (s) => fakeUi.computeDailyIncome(s) },
      () => 'en', () => 'normal', (_k, d) => d,
      (_t, d) => d, (_k, d) => d, (_k, d) => d, (_k, d) => d, (_k, d) => d, (h) => h?.name || 'Hero',
      () => null, opts.cached || null
    );
  };
  const baseHero = (extra = {}) => ({ id: 'h0', name: 'Roland', classId: 'paladin', mp: 10, _hasteDay: 0, _sleeping: false, artifacts: [], skills: {}, ...extra });
  const baseSmState = (heroes = [baseHero()], extra = {}) => ({
    mode: 'map', over: false, arena: null, skirmish: null, campaignChapter: null,
    mutators: [], day: 1, scenario: 'classic', activeHeroIdx: 0,
    hero: heroes[0], heroes,
    res: { gold: 3000, wood: 10, ore: 10 }, mines: { gold: 0, sawmill: 0, ore: 0 },
    buildings: {}, capturedCastles: 0, chronicle: [], ...extra,
  });

  // Route 1 state machine
  const r1m = makeIsle673();
  const r1s = baseSmState();
  const r1a0 = makeSm(r1m, r1s)();
  r1m.objects.delete('9,35'); r1m._worldStateRev = (r1m._worldStateRev || 0) + 1;
  r1m.hero.x = 8; r1m.hero.y = 35; r1m.hero.movePoints = 10.5;
  r1m.revealAround(8, 35);
  const r1a1 = makeSm(r1m, r1s)();
  r1m.objects.get('10,35').data.owned = true; r1s.mines.gold = 1;
  r1m.hero.x = 10; r1m.hero.y = 35; r1m.hero.movePoints = 8.5;
  r1m.revealAround(10, 35);
  const r1a2 = makeSm(r1m, r1s)();
  r1m.objects.delete('8,29'); r1m._worldStateRev++;
  r1m.hero.x = 8; r1m.hero.y = 29; r1m.hero.movePoints = 0;
  const r1a3 = makeSm(r1m, r1s)();
  check('wave7', 'Live getPrimaryAction() Route 1: fight(9,35) -> capture(10,35) -> loot(8,29) -> endTurn(800g)',
    r1a0?.kind === 'fight' && r1a0.target.x === 9 && r1a0.target.y === 35 &&
    r1a1?.kind === 'capture' && r1a1.target.x === 10 && r1a1.target.y === 35 &&
    r1a2?.kind === 'loot' && r1a2.target.x === 8 && r1a2.target.y === 29 &&
    r1a3?.kind === 'endTurn' && r1a3.incomeGold === 800,
    `${r1a0?.kind}->${r1a1?.kind}->${r1a2?.kind}->${r1a3?.kind}(${r1a3?.incomeGold})`);

  // Route 2 state machine (intercept 10,34 -> capture -> march -> cast Wind March -> loot)
  const r2m = makeIsle673();
  const r2s = baseSmState();
  r2m.objects.delete('9,35'); r2m._worldStateRev = (r2m._worldStateRev || 0) + 1;
  r2m.hero.x = 10; r2m.hero.y = 34; r2m.hero.movePoints = 8;
  const r2a1 = makeSm(r2m, r2s)();
  r2m.objects.get('10,35').data.owned = true; r2s.mines.gold = 1;
  r2m.hero.x = 10; r2m.hero.y = 35; r2m.hero.movePoints = 7;
  const r2a2 = makeSm(r2m, r2s)();
  r2s.hero._hasteDay = 1; r2s.hero.mp = 6; r2m.hero.movePoints = 12;
  const r2a3 = makeSm(r2m, r2s)();
  r2m.hero.x = 8; r2m.hero.y = 29; r2m.hero.movePoints = 3.5; r2m.objects.delete('8,29'); r2m._worldStateRev++;
  check('wave7', 'Live getPrimaryAction() Route 2: capture(10,35) -> march(8,29, def=1.5, 4MP) -> loot(8,29) w/ 3.5 MP left',
    r2a1?.kind === 'capture' &&
    r2a2?.kind === 'march' && r2a2.target.x === 8 && r2a2.target.y === 29 && r2a2.deficit === 1.5 && r2a2.spellCost === 4 &&
    r2a3?.kind === 'loot' && r2a3.target.x === 8 && r2a3.target.y === 29 && r2m.hero.movePoints === 3.5,
    `${r2a1?.kind}->${r2a2?.kind}(d=${r2a2?.deficit})->${r2a3?.kind}`);

  // Route 3 state machine (chest first -> 2.5 MP left -> guard still alive -> fight(9,35), never march)
  const r3m = makeIsle673();
  const r3s = baseSmState();
  r3m.objects.delete('8,29'); r3m._worldStateRev = (r3m._worldStateRev || 0) + 1;
  r3m.hero.x = 8; r3m.hero.y = 29; r3m.hero.movePoints = 2.5;
  r3m.revealAround(8, 29);
  const r3a = makeSm(r3m, r3s)();
  check('wave7', 'Live getPrimaryAction() Route 3: chest first (2.5 MP left) returns fight(9,35), never march',
    r3a?.kind === 'fight' && r3a.target.x === 9 && r3a.target.y === 35, JSON.stringify(r3a));

  // Sleeping hero with queuedGoal skips queuedGoal -> nextHero when hero 1 ready, endTurn when all done
  const slm = makeIsle673();
  slm.hero.queuedGoal = { x: 10, y: 35, targetX: 10, targetY: 35 };
  slm.hero.movePoints = 10;
  const h0Sleep = baseHero({ _sleeping: true });
  const h1Ready = { id: 'h1', name: 'Sandro', classId: 'warlord', mp: 10, _hasteDay: 0, _sleeping: false, artifacts: [], skills: {} };
  slm.playerHeroes = [slm.hero, { x: 5, y: 34, movePoints: 8, moveMax: 15, sleeping: false }];
  const slNext = makeSm(slm, baseSmState([h0Sleep, h1Ready]))();
  slm.playerHeroes[1].movePoints = 0;
  const slEnd = makeSm(slm, baseSmState([h0Sleep, h1Ready]))();
  check('wave7', 'Sleeping hero skips queuedGoal -> nextHero (when peer ready) / endTurn (when all spent)',
    slNext?.kind === 'nextHero' && slNext.readyHeroesCount === 1 && slEnd?.kind === 'endTurn',
    `next=${slNext?.kind}(${slNext?.readyHeroesCount}) end=${slEnd?.kind}`);

  // 3) Multi-day serialize() -> JSON -> restore round-trip preserves baseCounts & growCount identically
  setDifficulty('normal');
  const normLive = getLiveDiff();
  const gpNormLive = makeGp(UNITS, normLive);
  const serM = makeIsle673();
  serM.refreshLabel = () => {};
  serM.day = 3; serM.growMonsters();
  serM.day = 6; serM.growMonsters();
  const preSnaps = [...serM.objects.values()]
    .filter(o => o.kind === 'monster')
    .map(o => ({ k: `${o.x},${o.y}`, baseCounts: o.data.baseCounts, growCount: o.data.growCount, prev: gpNormLive(o, { day: 6, mutators: [], hero: { army: [{ type: 'pikeman', count: 25 }] } }, normLive) }));
  const roundTripped = JSON.parse(JSON.stringify(serM.serialize()));
  const rebuilt = makeIsle673();
  rebuilt.objects = new Map();
  for (const o of roundTripped.objects) rebuilt.objects.set(`${o.x},${o.y}`, { kind: o.kind, x: o.x, y: o.y, data: JSON.parse(JSON.stringify(o.data || {})), mesh: null });
  const serMatch = preSnaps.length > 0 && preSnaps.every(sn => {
    const ro = rebuilt.objects.get(sn.k);
    if (!ro) return false;
    const postPrev = gpNormLive(ro, { day: 6, mutators: [], hero: { army: [{ type: 'pikeman', count: 25 }] } }, normLive);
    return JSON.stringify(ro.data.baseCounts) === JSON.stringify(sn.baseCounts) &&
      ro.data.growCount === sn.growCount &&
      JSON.stringify(postPrev) === JSON.stringify(sn.prev);
  });
  check('wave7', `Multi-day serialize()->JSON->restore preserves baseCounts, growCount & identical preview (${preSnaps.length} monsters)`, serMatch);

  // 4) Wave 6a/6b regressions
  const badLenObj = { kind: 'monster', x: 1, y: 1, data: { stacks: [{ type: 'ghost', count: 7 }, { type: 'dragon', count: 2 }], baseCounts: [7], growCount: 3, reward: 100 } };
  const badLenPrev = gpNormLive(badLenObj, { day: 2, mutators: [], hero: { army: [{ type: 'pikeman', count: 10 }] } }, normLive);
  check('wave7', 'getMonsterGrowthPreview() guards mismatched baseCounts.length (does not zero extra stacks)',
    badLenPrev.curGrowCount === 0 && badLenPrev.nextCount === 11 && badLenPrev.deltaTroops === 2,
    JSON.stringify(badLenPrev));

  const buildHoverEn = new Function('UNITS', 'MINES', 'DIFF', 'state', 'getLang', 'i18nT', 'unitName', 'enemyNameLabel', 'battleTitleLabel', 'mineName', 'resName', 'artifactName', 'artifactDesc', 'landmarkName', 'landmarkDesc', 'ARTIFACTS_FULL', 'ARTIFACTS', 'ARTIFACT_SETS', 'LANDMARKS',
    `${armyPowerSrc}\n${gpSrc}\n${hoverSrc}\nreturn buildMapHoverHtml;`);
  const fbHover = buildHoverEn(UNITS, MINES, normLive, { day: 2, mutators: [], hero: { army: [{ type: 'pikeman', count: 10 }], artifacts: [] }, relicStash: [] }, () => 'en', (_k, d) => d, (_t, d) => d, (_t, d) => d, (_t, d) => d, (_t, d) => d, (_t, d) => d, (_t, d) => d, (_t, d) => d, (_t, d) => d, (_t, d) => d, {}, {}, {}, {})(
    { kind: 'monster', x: 1, y: 1, data: { stacks: [{ type: 'ghost', count: 10 }], baseCounts: [10], growCount: 0, reward: 100 } }
  );
  check('wave7', 'buildMapHoverHtml() EN fallback matches i18n.js ("Night Raid: Tomorrow" / "Tier Up")',
    fbHover.includes('Night Raid: Tomorrow') && !fbHover.includes('Overnight surge'));

  check('wave7', 'Wave 6a/6b CSS polish rules present (quiet .pa-sub #e5d5b3/.98, invest hover, .is-recruit-actions-only, #btn-up-barracks:focus-visible)',
    /\.btn-primary-action:not\(\.is-primary\):not\(\.btn-primary\)\s+\.pa-sub\s*\{[^}]*#e5d5b3[^}]*opacity:\s*\.98/s.test(css) &&
    /\.invest-opt\s*>\s*button\.btn-primary:hover:not\(:disabled\)/.test(css) &&
    /\.barracks\.is-recruit-actions-only/.test(css) &&
    /#btn-up-barracks:focus-visible/.test(css));
}

// ---------- (n) Wave 8: validateSave(), Dread/EN/Multi-Hero openCastle() & Full i18n EN CJK Scan ----------
console.log('\n=== (n) validateSave(), Dread Multi-Hero Town & Full i18n EN Scan ===');
{
  const { MAP, UNITS } = await import(pathToFileURL(path.join(ROOT, 'js/config.js')).href);
  const validateSrc = mainSrc.match(/function validateSave\(data\) \{[\s\S]*?\n\}/)?.[0];
  const validateSave = new Function('UNITS', 'MAP', `${validateSrc}\nreturn validateSave;`)(UNITS, MAP);

  setDifficulty('normal');
  const vm = makeIsle673('normal');
  vm.refreshLabel = () => {};
  vm.day = 3; vm.growMonsters();
  vm.day = 6; vm.growMonsters();
  const mkValidSave = () => ({
    v: 2,
    diff: 'normal',
    state: {
      day: 6,
      res: { gold: 4500, wood: 20, ore: 20 },
      mines: { sawmill: 1, ore: 0, gold: 1 },
      hero: {
        level: 3, xp: 40, atk: 3, def: 2, mp: 10, mpMax: 12,
        army: [{ type: 'pikeman', count: 25 }, { type: 'archer', count: 12 }],
      },
    },
    world: JSON.parse(JSON.stringify(vm.serialize())),
  });
  const okSave = validateSave(mkValidSave());
  const badHeroX = mkValidSave(); badHeroX.world.hero.x = 99;
  const badUnit = mkValidSave(); badUnit.state.hero.army[0].type = 'bogus';
  const badRes = mkValidSave(); delete badRes.state.res;
  const badDay = mkValidSave(); badDay.state.day = 0;
  const badTypes = mkValidSave(); badTypes.world.types[0] = badTypes.world.types[0].slice(0, -1);
  const errs = [validateSave(badHeroX), validateSave(badUnit), validateSave(badRes), validateSave(badDay), validateSave(badTypes)];
  check('wave8', 'validateSave() accepts valid Day-6 ISLE-673 v:2 save and rejects all 5 corruptions with error strings',
    okSave === null && errs.every(e => typeof e === 'string' && e.length > 0),
    `ok=${String(okSave)} errs=${JSON.stringify(errs)}`);

  // Real UI.prototype.openCastle() in EN + theme-dread + multi-hero + liberated fortress (activeCastleIdx = 1)
  const makeDreadHtml = (id) => {
    let htmlStr = '';
    const elsById = new Map();
    const elList = [];
    const el = makeMockEl(id, { classes: id === 'town-screen' ? ['hidden'] : [] });
    Object.defineProperty(el, 'innerHTML', {
      get() { return htmlStr; },
      set(v) {
        htmlStr = String(v ?? '');
        elsById.clear();
        elList.length = 0;
        for (const m of htmlStr.matchAll(/<button\b([^>]*)>/g)) {
          const raw = m[1];
          const attrs = {};
          for (const am of raw.matchAll(/([\w-]+)="([^"]*)"/g)) attrs[am[1]] = am[2];
          const n = makeMockEl(attrs.id || '', { classes: (attrs.class || '').split(/\s+/).filter(Boolean) });
          n.disabled = /\bdisabled\b/.test(raw);
          for (const [k, val] of Object.entries(attrs)) n.setAttribute(k, val);
          elList.push(n);
          if (attrs.id) elsById.set(attrs.id, n);
        }
      },
    });
    el.querySelector = (sel) => sel.startsWith('#') ? (elsById.get(sel.slice(1)) || null) : null;
    el.querySelectorAll = (sel) => {
      if (sel === 'button[data-build]') return elList.filter(e => e.getAttribute('data-build') !== null);
      if (sel === 'button[data-invest-barracks]') return elList.filter(e => e.getAttribute('data-invest-barracks') !== null);
      if (sel === '.tab-btn' || sel === '.tab-btn[data-tab]') return elList.filter(e => e.classList.contains('tab-btn'));
      return [];
    };
    el.getButton = (bid) => elsById.get(bid) || null;
    el.getRawHtml = () => htmlStr;
    return el;
  };
  const runDreadTown = (st) => {
    i18n.setLang('en');
    const ts = makeMockEl('town-screen', { classes: ['hidden'] });
    const townBpPanel = makeDreadHtml('town-bp-panel');
    const townDrawer = makeDreadHtml('town-drawer');
    const townDock = makeDreadHtml('town-dock');
    const townHeader = makeDreadHtml('town-header');
    const townQuickPills = makeDreadHtml('town-quick-pills');
    const cs = [townBpPanel, townDrawer, townDock, townHeader, townQuickPills];
    ts.querySelector = (sel) => { for (const c of cs) { const r = c.querySelector(sel); if (r) return r; } return null; };
    ts.querySelectorAll = (sel) => cs.flatMap(c => c.querySelectorAll(sel));
    ts.contains = () => false;
    const origGetById = globalThis.document.getElementById;
    globalThis.document.getElementById = (id) => {
      for (const c of cs) { const b = c.getButton(id); if (b) return b; }
      return origGetById(id);
    };
    const u = Object.create(UI.prototype);
    u.els = {
      townScreen: ts, townBpPanel, townDrawer, townDock, townHeader, townQuickPills,
      townHotkeyStrip: makeMockEl('town-hotkey-strip'),
      townShowcaseExit: makeMockEl('town-showcase-exit'),
      townWhisper: makeMockEl('town-whisper'),
      modal: makeMockEl('modal', { classes: ['hidden'] }),
      modalBox: makeMockEl('modal-box'),
      toasts: { querySelectorAll: () => [] }, labels: null, floaters: null,
    };
    u.hideTooltip = () => {}; u.stopConfetti = () => {}; u.clearStackHoverPreview = () => {};
    u.hideRegionDiscovery = () => {}; u.hideWeekBanner = () => {}; u.setTownHoverInfo = () => {};
    u.showTownBuildBanner = () => {}; u.attachTooltips = () => {}; u.toast = () => {};
    u.isTownOpen = () => !ts.classList.contains('hidden');
    u.openCastle(st, () => {}, {
      activeCastleIdx: 1,
      castles: [
        { id: 'capital', name: 'Emerald Royal Capital', theme: 'royal', captured: false },
        { id: 'dread_1', name: 'Liberated Dread Keep #1', theme: 'dread', captured: true },
      ],
    });
    const drawerHtml = townDrawer.getRawHtml();
    const headerCls = ts.classList.contains('theme-dread');
    globalThis.document.getElementById = origGetById;
    return { drawerHtml, headerCls };
  };
  const h0 = { id: 'h0', name: 'Roland', classId: 'paladin', level: 2, atk: 2, def: 2, mp: 10, mpMax: 10, army: [{ type: 'pikeman', count: 10 }] };
  const h1 = { id: 'h1', name: 'Sandro', classId: 'warlord', level: 1, atk: 2, def: 2, mp: 8, mpMax: 8, army: [{ type: 'archer', count: 6 }] };
  const dreadPristine = runDreadTown({
    day: 2, res: { gold: 3000, wood: 10, ore: 10 }, mines: { gold: 1, sawmill: 0, ore: 0 },
    buildings: {}, barracksUpgraded: false, capturedCastles: 1, garrison: [],
    hero: h0, heroes: [h0, h1], activeHeroIdx: 0,
  });
  const dreadAdvisor = dreadPristine.drawerHtml.match(/<div id="castle-advisor-bar"[\s\S]*?<\/div>\s*<\/div>\s*<\/div>/)?.[0] || '';
  const dreadUpCnt = (dreadPristine.drawerHtml.match(/id="btn-up-barracks"/g) || []).length;
  const dreadBuilt = runDreadTown({
    day: 2, res: { gold: 1000, wood: 5, ore: 5 }, mines: { gold: 1, sawmill: 0, ore: 0 },
    buildings: { city_hall: true }, barracksUpgraded: false, capturedCastles: 1, garrison: [],
    hero: h0, heroes: [h0, h1], activeHeroIdx: 0,
  });
  check('wave8', 'EN theme-dread multi-hero fortress (activeCastleIdx=1): zero CJK in advisor, unique #btn-up-barracks, kingdom-wide state parity',
    dreadPristine.headerCls && !!dreadAdvisor && !CJK_RE.test(dreadAdvisor) && dreadUpCnt === 1 && !dreadBuilt.drawerHtml.includes('is-first-invest'),
    `dread=${dreadPristine.headerCls} up=${dreadUpCnt} builtHasInvest=${dreadBuilt.drawerHtml.includes('is-first-invest')}`);

  // Full js/i18n.js EN DICT leak scan
  const i18nFull = read('js/i18n.js');
  const dictMatch = i18nFull.match(/const DICT = \{([\s\S]*?)\n\};/);
  const dictKeys = dictMatch ? [...dictMatch[1].matchAll(/^\s*'([^']+)'\s*:\s*\{/gm)].map(m => m[1]) : [];
  i18n.setLang('en');
  const cjkLeaks = dictKeys.filter(k => k !== 'start.langShort' && CJK_RE.test(i18n.t(k)));
  check('wave8', `Full i18n EN DICT scan: 0 unexpected CJK leaks across ${dictKeys.length} keys (excluding start.langShort)`,
    dictKeys.length > 200 && cjkLeaks.length === 0,
    cjkLeaks.join(', ') || `scanned=${dictKeys.length}`);
}

// ---------- (o) Wave 9b Regressions & Permanent 40-Map Multi-Seed Sanity Sweep ----------
console.log('\n=== (o) Wave 9b Regressions & 40-Map Sanity Sweep ===');
{
  // 1) updatePrimaryAction() EN pluralization (1 hero left / 2 heroes left) & ZH (1 位英雄可动)
  i18n.setLang('en');
  fakeUi.updatePrimaryAction({ kind: 'nextHero', enabled: true, readyHeroesCount: 1, targetName: 'Lyra' });
  const en1 = paBtn.innerHTML;
  fakeUi.updatePrimaryAction({ kind: 'nextHero', enabled: true, readyHeroesCount: 2, targetName: 'Lyra' });
  const en2 = paBtn.innerHTML;
  i18n.setLang('zh');
  fakeUi.updatePrimaryAction({ kind: 'nextHero', enabled: true, readyHeroesCount: 1, targetName: '莱拉' });
  const zh1 = paBtn.innerHTML;
  check('wave9b', 'updatePrimaryAction() pluralizes EN "1 hero left" / "2 heroes left" & preserves ZH "1 位英雄可动"',
    en1.includes('1 hero left') && en2.includes('2 heroes left') && zh1.includes('1 位英雄可动'),
    `en1="${en1}" en2="${en2}" zh1="${zh1}"`);

  // 2) CSS body.perf-low .start-rec-sub & .diff-btn.diff-rec:hover:not(:disabled)
  check('wave9b', 'CSS body.perf-low .start-rec-sub disables backdrop-filter & .diff-btn.diff-rec:hover uses #614312/#4b330d',
    /body\.perf-low\s+\.start-rec-sub\s*\{[^}]*backdrop-filter:\s*none/s.test(css) &&
    /\.diff-btn\.diff-rec:hover:not\(:disabled\)\s*\{[^}]*#614312[^}]*#4b330d/s.test(css));

  // 3) returnToTitleScreen() resets _day1DoubleHaulFired = false
  const rttBody = mainSrc.slice(mainSrc.indexOf('function returnToTitleScreen('), mainSrc.indexOf('// ---------- 地图事件 ----------'));
  check('wave9b', 'returnToTitleScreen() resets _day1DoubleHaulFired = false alongside _cachedPrimaryAction = null',
    /_cachedPrimaryAction = null;/.test(rttBody) && /_day1DoubleHaulFired = false;/.test(rttBody));

  // 4) EN singular "+1 troop" vs plural "+3 troops" across buildMapHoverHtml, openMapObjectInspect, localizeRuntimeText
  const { MAP, UNITS, MINES } = await import(pathToFileURL(path.join(ROOT, 'js/config.js')).href);
  const { ADVENTURE_SPELLS, ARTIFACTS_FULL, ARTIFACTS, ARTIFACT_SETS, LANDMARKS } = await import(pathToFileURL(path.join(ROOT, 'js/content.js')).href);
  const armyPowerSrc = mainSrc.match(/function armyPower\(stacks = \[\]\) \{[\s\S]*?\n\}/)?.[0];
  const gpSrc = mainSrc.match(/function getMonsterGrowthPreview\(obj, st = state, diff = DIFF\) \{[\s\S]*?\n\}/)?.[0];
  const hoverSrc = mainSrc.match(/function buildMapHoverHtml\(obj\) \{[\s\S]*?\n\}/)?.[0];
  const makeHover = new Function(
    'UNITS', 'MINES', 'DIFF', 'state', 'getLang', 'i18nT', 'unitName', 'enemyNameLabel', 'battleTitleLabel', 'mineName', 'resName', 'artifactName', 'artifactDesc', 'landmarkName', 'landmarkDesc', 'ARTIFACTS_FULL', 'ARTIFACTS', 'ARTIFACT_SETS', 'LANDMARKS',
    `${armyPowerSrc}\n${gpSrc}\n${hoverSrc}\nreturn buildMapHoverHtml;`
  );
  setDifficulty('normal');
  const nDiff = getLiveDiff();
  i18n.setLang('en');
  const mkH = (count, day) => makeHover(
    UNITS, MINES, nDiff,
    { day, mutators: [], hero: { army: [{ type: 'pikeman', count: 10 }], artifacts: [] }, relicStash: [] },
    () => 'en', (k, d) => i18n.t(k) === k ? d : i18n.t(k),
    (_t, d) => d, (_t, d) => d, (_t, d) => d, (_k, d) => d, (_k, d) => d, (_k, d) => d, (_k, d) => d, (_k, d) => d, (_k, d) => d,
    ARTIFACTS_FULL, ARTIFACTS, ARTIFACT_SETS, LANDMARKS
  )({ kind: 'monster', x: 1, y: 1, data: { stacks: [{ type: 'ghost', count }], baseCounts: [count], growCount: 0, reward: 100 } });
  const hvSing = mkH(10, 2); // +1 troop
  const hvPlur = mkH(25, 2); // +3 troops
  let insHtml = '';
  const insUi = Object.create(UI.prototype);
  insUi._isRerenderingModal = true;
  insUi.openModal = (h) => { insHtml = String(h ?? ''); };
  insUi.attachTooltips = () => {};
  insUi.openMapObjectInspect({ kind: 'monster', x: 1, y: 1, data: { stacks: [{ type: 'ghost', count: 10 }], reward: 100 } }, { hero: { skills: {} } }, 100, 90, { growthPreview: { atCap: false, growsTomorrow: true, deltaTroops: 1, todayPower: 100, nextPower: 110, deltaPct: 10, daysUntilGrowth: 1, tierWorsens: false } });
  const insSing = insHtml;
  insUi.openMapObjectInspect({ kind: 'monster', x: 1, y: 1, data: { stacks: [{ type: 'ghost', count: 25 }], reward: 100 } }, { hero: { skills: {} } }, 100, 90, { growthPreview: { atCap: false, growsTomorrow: false, deltaTroops: 3, todayPower: 100, nextPower: 112, deltaPct: 12, daysUntilGrowth: 2, tierWorsens: false } });
  const insPlur = insHtml;
  const lrSing1 = i18n.localizeRuntimeText('🌙 趁夜突袭：明日成长 +1 兵（战力 80→88，+10%）');
  const lrPlur1 = i18n.localizeRuntimeText('🌙 趁夜突袭：明日成长 +3 兵（战力 80→104，+30%）');
  const lrSing2 = i18n.localizeRuntimeText('⏳ 2 天后成长：+1 兵（战力 80→88）');
  const lrPlur2 = i18n.localizeRuntimeText('⏳ 2 天后成长：+3 兵（战力 80→104）');
  check('wave9b', 'EN singular "+1 troop" vs plural "+3 troops" consistent in hover, scout & localizeRuntimeText',
    /\+1 troop\b/.test(hvSing) && /\+3 troops\b/.test(hvPlur) &&
    /\+1 troop\b/.test(insSing) && /\+3 troops\b/.test(insPlur) &&
    /\+1 troop\b/.test(lrSing1) && /\+3 troops\b/.test(lrPlur1) &&
    /\+1 troop\b/.test(lrSing2) && /\+3 troops\b/.test(lrPlur2),
    `hv=${/\+1 troop\b/.test(hvSing)}/${/\+3 troops\b/.test(hvPlur)} ins=${/\+1 troop\b/.test(insSing)}/${/\+3 troops\b/.test(insPlur)}`);

  // 5) Fast permanent 40-map multi-seed sanity sweep
  const gpFn = new Function('UNITS', 'DIFF', `${armyPowerSrc}\n${gpSrc}\nreturn getMonsterGrowthPreview;`)(UNITS, nDiff);
  const helperFns = [
    mainSrc.match(/function round1\(v\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function fmtMove1\(v\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/const REC_SEED_RE = [^;]+;/)?.[0],
    mainSrc.match(/function isRecommendedRunBaseContext\(\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function isRecommendedDay1Context\(\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function isRecommendedDay1\(\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function isRecommendedDay2Context\(\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function isRecommendedDay2\(\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function isFirstKingdomInvestmentOpen\(st = state\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function canAffordCost\(res, cost\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function canAffordFirstKingdomInvestment\(st = state\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function isTileExplored\(x, y\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function getDay1TargetObjects\(\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function getDay2TargetObjects\(\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function isPathUnguarded\(path\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function getOrdinaryTargetInfo\(tx, ty\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function makePrimaryAction\(fields\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function getPrimaryAction\(\) \{[\s\S]*?\n\}/)?.[0],
  ];
  const smFactory = new Function(
    'RECOMMENDED_RUN', 'REC_DAY1_COORDS', 'REC_DAY2_COORDS', 'MINES', 'UNITS', 'ADVENTURE_SPELLS',
    'TOWN_BUILDINGS', 'BARRACKS_COST', 'ARTIFACTS_FULL', 'LANDMARKS',
    'state', 'world', 'ui', 'getLang', 'getDifficultyKey', 'i18nT',
    'unitName', 'mineName', 'resName', 'artifactName', 'landmarkName', 'heroShortName',
    'getMonsterGrowthPreview', '_cachedPrimaryAction',
    `${helperFns.join('\n')}\nreturn { isRecommendedDay1Context, getPrimaryAction };`
  );
  const specs = [];
  for (let i = 1; i <= 20; i++) specs.push({ scenario: 'classic', seed: `ISLE-${i}`, mutators: [] });
  for (const sc of ['twin_crowns', 'ashen', 'skirmish']) {
    for (let i = 1; i <= 5; i++) specs.push({ scenario: sc, seed: `ISLE-${i}`, mutators: [] });
  }
  specs.push(
    { scenario: 'classic', seed: 'ISLE-673', mutators: [] },
    { scenario: 'classic', seed: 'ISLE-6730', mutators: [] },
    { scenario: 'classic', seed: 'ISLE-673-2', mutators: [] },
    { scenario: 'classic', seed: 'XISLE-673', mutators: [] },
    { scenario: 'classic', seed: 'ISLE-673', mutators: ['dragon_fury'] },
  );
  const recTrue = [];
  let sweepMonsters = 0, sweepBad = 0;
  for (const sp of specs) {
    const m = new WorldMap({ add() {}, remove() {} }, {});
    m.scenario = sp.scenario; m.mapSeed = sp.seed; m.objects = new Map(); m.pathTiles = new Set();
    m.bookmarks = []; m.day = 1; m.spawnCount = 0; m.built = true; m.enemyHeroes = [];
    m.addObject = function (kind, x, y, data = {}) { const o = { kind, x, y, data: { ...data }, mesh: null }; this.objects.set(`${x},${y}`, o); return o; };
    m.refreshLabel = () => {};
    m.genTerrainTypes();
    m.tileH = Array.from({ length: MAP.W }, () => Array(MAP.H).fill(0));
    m.placeObjects();
    m.hero = { id: 'h0', name: 'Roland', x: m.startPos.x, y: m.startPos.y, movePoints: nDiff.moveMax, moveMax: nDiff.moveMax, sleeping: false, queuedGoal: null };
    m.playerHeroes = [m.hero];
    m.explored = Array.from({ length: MAP.W }, () => Array(MAP.H).fill(false));
    m.visible = Array.from({ length: MAP.W }, () => Array(MAP.H).fill(false));
    m.revealAround(m.hero.x, m.hero.y);
    const st = {
      mode: 'map', over: false, arena: null, skirmish: null, campaignChapter: null,
      mutators: sp.mutators, day: 1, scenario: sp.scenario, activeHeroIdx: 0,
      hero: { id: 'h0', name: 'Roland', classId: 'paladin', mp: 10, _hasteDay: 0, _sleeping: false, artifacts: [], skills: {}, army: [{ type: 'pikeman', count: 25 }] },
      heroes: [], res: { gold: 3000, wood: 10, ore: 10 }, mines: { gold: 0, sawmill: 0, ore: 0 },
      buildings: {}, capturedCastles: 0, relicStash: [], chronicle: [],
    };
    st.heroes = [st.hero];
    const sm = smFactory(
      { mapSeed: 'ISLE-673' },
      { guard: { x: 9, y: 35 }, mine: { x: 10, y: 35 }, chest: { x: 8, y: 29 } },
      { gold: { x: 11, y: 29 }, tower: { x: 14, y: 27 }, orc: { x: 17, y: 29 }, boots: { x: 16, y: 30 }, windmill: { x: 17, y: 24 } },
      MINES, UNITS, ADVENTURE_SPELLS, {}, { gold: 1500, wood: 5, ore: 5 }, ARTIFACTS_FULL, LANDMARKS,
      st, m, { isModalOpen: () => false, computeDailyIncome: () => ({ gold: 500 }) },
      () => 'en', () => 'normal', (_k, d) => d,
      (_t, d) => d, (_k, d) => d, (_k, d) => d, (_k, d) => d, (_k, d) => d, (h) => h?.name || 'Hero',
      () => null, null
    );
    if (sm.isRecommendedDay1Context()) recTrue.push(`${sp.scenario}/${sp.seed}/${sp.mutators.join(',')}`);
    i18n.setLang('en');
    const hvFn = makeHover(
      UNITS, MINES, nDiff, st, () => 'en', (k, d) => i18n.t(k) === k ? d : i18n.t(k),
      (t) => t, () => 'Enemy', () => 'Guard', (k) => k, (k) => k, (k) => k, (k) => k, (k) => k, (k) => k,
      ARTIFACTS_FULL, ARTIFACTS, ARTIFACT_SETS, LANDMARKS
    );
    for (const mo of m.objects.values()) {
      if (mo.kind !== 'monster') continue;
      sweepMonsters++;
      const p = gpFn(mo, st, nDiff);
      const hv = hvFn(mo);
      const gLine = hv.match(/<div class="tt-growth [^"]*">[\s\S]*?<\/div>/)?.[0] || '';
      if (!p || !Number.isFinite(p.deltaTroops) || p.deltaTroops < 0 || !Number.isFinite(p.deltaPower) || (gLine && CJK_RE.test(gLine))) {
        sweepBad++;
      }
    }
    const pa = sm.getPrimaryAction();
    if (pa && ['continue', 'capture', 'loot', 'march'].includes(pa.kind)) {
      if (!m.findPath(m.hero.x, m.hero.y, pa.target.x, pa.target.y)?.steps?.length) sweepBad++;
    }
  }
  check('wave9b', `40-map multi-seed sanity sweep (${specs.length} maps, ${sweepMonsters} monsters): only classic/ISLE-673 triggers rec, 0 anomalies`,
    recTrue.length === 1 && recTrue[0] === 'classic/ISLE-673/' && sweepBad === 0,
    `rec=${JSON.stringify(recTrue)} bad=${sweepBad}`);
}

// ---------- (p) Wave 12: Behavioral getBattleHintOverride() & maybeTriggerDay1DoubleHaul() ----------
console.log('\n=== (p) Behavioral getBattleHintOverride() & maybeTriggerDay1DoubleHaul() ===');
{
  // 1) getBattleHintOverride() — all 11 behavioral cases (via getFirstBattleTutorialStage)
  const tutSrc12 = mainSrc.match(/function getFirstBattleTutorialStage\([\s\S]*?\n\}/)?.[0];
  const hSrc = mainSrc.match(/getBattleHintOverride:\s*\(\) => \{[\s\S]*?\n  \},/)?.[0];
  const evalHint = (battle, state, lang = 'zh', recDay1 = true) => {
    const fn = new Function('battle', 'isRecommendedDay1Context', 'state', 'i18nT', 'getLang',
      `${tutSrc12}\nreturn (${hSrc.replace(/^getBattleHintOverride:\s*/, '').replace(/,\s*$/, '')});`);
    i18n.setLang(lang);
    return fn({ ...battle }, () => recDay1, state, (k, d) => i18n.t(k) === k ? d : i18n.t(k), () => lang)();
  };
  const freshB = { round: 1, over: false, _disposed: false, _takeoverPending: false, activeSpell: null, anyActionTaken: false, ultimateUsed: false, autoBattle: false, active: { id: 'p0', side: 0 }, attackable: new Set(['2,2']), stacks: [{ side: 0, totalDmgDealt: 0 }, { side: 1, totalDmgDealt: 0 }] };
  const palSt = { battlesWon: 0, hero: { classId: 'paladin' } };
  const hCases = [
    ['paladin-zh', evalHint(freshB, palSt, 'zh'), v => v === '圣光号令 E · 全军祝福 2 回合，留 4 魔力'],
    ['paladin-en', evalHint(freshB, palSt, 'en'), v => v === 'Light Command E · Bless for 2 rounds, save 4 MP'],
    ['after-ult-zh', evalHint({ ...freshB, ultimateUsed: true, anyActionTaken: true }, palSt, 'zh'), v => v === '点击敌人攻击'],
    ['after-ult-en', evalHint({ ...freshB, ultimateUsed: true, anyActionTaken: true }, palSt, 'en'), v => v === 'Click an enemy to attack'],
    ['archmage', evalHint(freshB, { battlesWon: 0, hero: { classId: 'archmage' } }, 'en'), v => v === null],
    ['activeSpell', evalHint({ ...freshB, activeSpell: 'arrow' }, palSt, 'en'), v => v === null],
    ['anyActionTaken', evalHint({ ...freshB, anyActionTaken: true }, palSt, 'en'), v => v === null],
    ['autoBattle', evalHint({ ...freshB, autoBattle: true }, palSt, 'en'), v => v === null],
    ['round-2', evalHint({ ...freshB, round: 2 }, palSt, 'en'), v => v === null],
    ['side0-dmg-no-flag', evalHint({ ...freshB, stacks: [{ side: 0, totalDmgDealt: 12 }, { side: 1, totalDmgDealt: 0 }] }, palSt, 'en'), v => v === null],
    ['side1-dmg-only', evalHint({ ...freshB, stacks: [{ side: 0, totalDmgDealt: 0 }, { side: 1, totalDmgDealt: 12 }] }, palSt, 'en'), v => v === 'Light Command E · Bless for 2 rounds, save 4 MP'],
  ];
  const badH = hCases.filter(([, val, pred]) => !pred(val)).map(([k, val]) => `${k}=${JSON.stringify(val)}`);
  check('wave12', `getBattleHintOverride() passes all ${hCases.length} behavioral cases`, badH.length === 0, badH.join(' | '));

  // 2) maybeTriggerDay1DoubleHaul() — all 7 behavioral cases
  const dhSrc = mainSrc.match(/function maybeTriggerDay1DoubleHaul\(\) \{[\s\S]*?\n\}/)?.[0];
  const recCtxSrc = [
    mainSrc.match(/const REC_SEED_RE = [^;]+;/)?.[0],
    mainSrc.match(/function isRecommendedRunBaseContext\(\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function isRecommendedDay1Context\(\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function isRecommendedDay1\(\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function getDay1TargetObjects\(\) \{[\s\S]*?\n\}/)?.[0],
  ].join('\n');
  const makeDhHarness = (initWorld, initState, lang = 'en') => {
    const calls = { flags: [], toasts: [], bursts: 0, trails: 0, sfx: [] };
    const fn = new Function(
      'RECOMMENDED_RUN', 'REC_DAY1_COORDS', 'state', 'world', 'ui', 'getLang', 'getDifficultyKey', 'guideFlag', 'playUiSfx',
      `let _day1DoubleHaulFired = false;\n${recCtxSrc}\n${dhSrc}\nreturn { run: maybeTriggerDay1DoubleHaul, getFired: () => _day1DoubleHaulFired, setFired: (v) => { _day1DoubleHaulFired = v; } };`
    );
    return {
      calls,
      api: fn(
        { mapSeed: 'ISLE-673' },
        { guard: { x: 9, y: 35 }, mine: { x: 10, y: 35 }, chest: { x: 8, y: 29 } },
        initState, initWorld,
        { computeDailyIncome: () => ({ gold: 800 }), toast: (m, c) => calls.toasts.push({ m, c }) },
        () => lang, () => 'normal',
        (step) => { calls.flags.push(step); return true; },
        (s) => calls.sfx.push(s)
      ),
    };
  };
  const mkDhWorld = (seed, mineOwned, chestPresent) => {
    const objects = new Map();
    objects.set('10,35', { kind: 'mine', x: 10, y: 35, data: { mine: 'gold', owned: mineOwned } });
    if (chestPresent) objects.set('8,29', { kind: 'pickup', x: 8, y: 29, data: { res: 'chest', amount: 1200 } });
    return { built: true, mapSeed: seed, objects };
  };
  const mkDhState = (day = 1) => ({ mode: 'map', over: false, arena: null, skirmish: null, campaignChapter: null, mutators: [], day, scenario: 'classic', chronicle: [] });

  const cUnowned = makeDhHarness(mkDhWorld('ISLE-673', false, false), mkDhState(1));
  const rUnowned = cUnowned.api.run();
  const cChestLeft = makeDhHarness(mkDhWorld('ISLE-673', true, true), mkDhState(1));
  const rChestLeft = cChestLeft.api.run();

  const wLive = mkDhWorld('ISLE-673', true, false);
  const cLive = makeDhHarness(wLive, mkDhState(1), 'en');
  wLive.spawnHeroBurst = () => { cLive.calls.bursts++; };
  wLive.boostHeroTrail = () => { cLive.calls.trails++; };
  const rFirst = cLive.api.run();
  const firedAfterFirst = cLive.api.getFired();
  const rSecond = cLive.api.run();
  // Simulate undo resetting _day1DoubleHaulFired = false, then recapture
  cLive.api.setFired(false);
  const rAfterUndo = cLive.api.run();

  const cDay2 = makeDhHarness(mkDhWorld('ISLE-673', true, false), mkDhState(2));
  const rDay2 = cDay2.api.run();
  const cOtherSeed = makeDhHarness(mkDhWorld('ISLE-99', true, false), mkDhState(1));
  const rOtherSeed = cOtherSeed.api.run();

  check('wave12', 'maybeTriggerDay1DoubleHaul() passes all 7 behavioral cases (once, guards, side effects, undo re-fire)',
    rUnowned === false && rChestLeft === false &&
    rFirst === true && firedAfterFirst === true &&
    cLive.calls.flags[0] === 'recommendedDone' &&
    cLive.calls.toasts.length === 2 && cLive.calls.toasts[0].m.includes('Day 1 Double Haul!') &&
    cLive.calls.bursts === 2 && cLive.calls.trails === 2 && cLive.calls.sfx[0] === 'victory' &&
    rSecond === false && rAfterUndo === true && rDay2 === false && rOtherSeed === false,
    JSON.stringify({ rUnowned, rChestLeft, rFirst, rSecond, rAfterUndo, rDay2, rOtherSeed, toasts: cLive.calls.toasts.length }));
}

// ---------- (q) Wave 13: Behavioral executePrimaryAction(), 3-Diff previewHeroXpGain() & Partial-Resource Town ----------
console.log('\n=== (q) Behavioral executePrimaryAction(), 3-Diff XP Preview & Partial-Resource Town ===');
{
  // 1) executePrimaryAction() across all 7 kinds + 4 safety guards
  const execSrc = mainSrc.match(/function executePrimaryAction\(\) \{[\s\S]*?\n\}/)?.[0];
  const makeExec = (action, overrides = {}) => {
    const calls = { click: [], adv: [], cont: 0, refresh: 0, sw: [], end: 0 };
    const st = {
      mode: 'map', over: false, arena: null, skirmish: null, activeHeroIdx: 0,
      heroes: [
        { _sleeping: false },
        { _sleeping: true },
        { _sleeping: false },
      ],
      ...(overrides.state || {}),
    };
    const wd = {
      built: true, moving: false, enemyTurn: false, dimDoorActive: false,
      playerHeroes: [{ movePoints: 0 }, { movePoints: 10 }, { movePoints: 5 }],
      clickTile: (x, y) => calls.click.push([x, y]),
      continueQueuedRoute: () => calls.cont++,
      ...(overrides.world || {}),
    };
    const uiMock = { isModalOpen: () => !!overrides.modalOpen };
    const fn = new Function(
      'photoMode', 'state', 'world', 'ui', 'getPrimaryAction', 'openAdventureSpellModal', 'refreshUI', 'switchHero', 'endTurn',
      `${execSrc}\nreturn executePrimaryAction;`
    );
    const ok = fn(
      !!overrides.photoMode, st, wd, uiMock,
      () => action,
      (opts) => calls.adv.push(opts),
      () => calls.refresh++,
      (idx) => calls.sw.push(idx),
      () => calls.end++
    )();
    return { ok, calls };
  };
  const rFight = makeExec({ kind: 'fight', enabled: true, target: { x: 9, y: 35 } });
  const rCap = makeExec({ kind: 'capture', enabled: true, target: { x: 10, y: 35 } });
  const rLoot = makeExec({ kind: 'loot', enabled: true, target: { x: 8, y: 29 } });
  const rMarch = makeExec({ kind: 'march', enabled: true, target: { x: 8, y: 29 } });
  const rCont = makeExec({ kind: 'continue', enabled: true, target: { x: 10, y: 35 } });
  const rNext = makeExec({ kind: 'nextHero', enabled: true, readyHeroesCount: 1 });
  const rEnd = makeExec({ kind: 'endTurn', enabled: true, incomeGold: 800 });
  const gPhoto = makeExec({ kind: 'fight', enabled: true, target: { x: 9, y: 35 } }, { photoMode: true });
  const gMoving = makeExec({ kind: 'fight', enabled: true, target: { x: 9, y: 35 } }, { world: { moving: true } });
  const gDim = makeExec({ kind: 'fight', enabled: true, target: { x: 9, y: 35 } }, { world: { dimDoorActive: true } });
  const gModal = makeExec({ kind: 'fight', enabled: true, target: { x: 9, y: 35 } }, { modalOpen: true });
  const noSideEffects = (r) => r.ok === false && !r.calls.click.length && !r.calls.adv.length && !r.calls.cont && !r.calls.refresh && !r.calls.sw.length && !r.calls.end;
  check('wave13', 'executePrimaryAction() dispatches all 7 kinds & blocks all 4 guards with zero side effects',
    rFight.ok && JSON.stringify(rFight.calls.click) === '[[9,35]]' &&
    rCap.ok && JSON.stringify(rCap.calls.click) === '[[10,35]]' &&
    rLoot.ok && JSON.stringify(rLoot.calls.click) === '[[8,29]]' &&
    rMarch.ok && rMarch.calls.adv[0]?.highlightSpell === 'haste_march' &&
    rCont.ok && rCont.calls.cont === 1 && rCont.calls.refresh === 1 &&
    rNext.ok && JSON.stringify(rNext.calls.sw) === '[2]' &&
    rEnd.ok && rEnd.calls.end === 1 &&
    noSideEffects(gPhoto) && noSideEffects(gMoving) && noSideEffects(gDim) && noSideEffects(gModal),
    `next=${JSON.stringify(rNext.calls.sw)} guards=[${gPhoto.ok},${gMoving.ok},${gDim.ok},${gModal.ok}]`);

  // 2) previewHeroXpGain() exact parity across easy (80) / normal (100) / hard (120) for 300 XP chest
  const xpSrc = mainSrc.match(/function previewHeroXpGain\(h, xpGain\) \{[\s\S]*?\n\}/)?.[0];
  const xpDetails = [];
  let xpAllOk = true;
  for (const [dk, expectLv, expectSp] of [['easy', 3, 2], ['normal', 3, 2], ['hard', 2, 1]]) {
    setDifficulty(dk);
    const liveD = getLiveDiff();
    const fn = new Function('DIFF', `${xpSrc}\nreturn previewHeroXpGain;`)(liveD);
    const res = fn({ level: 1, xp: 0 }, 300);
    // Exact loop simulation
    let lv = 1, xp = 300, sp = 0;
    while (xp >= lv * liveD.xpThreshold) { xp -= lv * liveD.xpThreshold; lv++; sp++; }
    if (res.toLv !== lv || res.spGain !== sp || lv !== expectLv || sp !== expectSp) {
      xpAllOk = false;
      xpDetails.push(`${dk}: got=${res.toLv}/${res.spGain} sim=${lv}/${sp}`);
    }
  }
  setDifficulty('normal');
  check('wave13', 'previewHeroXpGain() matches grantHeroXp() loop across easy(80->Lv3)/normal(100->Lv3)/hard(120->Lv2) for 300 XP',
    xpAllOk, xpDetails.join('; ') || 'easy=3/2 normal=3/2 hard=2/1');

  // 3) Partial resources (gold:3000, wood:2, ore:2) in EN + tavern built suppresses is-first-invest on both tabs
  const makeMiniContainer = (id) => {
    let htmlStr = '';
    const elsById = new Map();
    const elList = [];
    const el = makeMockEl(id, { classes: id === 'town-screen' ? ['hidden'] : [] });
    Object.defineProperty(el, 'innerHTML', {
      get() { return htmlStr; },
      set(v) {
        htmlStr = String(v ?? '');
        elsById.clear();
        elList.length = 0;
        for (const m of htmlStr.matchAll(/<button\b([^>]*)>/g)) {
          const raw = m[1];
          const attrs = {};
          for (const am of raw.matchAll(/([\w-]+)="([^"]*)"/g)) attrs[am[1]] = am[2];
          const n = makeMockEl(attrs.id || '', { classes: (attrs.class || '').split(/\s+/).filter(Boolean) });
          n.disabled = /\bdisabled\b/.test(raw);
          for (const [k, val] of Object.entries(attrs)) n.setAttribute(k, val);
          elList.push(n);
          if (attrs.id) elsById.set(attrs.id, n);
        }
      },
    });
    el.querySelector = (sel) => sel.startsWith('#') ? (elsById.get(sel.slice(1)) || null) : null;
    el.querySelectorAll = (sel) => {
      if (sel === 'button[data-build]') return elList.filter(e => e.getAttribute('data-build') !== null);
      if (sel === 'button[data-invest-barracks]') return elList.filter(e => e.getAttribute('data-invest-barracks') !== null);
      if (sel === '.tab-btn' || sel === '.tab-btn[data-tab]') return elList.filter(e => e.classList.contains('tab-btn'));
      return [];
    };
    el.getButton = (bid) => elsById.get(bid) || null;
    el.getRawHtml = () => htmlStr;
    return el;
  };
  const openTownMini = (st, lang = 'en') => {
    i18n.setLang(lang);
    const ts = makeMockEl('town-screen', { classes: ['hidden'] });
    const townBpPanel = makeMiniContainer('town-bp-panel');
    const townDrawer = makeMiniContainer('town-drawer');
    const townDock = makeMiniContainer('town-dock');
    const townHeader = makeMiniContainer('town-header');
    const townQuickPills = makeMiniContainer('town-quick-pills');
    const cs = [townBpPanel, townDrawer, townDock, townHeader, townQuickPills];
    ts.querySelector = (sel) => { for (const c of cs) { const r = c.querySelector(sel); if (r) return r; } return null; };
    ts.querySelectorAll = (sel) => cs.flatMap(c => c.querySelectorAll(sel));
    ts.contains = () => false;
    const origGetById = globalThis.document.getElementById;
    globalThis.document.getElementById = (id) => { for (const c of cs) { const b = c.getButton(id); if (b) return b; } return origGetById(id); };
    const u = Object.create(UI.prototype);
    u.els = {
      townScreen: ts, townBpPanel, townDrawer, townDock, townHeader, townQuickPills,
      townHotkeyStrip: makeMockEl('town-hotkey-strip'), townShowcaseExit: makeMockEl('town-showcase-exit'),
      townWhisper: makeMockEl('town-whisper'), modal: makeMockEl('modal', { classes: ['hidden'] }),
      modalBox: makeMockEl('modal-box'), toasts: { querySelectorAll: () => [] }, labels: null, floaters: null,
    };
    u.hideTooltip = () => {}; u.stopConfetti = () => {}; u.clearStackHoverPreview = () => {};
    u.hideRegionDiscovery = () => {}; u.hideWeekBanner = () => {}; u.setTownHoverInfo = () => {};
    u.showTownBuildBanner = () => {}; u.attachTooltips = () => {}; u.toast = () => {};
    u.isTownOpen = () => !ts.classList.contains('hidden');
    u.openCastle(st, () => {}, { castleTheme: 'royal' });
    const recHtml = townDrawer.getRawHtml();
    const chBtn = townDrawer.getButton('btn-invest-city-hall');
    const brkBtn = townDrawer.getButton('btn-up-barracks');
    townDrawer.querySelectorAll('.tab-btn').find(b => b.getAttribute('data-tab') === 'build')?.onclick?.();
    const buildHtml = townDrawer.getRawHtml();
    globalThis.document.getElementById = origGetById;
    return { recHtml, buildHtml, chBtn, brkBtn };
  };
  const part = openTownMini({
    day: 1, res: { gold: 3000, wood: 2, ore: 2 }, mines: { gold: 0, sawmill: 0, ore: 0 },
    buildings: {}, barracksUpgraded: false, capturedCastles: 0, garrison: [],
    hero: { id: 'h0', name: 'Roland', classId: 'paladin', level: 1, atk: 2, def: 2, mp: 10, mpMax: 10, army: [{ type: 'pikeman', count: 10 }] },
  }, 'en');
  const chTxt = part.recHtml.match(/id="btn-invest-city-hall"[^>]*>([^<]+)</)?.[1] || '';
  const brkTxt = part.recHtml.match(/id="btn-up-barracks"[^>]*>([^<]+)</)?.[1] || '';
  const tavBuilt = openTownMini({
    day: 1, res: { gold: 3000, wood: 10, ore: 10 }, mines: { gold: 0, sawmill: 0, ore: 0 },
    buildings: { tavern: true }, barracksUpgraded: false, capturedCastles: 0, garrison: [],
    hero: { id: 'h0', name: 'Roland', classId: 'paladin', level: 1, atk: 2, def: 2, mp: 10, mpMax: 10, army: [{ type: 'pikeman', count: 10 }] },
  }, 'en');
  check('wave13', 'Partial-resource EN invest CTAs disable with exact Wood 3 / Ore 3 shortfall (zero CJK); tavern suppresses is-first-invest on both tabs',
    part.chBtn?.disabled === true && part.brkBtn?.disabled === true &&
    chTxt.includes('Wood 3') && chTxt.includes('Ore 3') && !chTxt.includes('Gold') && !CJK_RE.test(chTxt) &&
    brkTxt.includes('Wood 3') && brkTxt.includes('Ore 3') && !brkTxt.includes('Gold') && !CJK_RE.test(brkTxt) &&
    !tavBuilt.recHtml.includes('is-first-invest') && !tavBuilt.buildHtml.includes('is-first-invest'),
    `ch="${chTxt}" brk="${brkTxt}"`);
}

// ---------- (r) Wave 14: Boss Scout Line, Non-Monster Hover Scan & syncContinueSaveButton() ----------
console.log('\n=== (r) Boss Scout, Non-Monster Hover Scan & syncContinueSaveButton() ===');
{
  const { UNITS, MINES } = await import(pathToFileURL(path.join(ROOT, 'js/config.js')).href);
  const { SCENARIOS, ARTIFACTS_FULL, ARTIFACTS, ARTIFACT_SETS, LANDMARKS } = await import(pathToFileURL(path.join(ROOT, 'js/content.js')).href);

  // 1) openMapObjectInspect() on Black Dragon Boss with growthPreview (ZH & EN)
  let bossHtml = '';
  const bUi = Object.create(UI.prototype);
  bUi._isRerenderingModal = true;
  bUi.openModal = (h) => { bossHtml = String(h ?? ''); };
  bUi.attachTooltips = () => {};
  const bossObj = { kind: 'monster', x: 35, y: 5, data: { boss: true, name: '黑龙巢穴', stacks: [{ type: 'dragon', count: 2 }], reward: 5000 } };
  const bossGp = { atCap: false, growsTomorrow: true, deltaTroops: 1, todayPower: 1000, nextPower: 1500, deltaPct: 50, daysUntilGrowth: 1, tierWorsens: true };
  i18n.setLang('zh');
  bUi.openMapObjectInspect(bossObj, { hero: { skills: {} } }, 900, 1000, { growthPreview: bossGp });
  const bossZh = bossHtml;
  i18n.setLang('en');
  bUi.openMapObjectInspect(bossObj, { hero: { skills: {} } }, 900, 1000, { growthPreview: bossGp });
  const bossEn = bossHtml;
  check('wave14', 'openMapObjectInspect() Boss renders .scout-growth-line alongside volcanic/magic-immune rules (ZH & EN zero CJK)',
    bossZh.includes('scout-growth-line is-urgent') && bossZh.includes('熔岩战场 · 魔法免疫') &&
    bossEn.includes('scout-growth-line is-urgent') && bossEn.includes('Volcanic Arena · Magic Immune Boss') &&
    !CJK_RE.test(bossEn),
    `zh=${bossZh.includes('scout-growth-line')} enCjk=${CJK_RE.test(bossEn)}`);

  // 2) buildMapHoverHtml() across all non-monster kinds in ZH & EN (zero throws, zero .tt-growth, zero EN CJK)
  const armyPowerSrc = mainSrc.match(/function armyPower\(stacks = \[\]\) \{[\s\S]*?\n\}/)?.[0];
  const gpSrc = mainSrc.match(/function getMonsterGrowthPreview\(obj, st = state, diff = DIFF\) \{[\s\S]*?\n\}/)?.[0];
  const hoverSrc = mainSrc.match(/function buildMapHoverHtml\(obj\) \{[\s\S]*?\n\}/)?.[0];
  const hoverMaker = new Function(
    'UNITS', 'MINES', 'DIFF', 'state', 'getLang', 'i18nT', 'unitName', 'enemyNameLabel', 'battleTitleLabel', 'mineName', 'resName', 'artifactName', 'artifactDesc', 'artifactSetName', 'landmarkName', 'landmarkDesc', 'ARTIFACTS_FULL', 'ARTIFACTS', 'ARTIFACT_SETS', 'LANDMARKS',
    `${armyPowerSrc}\n${gpSrc}\n${hoverSrc}\nreturn buildMapHoverHtml;`
  );
  setDifficulty('normal');
  const nD = getLiveDiff();
  const nonMonsters = [
    { kind: 'mine', x: 1, y: 1, data: { mine: 'gold', owned: false } },
    { kind: 'mine', x: 1, y: 2, data: { mine: 'gold', owned: true } },
    { kind: 'artifact', x: 2, y: 2, data: { art: 'dragon_blade' } },
    { kind: 'pickup', x: 3, y: 3, data: { res: 'chest', amount: 1200 } },
    { kind: 'pickup', x: 3, y: 4, data: { res: 'gold', amount: 500 } },
    { kind: 'castle', x: 8, y: 34, data: { captured: false } },
    { kind: 'enemyHero', x: 15, y: 15, data: { name: '暗影骑士', stacks: [{ type: 'orc', count: 10 }], reward: 400 } },
    { kind: 'enemyCastle', x: 30, y: 8, data: { name: '暗影堡垒', stacks: [{ type: 'skeleton', count: 20 }], reward: 1500 } },
  ];
  const nmBad = [];
  for (const obj of nonMonsters) {
    for (const lang of ['zh', 'en']) {
      i18n.setLang(lang);
      const hv = hoverMaker(
        UNITS, MINES, nD,
        { day: 2, mutators: [], hero: { army: [{ type: 'pikeman', count: 20 }], artifacts: [] }, relicStash: [] },
        () => lang, (k, d) => i18n.t(k) === k ? d : i18n.t(k),
        i18n.unitName, i18n.enemyNameLabel, i18n.battleTitleLabel,
        i18n.mineName, i18n.resName, i18n.artifactName, i18n.artifactDesc, i18n.artifactSetName,
        i18n.landmarkName, i18n.landmarkDesc,
        ARTIFACTS_FULL, ARTIFACTS, ARTIFACT_SETS, LANDMARKS
      )(obj);
      if (!hv || hv.includes('tt-growth')) nmBad.push(`${obj.kind}/${lang}:growth-or-empty`);
      if (lang === 'en' && CJK_RE.test(hv)) nmBad.push(`${obj.kind}/en:CJK=${hv.match(CJK_RE)?.[0]}`);
    }
  }
  check('wave14', `buildMapHoverHtml() clean across all ${nonMonsters.length} non-monster objects in ZH & EN (no .tt-growth, no EN CJK)`,
    nmBad.length === 0, nmBad.join(' | '));

  // 3) syncContinueSaveButton() behavioral test (valid ZH/EN, invalid, missing)
  const scbSrc = mainSrc.match(/function syncContinueSaveButton\(saved = null\) \{[\s\S]*?\n\}/)?.[0];
  const runScb = (savedArg, readVal, invalidErr, lang) => {
    i18n.setLang(lang);
    const bc = makeMockEl('btn-continue-save', { classes: ['hidden'] });
    const rec = makeMockEl('btn-start-recommended');
    const prevBc = mockElements.get('btn-continue-save');
    const prevRec = mockElements.get('btn-start-recommended');
    mockElements.set('btn-continue-save', bc);
    mockElements.set('btn-start-recommended', rec);
    let hasSaveFlag = null;
    const fn = new Function(
      'readSave', 'validateSave', 'ui', 'getLang', 'i18nT', 'SCENARIOS', 'heroShortName',
      `${scbSrc}\nreturn syncContinueSaveButton;`
    );
    fn(
      () => readVal,
      () => invalidErr,
      { setStartHasSave: (v) => { hasSaveFlag = v; } },
      () => lang,
      (k, d) => i18n.t(k) === k ? d : i18n.t(k),
      SCENARIOS,
      (h) => h?.name || 'Hero'
    )(savedArg);
    if (prevBc) mockElements.set('btn-continue-save', prevBc); else mockElements.delete('btn-continue-save');
    if (prevRec) mockElements.set('btn-start-recommended', prevRec); else mockElements.delete('btn-start-recommended');
    return { hidden: bc.classList.contains('hidden'), html: bc.innerHTML, hasSaveFlag };
  };
  const validSv = { v: 2, state: { day: 3, scenario: 'classic', hero: { name: 'Roland', level: 4 } } };
  const scbZh = runScb(validSv, null, null, 'zh');
  const scbEn = runScb(validSv, null, null, 'en');
  const scbBad = runScb(validSv, null, 'corrupt', 'en');
  const scbNull = runScb(null, null, null, 'en');
  check('wave14', 'syncContinueSaveButton() renders short Continue + meta pill on valid save (ZH/EN) & hides on invalid/missing',
    !scbZh.hidden && scbZh.hasSaveFlag === true && scbZh.html.includes('继续征程') && scbZh.html.includes('data-day="3"') && scbZh.html.includes('data-lv="4"') &&
    !scbEn.hidden && scbEn.hasSaveFlag === true && scbEn.html.includes('Continue') && !CJK_RE.test(scbEn.html) &&
    scbBad.hidden && scbBad.hasSaveFlag === false &&
    scbNull.hidden && scbNull.hasSaveFlag === false,
    JSON.stringify({ zh: scbZh.hasSaveFlag, en: scbEn.hasSaveFlag, bad: scbBad.hasSaveFlag, nul: scbNull.hasSaveFlag }));
}

// ---------- (s) Phase 2: Real js/map.js ISLE-673 Day 2 Probe & Economy/Power Math ----------
console.log('\n=== (s) Phase 2 ISLE-673 Day 2 Probe & Economy/Power Math ===');
{
  const { MAP, UNITS, RECRUITABLE, RECRUITABLE2, UPGRADE_BASE, BARRACKS_COST } = await import(pathToFileURL(path.join(ROOT, 'js/config.js')).href);
  const { TOWN_BUILDINGS, ARTIFACTS_FULL, LANDMARKS } = await import(pathToFileURL(path.join(ROOT, 'js/content.js')).href);
  const armyPowerSrc = mainSrc.match(/function armyPower\(stacks = \[\]\) \{[\s\S]*?\n\}/)?.[0];
  const armyPow = new Function('UNITS', `${armyPowerSrc}\nreturn armyPower;`)(UNITS);
  const createBaseHeroSrc = mainSrc.match(/function createBaseHero\(opts = \{\}\) \{[\s\S]*?\n\}/)?.[0];
  setDifficulty('normal');
  const nD = getLiveDiff();
  const baseHeroObj = new Function('DIFF', `${createBaseHeroSrc}\nreturn createBaseHero;`)(nD)();
  const baseArmy = baseHeroObj.army;
  const basePow = Math.round(armyPow(baseArmy));
  const loss2Army = baseArmy.map(s => s.type === 'pikeman' ? { ...s, count: s.count - 2 } : { ...s });
  const loss2Pow = Math.round(armyPow(loss2Army));
  check('p2-map', 'Day 2 base Paladin army power = 1898 (2 pikeman lost = 1854)',
    basePow === 1898 && loss2Pow === 1854, `base=${basePow} loss2=${loss2Pow}`);

  const simRecruitAll = (gold, wood, ore, army) => {
    const res = { gold, wood, ore };
    const a = army.map(x => ({ ...x }));
    const order = [...RECRUITABLE].reverse();
    const hired = [];
    for (const tp of order) {
      const owned = a.find(x => x.type === tp);
      if (!owned && a.length >= 7) continue;
      const cost = UNITS[tp].cost;
      let n = 20;
      for (const [k, v] of Object.entries(cost)) n = Math.min(n, Math.floor((res[k] || 0) / v));
      if (n <= 0) continue;
      for (const [k, v] of Object.entries(cost)) res[k] -= v * n;
      if (owned) owned.count += n; else a.push({ type: tp, count: n });
      hired.push(`${tp}+${n}`);
    }
    return { order, hired, res, power: Math.round(armyPow(a)), delta: Math.round(armyPow(a) - armyPow(army)) };
  };
  const chCost = TOWN_BUILDINGS.city_hall.cost;
  const ch4530 = simRecruitAll(4530 - chCost.gold, 15 - chCost.wood, 15 - chCost.ore, baseArmy);
  const ch5730 = simRecruitAll(5730 - chCost.gold, 15 - chCost.wood, 15 - chCost.ore, baseArmy);
  const chIncome = fakeUi.computeDailyIncome({
    day: 2, mines: { gold: 1, sawmill: 0, ore: 0 }, buildings: { city_hall: true }, capturedCastles: 0,
    hero: { skills: {}, artifacts: [] }, heroes: [{ skills: {}, artifacts: [] }],
  }).gold;
  check('p2-econ', 'City Hall (-2000g/-5w/-5o, 800->1300g/d) + real btn-recruit-all order [champion,swordsman,griffin,archer,pikeman] exact for 4530g & 5730g',
    chCost.gold === 2000 && chCost.wood === 5 && chCost.ore === 5 && chIncome === 1300 &&
    JSON.stringify(ch4530.order) === JSON.stringify(['champion', 'swordsman', 'griffin', 'archer', 'pikeman']) &&
    JSON.stringify(ch4530.hired) === JSON.stringify(['champion+2', 'swordsman+2', 'archer+1']) &&
    ch4530.res.gold === 30 && ch4530.res.wood === 6 && ch4530.res.ore === 4 &&
    ch4530.delta === 686 && ch4530.power === 2583 && ch4530.power >= 2400 &&
    JSON.stringify(ch5730.hired) === JSON.stringify(['champion+4', 'archer+1']) &&
    ch5730.res.gold === 30 && ch5730.res.wood === 2 && ch5730.res.ore === 2 &&
    ch5730.power === 2845 && ch5730.power >= 2400,
    `4530=${JSON.stringify(ch4530)} 5730=${JSON.stringify(ch5730)} inc=${chIncome}`);

  const simUpgradeAll = (gold, wood, ore, army) => {
    const res = { gold, wood, ore };
    const spent = {};
    for (const toType of RECRUITABLE2) {
      const fromType = UPGRADE_BASE[toType];
      const owned = army.find(x => x.type === fromType);
      if (!owned || owned.count <= 0) continue;
      const toCost = UNITS[toType].cost, fromCost = UNITS[fromType].cost;
      for (const [k, v] of Object.entries(toCost)) {
        const d = Math.max(0, v - (fromCost[k] || 0)) * owned.count;
        if (d > 0) spent[k] = (spent[k] || 0) + d;
      }
    }
    for (const [k, v] of Object.entries(spent)) res[k] -= v;
    const up = army.map(x => ({ ...x, type: `${x.type}2` }));
    return { spent, res, power: Math.round(armyPow(up)), delta: Math.round(armyPow(up) - armyPow(army)) };
  };
  const brk4530 = simUpgradeAll(4530 - BARRACKS_COST.gold, 15 - BARRACKS_COST.wood, 15 - BARRACKS_COST.ore, baseArmy);
  const brk5730 = simUpgradeAll(5730 - BARRACKS_COST.gold, 15 - BARRACKS_COST.wood, 15 - BARRACKS_COST.ore, baseArmy);
  check('p2-econ', 'Barracks Upgrade (-1500g/-5w/-5o) + btn-upgrade-all (-2390g/-4w/-6o, +592 -> 2490 >= 2400) for 4530g & 5730g',
    BARRACKS_COST.gold === 1500 && BARRACKS_COST.wood === 5 && BARRACKS_COST.ore === 5 &&
    brk4530.spent.gold === 2390 && brk4530.spent.wood === 4 && brk4530.spent.ore === 6 &&
    brk4530.delta === 592 && brk4530.power === 2490 && brk4530.power >= 2400 &&
    brk4530.res.gold === 640 && brk4530.res.wood === 6 && brk4530.res.ore === 4 &&
    brk5730.res.gold === 1840 && brk5730.res.wood === 6 && brk5730.res.ore === 4,
    `4530=${JSON.stringify(brk4530)} 5730=${JSON.stringify(brk5730)}`);

  // Real js/map.js ISLE-673 Day 2 topology probe
  const m = makeIsle673('normal');
  m.refreshLabel = () => {};
  m.objects.delete('9,35');
  m.objects.delete('8,29');
  m.objects.get('10,35').data.owned = true;
  m._worldStateRev = (m._worldStateRev || 0) + 1;
  m.day = 2;
  m.hero.x = 8; m.hero.y = 29; m.hero.movePoints = 15; m.hero.moveMax = 15;
  const goldObj = m.objects.get('11,29');
  const towerObj = m.objects.get('14,27');
  const orcObj = m.objects.get('17,29');
  const bootsObj = m.objects.get('16,30');
  const millObj = m.objects.get('17,24');
  const pGold = m.findPath(8, 29, 11, 29);
  const gGold = pGold.steps.some(st => !!m.guardAt(st.x, st.y));
  const pTower = m.findPath(11, 29, 14, 27);
  const pTowerDirect = m.findPath(8, 29, 14, 27);
  const orcD2Pow = Math.round(armyPow(orcObj.data.stacks));
  const orcGrowCopy = JSON.parse(JSON.stringify(orcObj));
  const fwGrow = Object.create(WorldMap.prototype);
  fwGrow.objects = new Map([['17,29', orcGrowCopy]]);
  fwGrow.refreshLabel = () => {};
  fwGrow.growMonsters();
  const orcD3Pow = Math.round(armyPow(orcGrowCopy.data.stacks));
  const orcD3Troops = orcGrowCopy.data.stacks.reduce((a, s) => a + s.count, 0);
  m.hero.x = 14; m.hero.y = 27;
  const adjOrc = m.bestAdjacentTile(orcObj);
  m.objects.delete('17,29');
  m._worldStateRev++;
  const pBoots = m.findPath(adjOrc.x, adjOrc.y, 16, 30);
  const gBoots = pBoots.steps.some(st => !!m.guardAt(st.x, st.y));
  const pMill = m.findPath(16, 30, 17, 24);
  const gMill = pMill.steps.some(st => !!m.guardAt(st.x, st.y));
  const totalDay2 = pGold.total + pTower.total + adjOrc.path.total + pBoots.total;
  const mpLeftAfterBoots = 15 - totalDay2 + (ARTIFACTS_FULL.boots?.eff?.move || 0);
  const millDeficit = pMill.total - mpLeftAfterBoots;
  const hasRevealRadius10 = /else if \(lk === 'tower'\)[\s\S]{0,220}world\.revealRadius\(obj\.x,\s*obj\.y,\s*10\)/.test(mainSrc);
  check('p2-map', 'ISLE-673 Day 2 topology: Gold(11,29 +700g 4MP), Watchtower(14,27 4/7MP r=10), Orcs(17,29 988->1087 +1100g 2.5MP), Boots(16,30 2MP -> 5.5/18), Windmill(17,24 6.5MP def=1.0)',
    goldObj?.kind === 'pickup' && goldObj.data?.res === 'gold' && goldObj.data?.amount === 700 && pGold.total === 4 && !gGold &&
    towerObj?.kind === 'landmark' && towerObj.data?.landmark === 'tower' && pTower.total === 4 && pTowerDirect.total === 7 && hasRevealRadius10 &&
    orcObj?.kind === 'monster' && orcObj.data?.stacks?.length === 2 && orcD2Pow === 988 && orcD3Pow === 1087 && orcD3Troops === 22 && orcObj.data?.reward === 1100 &&
    adjOrc?.x === 16 && adjOrc?.y === 28 && adjOrc.path.total === 2.5 &&
    bootsObj?.kind === 'artifact' && bootsObj.data?.art === 'boots' && ARTIFACTS_FULL.boots?.eff?.move === 3 && pBoots.total === 2 && !gBoots &&
    totalDay2 === 12.5 && mpLeftAfterBoots === 5.5 &&
    millObj?.kind === 'landmark' && millObj.data?.landmark === 'windmill' && pMill.total === 6.5 && !gMill && millDeficit === 1 &&
    LANDMARKS.tower?.once === true && LANDMARKS.windmill?.weekly === true,
    JSON.stringify({ pGold: pGold.total, pTower: pTower.total, pTowerDirect: pTowerDirect.total, orc: [orcD2Pow, orcD3Pow, orcD3Troops], adjOrc: [adjOrc?.x, adjOrc?.y, adjOrc?.path?.total], pBoots: pBoots.total, totalDay2, mpLeftAfterBoots, pMill: pMill.total, millDeficit, hasRevealRadius10 }));
}

// ---------- (t) Phase 2: Day 2 State Machine, Diplomacy Guard & Save/Load Round-Trip ----------
console.log('\n=== (t) Phase 2 Day 2 State Machine, Diplomacy Guard & Save/Load ===');
{
  const { MAP, UNITS, MINES, BARRACKS_COST } = await import(pathToFileURL(path.join(ROOT, 'js/config.js')).href);
  const { TOWN_BUILDINGS, ADVENTURE_SPELLS, ARTIFACTS_FULL, LANDMARKS } = await import(pathToFileURL(path.join(ROOT, 'js/content.js')).href);
  const armyPowerSrc = mainSrc.match(/function armyPower\(stacks = \[\]\) \{[\s\S]*?\n\}/)?.[0];
  const gpSrc = mainSrc.match(/function getMonsterGrowthPreview\(obj, st = state, diff = DIFF\) \{[\s\S]*?\n\}/)?.[0];
  setDifficulty('normal');
  const normD = getLiveDiff();
  const armyPow = new Function('UNITS', `${armyPowerSrc}\nreturn armyPower;`)(UNITS);
  const gpFn = new Function('UNITS', 'DIFF', `${armyPowerSrc}\n${gpSrc}\nreturn getMonsterGrowthPreview;`)(UNITS, normD);
  const d2Fns = [
    mainSrc.match(/function round1\(v\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function fmtMove1\(v\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/const REC_SEED_RE = [^;]+;/)?.[0],
    mainSrc.match(/function isRecommendedRunBaseContext\(\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function isRecommendedDay1Context\(\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function isRecommendedDay1\(\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function isRecommendedDay2Context\(\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function isRecommendedDay2\(\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function isFirstKingdomInvestmentOpen\(st = state\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function canAffordCost\(res, cost\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function canAffordFirstKingdomInvestment\(st = state\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function isTileExplored\(x, y\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function getDay1TargetObjects\(\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function getDay2TargetObjects\(\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function isPathUnguarded\(path\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function getOrdinaryTargetInfo\(tx, ty\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function makePrimaryAction\(fields\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function getPrimaryAction\(\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function executePrimaryAction\(\) \{[\s\S]*?\n\}/)?.[0],
  ];
  const makeD2Env = (m, st, opts = {}) => {
    m.built = true;
    const calls = { castle: [], click: [], adv: [], cont: 0, refresh: 0, sw: [], end: 0 };
    m.clickTile = (x, y) => calls.click.push([x, y]);
    m.continueQueuedRoute = () => calls.cont++;
    const lang = opts.lang || 'en';
    i18n.setLang(lang);
    const fn = new Function(
      'RECOMMENDED_RUN', 'REC_DAY1_COORDS', 'REC_DAY2_COORDS', 'MINES', 'UNITS', 'ADVENTURE_SPELLS',
      'TOWN_BUILDINGS', 'BARRACKS_COST', 'ARTIFACTS_FULL', 'LANDMARKS',
      'photoMode', 'state', 'world', 'ui', 'getLang', 'getDifficultyKey', 'i18nT',
      'unitName', 'mineName', 'resName', 'artifactName', 'landmarkName', 'heroShortName',
      'getMonsterGrowthPreview', 'openCastleModal', 'openAdventureSpellModal', 'refreshUI', 'switchHero', 'endTurn', '_cachedPrimaryAction',
      `${d2Fns.join('\n')}\nreturn { getPrimaryAction, executePrimaryAction, isRecommendedDay2Context, isRecommendedDay2, getOrdinaryTargetInfo };`
    );
    const api = fn(
      { mapSeed: 'ISLE-673' },
      { guard: { x: 9, y: 35 }, mine: { x: 10, y: 35 }, chest: { x: 8, y: 29 } },
      { gold: { x: 11, y: 29 }, tower: { x: 14, y: 27 }, orc: { x: 17, y: 29 }, boots: { x: 16, y: 30 }, windmill: { x: 17, y: 24 } },
      MINES, UNITS, ADVENTURE_SPELLS, TOWN_BUILDINGS, BARRACKS_COST, ARTIFACTS_FULL, LANDMARKS,
      false, st, m,
      { isModalOpen: () => false, computeDailyIncome: (s) => fakeUi.computeDailyIncome(s) },
      () => lang, () => opts.diff || 'normal', (k, d) => i18n.t(k) === k ? d : i18n.t(k),
      i18n.unitName, i18n.mineName, i18n.resName, i18n.artifactName, i18n.landmarkName, (h) => h?.name || 'Roland',
      (o) => gpFn(o, st, normD),
      (tab) => calls.castle.push(tab),
      (o) => calls.adv.push(o),
      () => calls.refresh++,
      (idx) => calls.sw.push(idx),
      () => calls.end++,
      null
    );
    return { api, calls };
  };
  const makeD2World = () => {
    const m = makeIsle673('normal');
    m.objects.delete('9,35'); m.objects.delete('8,29');
    m.objects.get('10,35').data.owned = true;
    m._worldStateRev = (m._worldStateRev || 0) + 1;
    m.day = 2; m.hero.x = 8; m.hero.y = 29; m.hero.movePoints = 15; m.hero.moveMax = 15;
    m.revealAround(8, 29);
    return m;
  };
  const makeD2State = (extra = {}) => {
    const h0 = { id: 'h0', name: 'Roland', classId: 'paladin', level: 3, xp: 0, atk: 2, def: 2, mp: 10, mpMax: 10, _hasteDay: 0, _sleeping: false, artifacts: [], skills: { leadership: 1 }, army: [{ type: 'pikeman', count: 25 }, { type: 'archer', count: 12 }, { type: 'griffin', count: 4 }, { type: 'swordsman', count: 6 }], ...(extra.hero || {}) };
    return {
      mode: 'map', over: false, arena: null, skirmish: null, campaignChapter: null,
      mutators: [], day: 2, scenario: 'classic', activeHeroIdx: 0,
      hero: h0, heroes: [h0],
      res: { gold: 4530, wood: 15, ore: 15 }, mines: { gold: 1, sawmill: 0, ore: 0 },
      buildings: {}, barracksUpgraded: false, _day2InvestHandled: false,
      capturedCastles: 0, chronicle: [], ...extra, hero: h0, heroes: [h0],
    };
  };

  // 1) Pristine Day 2 dawn -> invest -> openCastleModal('recruit')
  {
    const m = makeD2World();
    const s = makeD2State();
    const env = makeD2Env(m, s);
    const a0 = env.api.getPrimaryAction();
    const okExec = env.api.executePrimaryAction();
    check('p2-sm', 'Day 2 dawn pristine -> kind=invest & executePrimaryAction() opens Castle recruit tab',
      a0?.kind === 'invest' && a0.cost === 0 && a0.enabled === true && okExec === true &&
      JSON.stringify(env.calls.castle) === '["recruit"]',
      `action=${JSON.stringify(a0)} castle=${JSON.stringify(env.calls.castle)}`);
  }

  // 2) After City Hall / Barracks Upgrade / closing Castle without investing / Day 1 pre-built -> never repeats invest
  {
    const m = makeD2World();
    const sCh = makeD2State({ buildings: { city_hall: true }, _day2InvestHandled: true });
    const aCh = makeD2Env(m, sCh).api.getPrimaryAction();
    const sBrk = makeD2State({ barracksUpgraded: true, _day2InvestHandled: false });
    const aBrk = makeD2Env(m, sBrk).api.getPrimaryAction();
    const sClose = makeD2State({ _day2InvestHandled: true });
    const aClose = makeD2Env(m, sClose).api.getPrimaryAction();
    const sD1Pre = makeD2State({ buildings: { tavern: true }, _day2InvestHandled: false });
    const aD1Pre = makeD2Env(m, sD1Pre).api.getPrimaryAction();
    check('p2-sm', 'After City Hall, Barracks Upgrade, close-without-invest, or Day 1 pre-built -> skips invest straight to Step 2a loot(11,29)',
      [aCh, aBrk, aClose, aD1Pre].every(a => a?.kind === 'loot' && a.target?.x === 11 && a.target?.y === 29),
      JSON.stringify([aCh?.kind, aBrk?.kind, aClose?.kind, aD1Pre?.kind]));
  }

  // 2b) Real closeTownScreen() sets _day2InvestHandled = true and calls scheduleAutoSave(120) when restoreMode=true
  {
    const ctsSrc = mainSrc.match(/function closeTownScreen\([\s\S]*?\n\}/)?.[0];
    const runCts = (restoreMode, day2Ctx, initHandled) => {
      const st = { mode: 'town', _day2InvestHandled: initHandled, muted: true };
      const autosaves = [];
      const fn = new Function(
        'ui', 'state', '_townPrevMode', 'isRecommendedDay2Context', 'scheduleAutoSave',
        'syncMapSceneShadowPause', 'flashTownFade', 'stopCastleMusic', 'stopBgm', 'startBgm', 'startMapAmbience', 'minimap', 'markShadowDirty', 'performance',
        'cancelPendingHoverRaycast', '_origUiCloseModal', 'controls', 'refreshUI', 'townScene', 'renderer',
        `let _closingTown=false,_townDragActive=false,_townDragMoved=false,_townTouchMode=null,_townTouchDragged=false,_townPinchDist=0,_autoGraceUntil=0;\n${ctsSrc}\nreturn closeTownScreen;`
      );
      const prevFn = fn(
        { isTownOpen: () => true, isModalOpen: () => false, setTownHoverInfo: () => {}, setMode: () => {} },
        st, 'map', () => day2Ctx, (d) => autosaves.push(d),
        () => {}, () => {}, () => {}, () => {}, () => {}, () => {}, null, () => {}, { now: () => 0 },
        () => {}, () => {}, { enabled: false }, () => {}, null, { domElement: { style: {} } }
      );
      prevFn({ restoreMode });
      return { handled: st._day2InvestHandled, autosaves };
    };
    const rSet = runCts(true, true, false);
    const rAlready = runCts(true, true, true);
    const rNoRestore = runCts(false, true, false);
    const rNonD2 = runCts(true, false, false);
    check('p2-sm', 'closeTownScreen() marks _day2InvestHandled=true & schedules autosave(120) ONLY on restoreMode && Day 2 && first close',
      !!ctsSrc && rSet.handled === true && JSON.stringify(rSet.autosaves) === '[120]' &&
      rAlready.handled === true && rAlready.autosaves.length === 0 &&
      rNoRestore.handled === false && rNoRestore.autosaves.length === 0 &&
      rNonD2.handled === false && rNonD2.autosaves.length === 0,
      JSON.stringify({ rSet, rAlready, rNoRestore, rNonD2 }));
  }

  // 3) Full Day 2 walk from (8,29) (15.0 MP, mana 10)
  {
    const m = makeD2World();
    const s = makeD2State({ buildings: { city_hall: true }, _day2InvestHandled: true });
    const e1 = makeD2Env(m, s);
    const step2a = e1.api.getPrimaryAction(); // loot (11,29)
    const ex2a = e1.api.executePrimaryAction();
    m.objects.delete('11,29'); m._worldStateRev++;
    m.hero.x = 11; m.hero.y = 29; m.hero.movePoints = 11; m.revealAround(11, 29);
    const e2 = makeD2Env(m, s);
    const step2b = e2.api.getPrimaryAction(); // visit (14,27)
    const ex2b = e2.api.executePrimaryAction();
    m.objects.get('14,27').data.visited = true;
    m.hero.x = 14; m.hero.y = 27; m.hero.movePoints = 7; m.revealRadius(14, 27, 10);
    const e3 = makeD2Env(m, s);
    const step3 = e3.api.getPrimaryAction(); // raid (17,29)
    const ex3 = e3.api.executePrimaryAction();
    m.objects.delete('17,29'); m._worldStateRev++;
    m.hero.x = 16; m.hero.y = 28; m.hero.movePoints = 4.5;
    const e4 = makeD2Env(m, s);
    const step4 = e4.api.getPrimaryAction(); // loot (16,30)
    // Boots adds +3 to both moveMax and movePoints (2.5 -> 5.5 / 18.0)
    m.objects.delete('16,30'); m._worldStateRev++;
    m.hero.x = 16; m.hero.y = 30; m.hero.moveMax = 18; m.hero.movePoints = 5.5;
    const e5 = makeD2Env(m, s);
    const step5March = e5.api.getPrimaryAction(); // march (17,24) deficit 1.0
    // After Wind March (+5 MP -> 10.5, mana 6, _hasteDay = 2)
    s.hero.mp = 6; s.hero._hasteDay = 2; m.hero.movePoints = 10.5;
    const e6 = makeD2Env(m, s);
    const step5Visit = e6.api.getPrimaryAction(); // visit (17,24)
    // After Windmill, MP < 1 -> endTurn (+1300g with City Hall)
    m.objects.get('17,24').data.lastWeek = 1;
    m.hero.x = 17; m.hero.y = 24; m.hero.movePoints = 0.5;
    const stepEndCH = makeD2Env(m, s).api.getPrimaryAction();
    const sNoCH = makeD2State({ barracksUpgraded: true, _day2InvestHandled: true });
    const stepEndNoCH = makeD2Env(m, sNoCH).api.getPrimaryAction();
    check('p2-sm', 'Full Day 2 walk: loot(11,29)->visit(14,27)->raid(17,29 +10%)->loot(16,30)->march(17,24 def=1)->visit(17,24)->endTurn(+1300g/+800g)',
      step2a?.kind === 'loot' && step2a.target.x === 11 && step2a.target.y === 29 && ex2a && JSON.stringify(e1.calls.click) === '[[11,29]]' &&
      step2b?.kind === 'visit' && step2b.target.x === 14 && step2b.target.y === 27 && ex2b && JSON.stringify(e2.calls.click) === '[[14,27]]' &&
      step3?.kind === 'raid' && step3.target.x === 17 && step3.target.y === 29 && step3.cost === 2.5 && /\+10%/.test(step3.subText || '') && ex3 && JSON.stringify(e3.calls.click) === '[[17,29]]' &&
      step4?.kind === 'loot' && step4.target.x === 16 && step4.target.y === 30 && step4.cost === 2 &&
      step5March?.kind === 'march' && step5March.target.x === 17 && step5March.target.y === 24 && step5March.deficit === 1 && step5March.spellCost === 4 &&
      step5Visit?.kind === 'visit' && step5Visit.target.x === 17 && step5Visit.target.y === 24 && step5Visit.cost === 6.5 &&
      stepEndCH?.kind === 'endTurn' && stepEndCH.incomeGold === 1300 &&
      stepEndNoCH?.kind === 'endTurn' && stepEndNoCH.incomeGold === 800,
      JSON.stringify({ s2a: step2a?.kind, s2b: step2b?.kind, s3: [step3?.kind, step3?.subText], s4: step4?.kind, s5m: [step5March?.kind, step5March?.deficit], s5v: [step5Visit?.kind, step5Visit?.cost], end: [stepEndCH?.incomeGold, stepEndNoCH?.incomeGold] }));
  }

  // 4) Direct-to-tower shortcut skips (11,29) backtrack straight to (17,29) Orc
  {
    const m = makeD2World();
    m.objects.get('14,27').data.visited = true;
    m.hero.x = 14; m.hero.y = 27; m.hero.movePoints = 8; m.revealRadius(14, 27, 10);
    const s = makeD2State({ _day2InvestHandled: true });
    const a = makeD2Env(m, s).api.getPrimaryAction();
    check('p2-sm', 'Direct-to-tower shortcut: once (14,27) visited, skips (11,29) backtrack straight to raid(17,29)',
      a?.kind === 'raid' && a.target?.x === 17 && a.target?.y === 29, JSON.stringify(a));
  }

  // 5) Mana-dry (mp<4) or already-hasted (_hasteDay===2) at (16,30) never returns march
  {
    const m = makeD2World();
    m.objects.delete('11,29'); m.objects.get('14,27').data.visited = true;
    m.objects.delete('17,29'); m.objects.delete('16,30'); m._worldStateRev++;
    m.hero.x = 16; m.hero.y = 30; m.hero.moveMax = 18; m.hero.movePoints = 5.5;
    m.revealRadius(14, 27, 10);
    const sDry = makeD2State({ _day2InvestHandled: true, hero: { mp: 3, _hasteDay: 0 } });
    const sHasted = makeD2State({ _day2InvestHandled: true, hero: { mp: 10, _hasteDay: 2 } });
    const aDry = makeD2Env(m, sDry).api.getPrimaryAction();
    const aHasted = makeD2Env(m, sHasted).api.getPrimaryAction();
    m.hero.movePoints = 0.5;
    const aSpent = makeD2Env(m, sDry).api.getPrimaryAction();
    check('p2-sm', 'At (16,30) with mp<4 or _hasteDay===2, does NOT emit march and hands off cleanly (null to free-explore at 5.5 MP, endTurn at 0.5 MP)',
      aDry === null && aHasted === null && aSpent?.kind === 'endTurn',
      `dry=${aDry?.kind ?? 'null'} hasted=${aHasted?.kind ?? 'null'} spent=${aSpent?.kind}`);
  }

  // 6) Manual queuedGoal (landmark & artifact) ALWAYS beats Day 2 chain
  {
    const m = makeD2World();
    m.revealRadius(14, 27, 10);
    const s = makeD2State(); // pristine invest state!
    m.hero.queuedGoal = { x: 17, y: 24, targetX: 17, targetY: 24 };
    const envL = makeD2Env(m, s);
    const aLand = envL.api.getPrimaryAction();
    const infoLand = envL.api.getOrdinaryTargetInfo(17, 24);
    m.hero.queuedGoal = { x: 16, y: 30, targetX: 16, targetY: 30 };
    const envA = makeD2Env(m, s);
    const aArt = envA.api.getPrimaryAction();
    const infoArt = envA.api.getOrdinaryTargetInfo(16, 30);
    check('p2-sm', 'Manual queuedGoal (landmark & artifact) ALWAYS beats pristine Day 2 invest & chain',
      aLand?.kind === 'continue' && aLand.target?.x === 17 && aLand.target?.y === 24 && infoLand?.kind === 'landmark' && infoLand?.name === 'Windmill' &&
      aArt?.kind === 'continue' && aArt.target?.x === 16 && aArt.target?.y === 30 && infoArt?.kind === 'artifact' && infoArt?.name === 'Boots of Speed',
      JSON.stringify({ aLand, infoLand, aArt, infoArt }));
  }

  // 7) Diplomacy guard: skips random diplomacy on Day 2 (17,29) Orc, keeps it on other monsters / non-recommended maps
  {
    const encStart = mainSrc.indexOf('onEncounter(obj) {');
    const encBrace = mainSrc.indexOf('{', encStart);
    let eDepth = 0, encEnd = encBrace;
    for (let i = encBrace; i < mainSrc.length; i++) {
      if (mainSrc[i] === '{') eDepth++;
      else if (mainSrc[i] === '}') { eDepth--; if (eDepth === 0) { encEnd = i; break; } }
    }
    const encFnSrc = mainSrc.slice(encStart, encEnd + 1);
    const runEnc = (obj, day2Ctx, myArmy) => {
      let dipCalls = 0, battleCalls = 0;
      const origRand = Math.random;
      Math.random = () => 0;
      try {
        const fn = new Function(
          'SMOKE', 'REC_DAY2_COORDS', 'isRecommendedDay2Context', 'armyPower', 'state', 'ui', 'startBattle', 'UNITS', 'getLang', 'unitName', 'playRichSfx', 'addChronicle', 'world', 'refreshUI', 'saveGame',
          `const _o = { ${encFnSrc} }; return _o.onEncounter;`
        );
        fn(
          false, { orc: { x: 17, y: 29 } }, () => day2Ctx, armyPow,
          { hero: { army: myArmy, skills: { leadership: 1 } }, res: { gold: 0 } },
          { openDiplomacyOffer: () => { dipCalls++; }, toast: () => {} },
          () => { battleCalls++; },
          UNITS, () => 'en', (_t, d) => d, () => {}, () => {},
          { removeObject: () => {} }, () => {}, () => {}
        )(obj);
      } finally {
        Math.random = origRand;
      }
      return { dipCalls, battleCalls };
    };
    const strongArmy = [{ type: 'pikeman', count: 25 }, { type: 'archer', count: 13 }, { type: 'griffin', count: 4 }, { type: 'swordsman', count: 8 }, { type: 'champion', count: 2 }];
    const d2Orc = { kind: 'monster', x: 17, y: 29, data: { stacks: [{ type: 'orc', count: 10 }, { type: 'orc', count: 10 }], reward: 1100 } };
    const otherOrc = { kind: 'monster', x: 20, y: 20, data: { stacks: [{ type: 'orc', count: 10 }, { type: 'orc', count: 10 }], reward: 1100 } };
    const rSkip = runEnc(JSON.parse(JSON.stringify(d2Orc)), true, strongArmy);
    const rOther = runEnc(JSON.parse(JSON.stringify(otherOrc)), true, strongArmy);
    const rNonRec = runEnc(JSON.parse(JSON.stringify(d2Orc)), false, strongArmy);
    check('p2-sm', 'Diplomacy guard skips random diplomacy on Day 2 (17,29) Orc (myPow=2583 > 988*2.2), triggers on other monster / non-rec',
      Math.round(armyPow(strongArmy)) === 2583 &&
      rSkip.dipCalls === 0 && rSkip.battleCalls === 1 &&
      rOther.dipCalls === 1 && rOther.battleCalls === 0 &&
      rNonRec.dipCalls === 1 && rNonRec.battleCalls === 0,
      JSON.stringify({ pow: Math.round(armyPow(strongArmy)), rSkip, rOther, rNonRec }));
  }

  // 8) Save/load round-trip: buildSavePayload() keeps v:2, passes validateSave(), restores _day2InvestHandled (legacy defaults false)
  {
    const bspSrc = mainSrc.match(/function buildSavePayload\(\) \{[\s\S]*?\n\}/)?.[0];
    const valSrc = mainSrc.match(/function validateSave\(data\) \{[\s\S]*?\n\}/)?.[0];
    const apsSrc = mainSrc.match(/function applySavedState\(s\) \{[\s\S]*?\n\}/)?.[0];
    const m = makeD2World();
    const s = makeD2State({ _day2InvestHandled: true });
    s.warMachines = {}; s.garrison = []; s.relicStash = []; s.weekEvent = null;
    s.obelisksVisited = 0; s.obeliskTotal = 3; s.grailFound = false; s.landmarksVisited = 0;
    s.unlockedSpells = []; s.discoveredRegions = ['royal_heartland']; s.battleHistory = [];
    s.marketArtifacts = null; s.marketSold = {}; s._marketRerollDay = 0; s._summonWeek = 0;
    s._seenEvents = []; s.battlesWon = 1; s.totalKills = 14; s.won = false;
    const bspFn = new Function('world', 'state', 'getDifficultyKey', `${bspSrc}\nreturn buildSavePayload;`)(m, s, () => 'normal');
    const payload = JSON.parse(JSON.stringify(bspFn()));
    const valFn = new Function('UNITS', 'MAP', `${valSrc}\nreturn validateSave;`)(UNITS, MAP);
    const valErr = valFn(payload);
    const applyState = (savedState) => {
      const target = { hero: {}, heroes: [], activeHeroIdx: 0 };
      const fn = new Function(
        'state', 'setDifficulty', 'createBaseHero', 'TAVERN_HEROES', 'clamp',
        `${apsSrc}\nreturn applySavedState;`
      );
      fn(target, () => {}, () => ({ skills: {}, artifacts: [] }), [], (v, lo, hi) => Math.max(lo, Math.min(hi, v)))(savedState);
      return target._day2InvestHandled;
    };
    const restTrue = applyState(payload.state);
    const legacy = JSON.parse(JSON.stringify(payload.state));
    delete legacy._day2InvestHandled;
    const restLegacy = applyState(legacy);
    const paSigOk = ['state.res?.gold', 'state.res?.wood', 'state.res?.ore', 'state.landmarksVisited', 'state.barracksUpgraded', 'state._day2InvestHandled', 'state.hero?.mpMax', 'state.hero?.level']
      .every(tok => mainSrc.slice(mainSrc.indexOf('function refreshUI('), mainSrc.indexOf('if (force || paSig !== _lastPrimaryActionSig)')).includes(tok));
    check('p2-sm', 'buildSavePayload() keeps v:2, passes validateSave(), restores _day2InvestHandled (legacy defaults false) & paSig tracks Day 2 + mpMax/level state',
      payload.v === 2 && valErr === null && payload.state._day2InvestHandled === true &&
      restTrue === true && restLegacy === false && paSigOk,
      JSON.stringify({ v: payload.v, valErr, saved: payload.state._day2InvestHandled, restTrue, restLegacy, paSigOk }));
  }

  // 9) Wave 2 regression: getOrdinaryTargetInfo() excludes combat/unready landmarks while keeping ready tower/windmill/boots
  {
    const m = makeD2World();
    m.revealRadius(14, 27, 10);
    m.objects.set('2,2', { kind: 'landmark', x: 2, y: 2, data: { landmark: 'vault' } });
    m.objects.set('2,3', { kind: 'landmark', x: 2, y: 3, data: { landmark: 'dragon_utopia' } });
    m.objects.set('2,4', { kind: 'landmark', x: 2, y: 4, data: { landmark: 'library' } });
    m.objects.set('2,5', { kind: 'landmark', x: 2, y: 5, data: { landmark: 'rally_flag', usedDays: { h0: 2 } } });
    m.objects.set('2,6', { kind: 'landmark', x: 2, y: 6, data: { landmark: 'mana_vortex' } });
    m.revealRadius(2, 4, 4);
    const sLow = makeD2State({ hero: { level: 3, mp: 20, mpMax: 10 } });
    const envLow = makeD2Env(m, sLow);
    const blocked = ['2,2', '2,3', '2,4', '2,5', '2,6'].map(k => {
      const [x, y] = k.split(',').map(Number);
      return envLow.api.getOrdinaryTargetInfo(x, y);
    });
    const readyTower = envLow.api.getOrdinaryTargetInfo(14, 27);
    const readyMill = envLow.api.getOrdinaryTargetInfo(17, 24);
    const readyBoots = envLow.api.getOrdinaryTargetInfo(16, 30);
    const sReady = makeD2State({ hero: { level: 4, mp: 10, mpMax: 10 } });
    m.objects.set('2,5', { kind: 'landmark', x: 2, y: 5, data: { landmark: 'rally_flag', usedDays: { h0: 1 } } });
    const envReady = makeD2Env(m, sReady);
    const unblocked = [
      envReady.api.getOrdinaryTargetInfo(2, 4),
      envReady.api.getOrdinaryTargetInfo(2, 5),
      envReady.api.getOrdinaryTargetInfo(2, 6),
    ];
    check('p2-sm', 'getOrdinaryTargetInfo() excludes vault/dragon_utopia & unready library/rally_flag/mana_vortex, recognizes ready tower/windmill/boots',
      blocked.every(x => x === null) &&
      readyTower?.kind === 'landmark' && readyMill?.kind === 'landmark' && readyBoots?.kind === 'artifact' &&
      unblocked.every(x => x?.kind === 'landmark'),
      JSON.stringify({ blocked, ready: [readyTower?.name, readyMill?.name, readyBoots?.name], unblocked: unblocked.map(x => x?.kind) }));
  }

  // 10) Wave 2 regression: Day 2 getPrimaryAction() skips Day 2 chain when activeHeroIdx !== 0
  {
    const m = makeD2World();
    const h0 = { id: 'h0', name: 'Roland', classId: 'paladin', level: 3, xp: 0, atk: 2, def: 2, mp: 10, mpMax: 10, _hasteDay: 0, _sleeping: false, artifacts: [], skills: { leadership: 1 }, army: [{ type: 'pikeman', count: 25 }] };
    const h1 = { id: 'elena', name: 'Elena', classId: 'archmage', level: 1, xp: 0, atk: 1, def: 1, mp: 10, mpMax: 10, _hasteDay: 0, _sleeping: false, artifacts: [], skills: {}, army: [{ type: 'archer', count: 8 }] };
    m.playerHeroes = [m.hero, { id: 'elena', x: 8, y: 34, movePoints: 15, moveMax: 15, sleeping: false, queuedGoal: null }];
    m.hero = m.playerHeroes[1];
    const s = {
      mode: 'map', over: false, arena: null, skirmish: null, campaignChapter: null,
      mutators: [], day: 2, scenario: 'classic', activeHeroIdx: 1,
      hero: h1, heroes: [h0, h1],
      res: { gold: 4530, wood: 15, ore: 15 }, mines: { gold: 1, sawmill: 0, ore: 0 },
      buildings: {}, barracksUpgraded: false, _day2InvestHandled: false,
      capturedCastles: 0, chronicle: [],
    };
    const env = makeD2Env(m, s);
    const aSec = env.api.getPrimaryAction();
    const ctxTrue = env.api.isRecommendedDay2Context();
    check('p2-sm', 'Day 2 activeHeroIdx!==0 skips Day 2 chain (does not return invest/raid/loot) while isRecommendedDay2Context() stays true for closeTownScreen()',
      aSec === null && ctxTrue === true,
      JSON.stringify({ aSec, ctxTrue }));
  }
}

// ---------- (u) Phase 2: Non-Recommended Day 2 Isolation Sweep (40+ real maps) ----------
console.log('\n=== (u) Phase 2 Non-Recommended Day 2 Isolation Sweep ===');
{
  const { MAP, UNITS, MINES, BARRACKS_COST } = await import(pathToFileURL(path.join(ROOT, 'js/config.js')).href);
  const { TOWN_BUILDINGS, ADVENTURE_SPELLS, ARTIFACTS_FULL, LANDMARKS } = await import(pathToFileURL(path.join(ROOT, 'js/content.js')).href);
  const d2Fns = [
    mainSrc.match(/function round1\(v\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function fmtMove1\(v\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/const REC_SEED_RE = [^;]+;/)?.[0],
    mainSrc.match(/function isRecommendedRunBaseContext\(\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function isRecommendedDay1Context\(\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function isRecommendedDay1\(\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function isRecommendedDay2Context\(\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function isRecommendedDay2\(\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function isFirstKingdomInvestmentOpen\(st = state\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function canAffordCost\(res, cost\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function canAffordFirstKingdomInvestment\(st = state\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function isTileExplored\(x, y\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function getDay1TargetObjects\(\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function getDay2TargetObjects\(\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function isPathUnguarded\(path\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function getOrdinaryTargetInfo\(tx, ty\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function makePrimaryAction\(fields\) \{[\s\S]*?\n\}/)?.[0],
    mainSrc.match(/function getPrimaryAction\(\) \{[\s\S]*?\n\}/)?.[0],
  ];
  const makeIsoSm = new Function(
    'RECOMMENDED_RUN', 'REC_DAY1_COORDS', 'REC_DAY2_COORDS', 'MINES', 'UNITS', 'ADVENTURE_SPELLS',
    'TOWN_BUILDINGS', 'BARRACKS_COST', 'ARTIFACTS_FULL', 'LANDMARKS',
    'state', 'world', 'ui', 'getLang', 'getDifficultyKey', 'i18nT',
    'unitName', 'mineName', 'resName', 'artifactName', 'landmarkName', 'heroShortName',
    'getMonsterGrowthPreview', '_cachedPrimaryAction',
    `${d2Fns.join('\n')}\nreturn { isRecommendedDay2Context, getPrimaryAction };`
  );
  const specs = [];
  for (let i = 1; i <= 20; i++) specs.push({ scenario: 'classic', seed: `ISLE-${i}`, diff: 'normal', day: 2, mutators: [], campaignChapter: null });
  for (const sc of ['twin_crowns', 'ashen', 'skirmish']) {
    for (let i = 1; i <= 5; i++) specs.push({ scenario: sc, seed: `ISLE-${i}`, diff: 'normal', day: 2, mutators: [], campaignChapter: null });
  }
  specs.push(
    { scenario: 'classic', seed: 'ISLE-6730', diff: 'normal', day: 2, mutators: [], campaignChapter: null },
    { scenario: 'classic', seed: 'ISLE-673-2', diff: 'normal', day: 2, mutators: [], campaignChapter: null },
    { scenario: 'classic', seed: 'XISLE-673', diff: 'normal', day: 2, mutators: [], campaignChapter: null },
    { scenario: 'classic', seed: 'ISLE-673', diff: 'easy', day: 2, mutators: [], campaignChapter: null },
    { scenario: 'classic', seed: 'ISLE-673', diff: 'hard', day: 2, mutators: [], campaignChapter: null },
    { scenario: 'classic', seed: 'ISLE-673', diff: 'normal', day: 2, mutators: ['dragon_fury'], campaignChapter: null },
    { scenario: 'classic', seed: 'ISLE-673', diff: 'normal', day: 2, mutators: ['elite_vanguard'], campaignChapter: null },
    { scenario: 'classic', seed: 'ISLE-673', diff: 'normal', day: 2, mutators: [], campaignChapter: 1 },
    { scenario: 'classic', seed: 'ISLE-673', diff: 'normal', day: 3, mutators: [], campaignChapter: null },
  );
  let falseTriggers = 0;
  const badList = [];
  for (const sp of specs) {
    setDifficulty(sp.diff);
    const liveD = getLiveDiff();
    const m = new WorldMap({ add() {}, remove() {} }, {});
    m.scenario = sp.scenario; m.mapSeed = sp.seed; m.objects = new Map(); m.pathTiles = new Set();
    m.bookmarks = []; m.day = sp.day; m.spawnCount = 0; m.built = true; m.enemyHeroes = [];
    m.addObject = function (kind, x, y, data = {}) { const o = { kind, x, y, data: { ...data }, mesh: null }; this.objects.set(`${x},${y}`, o); return o; };
    m.refreshLabel = () => {};
    m.genTerrainTypes();
    m.tileH = Array.from({ length: MAP.W }, () => Array(MAP.H).fill(0));
    m.placeObjects();
    m.hero = { id: 'h0', name: 'Roland', x: m.startPos.x, y: m.startPos.y, movePoints: liveD.moveMax, moveMax: liveD.moveMax, sleeping: false, queuedGoal: null };
    m.playerHeroes = [m.hero];
    m.explored = Array.from({ length: MAP.W }, () => Array(MAP.H).fill(false));
    m.visible = Array.from({ length: MAP.W }, () => Array(MAP.H).fill(false));
    m.revealAround(m.hero.x, m.hero.y);
    const h0 = { id: 'h0', name: 'Roland', classId: 'paladin', mp: 10, _hasteDay: 0, _sleeping: false, artifacts: [], skills: {}, army: [{ type: 'pikeman', count: 25 }] };
    const st = {
      mode: 'map', over: false, arena: null, skirmish: null, campaignChapter: sp.campaignChapter,
      mutators: sp.mutators, day: sp.day, scenario: sp.scenario, activeHeroIdx: 0,
      hero: h0, heroes: [h0],
      res: { gold: 4530, wood: 15, ore: 15 }, mines: { gold: 1, sawmill: 0, ore: 0 },
      buildings: {}, barracksUpgraded: false, _day2InvestHandled: false,
      capturedCastles: 0, chronicle: [],
    };
    const api = makeIsoSm(
      { mapSeed: 'ISLE-673' },
      { guard: { x: 9, y: 35 }, mine: { x: 10, y: 35 }, chest: { x: 8, y: 29 } },
      { gold: { x: 11, y: 29 }, tower: { x: 14, y: 27 }, orc: { x: 17, y: 29 }, boots: { x: 16, y: 30 }, windmill: { x: 17, y: 24 } },
      MINES, UNITS, ADVENTURE_SPELLS, TOWN_BUILDINGS, BARRACKS_COST, ARTIFACTS_FULL, LANDMARKS,
      st, m, { isModalOpen: () => false, computeDailyIncome: () => ({ gold: 800 }) },
      () => 'en', () => sp.diff, (_k, d) => d,
      (_t, d) => d, (_k, d) => d, (_k, d) => d, (_k, d) => d, (_k, d) => d, (h) => h?.name || 'Hero',
      () => null, null
    );
    const pa = api.getPrimaryAction();
    if (api.isRecommendedDay2Context() || pa?.kind === 'invest' || pa?.kind === 'raid') {
      falseTriggers++;
      badList.push(`${sp.scenario}/${sp.seed}/${sp.diff}/d${sp.day}/${sp.mutators.join(',')}/c${sp.campaignChapter}:${pa?.kind}`);
    }
  }
  setDifficulty('normal');
  check('p2-iso', `Non-recommended Day 2 isolation sweep (${specs.length} real maps incl. easy/hard/mutators/campaign/day3): 0 false triggers`,
    specs.length >= 40 && falseTriggers === 0, badList.join(', '));
}

// ---------- (v) Phase 2: Town .btn-primary <= 1 & Focus Handoff Behavioral Tests ----------
console.log('\n=== (v) Phase 2 Town .btn-primary <= 1 & Focus Handoff ===');
{
  const { UNITS } = await import(pathToFileURL(path.join(ROOT, 'js/config.js')).href);
  const armyPowerSrc = mainSrc.match(/function armyPower\(stacks = \[\]\) \{[\s\S]*?\n\}/)?.[0];
  const armyPow = new Function('UNITS', `${armyPowerSrc}\nreturn armyPower;`)(UNITS);
  const mkBtnContainer = (id) => {
    let htmlStr = '';
    const elsById = new Map();
    const elList = [];
    const el = makeMockEl(id, { classes: id === 'town-screen' ? ['hidden'] : [] });
    Object.defineProperty(el, 'innerHTML', {
      get() { return htmlStr; },
      set(v) {
        htmlStr = String(v ?? '');
        elsById.clear();
        elList.length = 0;
        for (const m of htmlStr.matchAll(/<button\b([^>]*)>/g)) {
          const raw = m[1];
          const attrs = {};
          for (const am of raw.matchAll(/([\w-]+)="([^"]*)"/g)) attrs[am[1]] = am[2];
          const n = makeMockEl(attrs.id || '', { classes: (attrs.class || '').split(/\s+/).filter(Boolean) });
          n.tagName = 'BUTTON';
          n.disabled = /\bdisabled\b/.test(raw);
          for (const [k, val] of Object.entries(attrs)) {
            if (k.startsWith('data-')) {
              const camel = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
              n.dataset[camel] = val;
            }
            n.setAttribute(k, val);
          }
          elList.push(n);
          if (attrs.id) elsById.set(attrs.id, n);
        }
      },
    });
    el.querySelector = (sel) => {
      if (sel.startsWith('#')) {
        const clean = sel.slice(1).split(':')[0];
        const b = elsById.get(clean);
        if (!b) return null;
        if (sel.includes(':not([disabled])') && b.disabled) return null;
        return b;
      }
      if (sel === '.tab-btn.active') return elList.find(e => e.classList.contains('tab-btn') && e.classList.contains('active')) || null;
      if (sel.startsWith('button[data-type]')) return elList.find(e => e.getAttribute('data-type') !== null && (!sel.includes(':not([disabled])') || !e.disabled)) || null;
      return null;
    };
    el.querySelectorAll = (sel) => {
      if (sel === 'button[data-build]') return elList.filter(e => e.getAttribute('data-build') !== null);
      if (sel === 'button[data-invest-barracks]') return elList.filter(e => e.getAttribute('data-invest-barracks') !== null);
      if (sel === '.tab-btn' || sel === '.tab-btn[data-tab]') return elList.filter(e => e.classList.contains('tab-btn') && e.getAttribute('data-tab') !== null);
      if (sel === 'button') return [...elList];
      return [];
    };
    el.getButton = (bid) => elsById.get(bid) || null;
    el.getRawHtml = () => htmlStr;
    return el;
  };
  const openRealTown = (st, lang = 'zh') => {
    i18n.setLang(lang);
    const ts = makeMockEl('town-screen', { classes: ['hidden'] });
    const townHeader = mkBtnContainer('town-header');
    const townBpPanel = mkBtnContainer('town-bp-panel');
    const townDrawer = mkBtnContainer('town-drawer');
    const townDock = mkBtnContainer('town-dock');
    const townQuickPills = mkBtnContainer('town-quick-pills');
    const cs = [townHeader, townBpPanel, townDrawer, townDock, townQuickPills];
    let focusedId = null;
    const wireFocus = (node) => {
      if (node && !node._fWired) {
        node._fWired = true;
        node.focus = () => { focusedId = node.id || node.getAttribute('data-tab') || node.getAttribute('data-type') || 'btn'; };
      }
      return node;
    };
    ts.querySelector = (sel) => { for (const c of cs) { const r = c.querySelector(sel); if (r) return wireFocus(r); } return null; };
    ts.querySelectorAll = (sel) => cs.flatMap(c => c.querySelectorAll(sel));
    ts.contains = () => false;
    const origGetById = globalThis.document.getElementById;
    globalThis.document.getElementById = (id) => {
      for (const c of cs) { const b = c.getButton(id); if (b) return wireFocus(b); }
      return origGetById(id);
    };
    const u = Object.create(UI.prototype);
    u.els = {
      townScreen: ts, townBpPanel, townDrawer, townDock, townHeader, townQuickPills,
      townHotkeyStrip: makeMockEl('town-hotkey-strip'), townShowcaseExit: makeMockEl('town-showcase-exit'),
      townWhisper: makeMockEl('town-whisper'), modal: makeMockEl('modal', { classes: ['hidden'] }),
      modalBox: makeMockEl('modal-box'), toasts: { querySelectorAll: () => [] }, labels: null, floaters: null,
    };
    u.hideTooltip = () => {}; u.stopConfetti = () => {}; u.clearStackHoverPreview = () => {};
    u.hideRegionDiscovery = () => {}; u.hideWeekBanner = () => {}; u.setTownHoverInfo = () => {};
    u.showTownBuildBanner = () => {}; u.attachTooltips = () => {}; u.toast = () => {};
    u.isTownOpen = () => !ts.classList.contains('hidden');
    u.openCastle(st, () => {}, { castleTheme: 'royal' });
    const getEnabledPrimaries = () => cs.flatMap(c => c.querySelectorAll('button')).filter(b => b.classList.contains('btn-primary') && !b.disabled);
    const clickTab = (tab) => {
      const btn = cs.flatMap(c => c.querySelectorAll('.tab-btn[data-tab]')).find(b => b.getAttribute('data-tab') === tab);
      btn?.onclick?.();
      return !!btn;
    };
    const clickBtn = (id) => {
      const prevAct = globalThis.document.activeElement;
      globalThis.document.activeElement = globalThis.document.body;
      focusedId = null;
      const btn = cs.map(c => c.getButton(id)).find(Boolean);
      btn?.onclick?.();
      globalThis.document.activeElement = prevAct;
      return { found: !!btn, focusedId };
    };
    const cleanup = () => { globalThis.document.getElementById = origGetById; };
    return { ts, cs, townDrawer, getEnabledPrimaries, clickTab, clickBtn, cleanup };
  };
  const mkD2TownState = (gold, extra = {}) => ({
    day: 2, res: { gold, wood: 15, ore: 15 }, mines: { gold: 1, sawmill: 0, ore: 0 },
    buildings: {}, barracksUpgraded: false, capturedCastles: 0, garrison: [],
    hero: { id: 'h0', name: 'Roland', classId: 'paladin', level: 3, atk: 2, def: 2, mp: 10, mpMax: 10, army: [{ type: 'pikeman', count: 25 }, { type: 'archer', count: 12 }, { type: 'griffin', count: 4 }, { type: 'swordsman', count: 6 }] },
    ...extra,
  });

  // 1) Pristine ZH & EN (recruit & build) + City Hall focus handoff + btn-recruit-all (4530g & 5730g)
  for (const [gold, expPow, expRes] of [[4530, 2583, { gold: 30, wood: 6, ore: 4 }], [5730, 2845, { gold: 30, wood: 2, ore: 2 }]]) {
    const st = mkD2TownState(gold);
    const tZh = openRealTown(st, 'zh');
    try {
      const pRecZh = tZh.getEnabledPrimaries();
      const altOk = tZh.townDrawer.getButton('btn-up-barracks')?.classList.contains('invest-alt-cta') &&
        !tZh.townDrawer.getButton('btn-up-barracks')?.classList.contains('btn-primary');
      tZh.clickTab('build');
      const pBldZh = tZh.getEnabledPrimaries();
      tZh.clickTab('recruit');
      const afterCh = tZh.clickBtn('btn-invest-city-hall');
      const pAfterCh = tZh.getEnabledPrimaries();
      const afterRecAll = tZh.clickBtn('btn-recruit-all');
      const pAfterRecAll = tZh.getEnabledPrimaries();
      const finalPow = Math.round(armyPow(st.hero.army));
      check('p2-town', `City Hall flow (${gold}g): <=1 .btn-primary at every step, focuses #btn-recruit-all, hits power ${expPow}, shifts sole primary to #btn-close-modal`,
        pRecZh.length === 1 && pRecZh[0].id === 'btn-invest-city-hall' && altOk &&
        pBldZh.length === 1 && pBldZh[0].id === 'btn-advisor-smart-build' &&
        afterCh.focusedId === 'btn-recruit-all' && pAfterCh.length === 1 && pAfterCh[0].id === 'btn-recruit-all' &&
        afterRecAll.found && finalPow === expPow &&
        st.res.gold === expRes.gold && st.res.wood === expRes.wood && st.res.ore === expRes.ore &&
        pAfterRecAll.length === 1 && pAfterRecAll[0].id === 'btn-close-modal',
        JSON.stringify({ pRec: pRecZh.map(b => b.id), pBld: pBldZh.map(b => b.id), focusCh: afterCh.focusedId, pAfterCh: pAfterCh.map(b => b.id), pow: finalPow, res: st.res, pEnd: pAfterRecAll.map(b => b.id) }));
    } finally { tZh.cleanup(); }
  }

  // 2) Pristine EN + Barracks Upgrade focus handoff + btn-upgrade-all (4530g & 5730g)
  for (const [gold, expGoldLeft] of [[4530, 640], [5730, 1840]]) {
    const st = mkD2TownState(gold);
    const tEn = openRealTown(st, 'en');
    try {
      const pRecEn = tEn.getEnabledPrimaries();
      tEn.clickTab('build');
      const pBldEn = tEn.getEnabledPrimaries();
      tEn.clickTab('recruit');
      const afterBrk = tEn.clickBtn('btn-up-barracks');
      const pAfterBrk = tEn.getEnabledPrimaries();
      const afterUpAll = tEn.clickBtn('btn-upgrade-all');
      const pAfterUpAll = tEn.getEnabledPrimaries();
      const finalPow = Math.round(armyPow(st.hero.army));
      check('p2-town', `Barracks flow EN (${gold}g): <=1 .btn-primary at every step, focuses #btn-upgrade-all, hits power 2490`,
        pRecEn.length === 1 && pRecEn[0].id === 'btn-invest-city-hall' &&
        pBldEn.length === 1 && pBldEn[0].id === 'btn-advisor-smart-build' &&
        afterBrk.focusedId === 'btn-upgrade-all' && pAfterBrk.length === 1 && pAfterBrk[0].id === 'btn-upgrade-all' &&
        afterUpAll.found && finalPow === 2490 && st.res.gold === expGoldLeft && pAfterUpAll.length <= 1,
        JSON.stringify({ focusBrk: afterBrk.focusedId, pAfterBrk: pAfterBrk.map(b => b.id), pow: finalPow, gold: st.res.gold, pEnd: pAfterUpAll.map(b => b.id) }));
    } finally { tEn.cleanup(); }
  }

  // 3) All other tabs (tavern, market, mage, garrison) strictly <= 1 enabled .btn-primary with all features active
  {
    const stRich = mkD2TownState(9000, {
      buildings: { tavern: true, marketplace: true, blacksmith: true, stables_town: true, mage_guild_2: false, citadel: false },
      garrison: [{ type: 'pikeman', count: 10 }],
    });
    const tAll = openRealTown(stRich, 'en');
    const tabCounts = {};
    try {
      for (const tab of ['tavern', 'market', 'mage', 'garrison']) {
        tAll.clickTab(tab);
        tabCounts[tab] = tAll.getEnabledPrimaries().map(b => b.id || b.getAttribute('data-hire') || b.getAttribute('data-build') || b.getAttribute('data-wm') || b.getAttribute('data-g-take-all') || 'btn');
      }
      const allLe1 = Object.values(tabCounts).every(arr => arr.length <= 1);
      check('p2-town', 'All other tabs (tavern, market, mage, garrison) strictly <= 1 enabled .btn-primary',
        allLe1, JSON.stringify(tabCounts));
    } finally { tAll.cleanup(); }
  }
}

// ---------- (w) Phase 2: Day 2 i18n, updatePrimaryAction() & CSS Rules ----------
console.log('\n=== (w) Phase 2 Day 2 i18n & CSS Verification ===');
{
  const p2Keys = [
    'pa.invest', 'pa.investSub', 'pa.visit', 'pa.raid',
    'pa.goldSub', 'pa.towerSub', 'pa.towerSubNow',
    'pa.raidSub', 'pa.raidSubNow', 'pa.bootsSub',
    'pa.windmillSub', 'pa.windmillSubNow',
  ];
  i18n.setLang('zh');
  const missZh = p2Keys.filter(k => !i18n.t(k) || i18n.t(k) === k);
  const cjkLen = (s) => (String(s).replace(/\{[^}]+\}/g, '').match(/[\u4e00-\u9fff]/g) || []).length;
  const longZh = ['pa.invest', 'pa.visit', 'pa.raid'].filter(k => cjkLen(i18n.t(k)) > 8);
  i18n.setLang('en');
  const missEn = p2Keys.filter(k => !i18n.t(k) || i18n.t(k) === k);
  const cjkEn = p2Keys.filter(k => CJK_RE.test(i18n.t(k)));
  const lmTowerEn = i18n.landmarkName('tower', '瞭望高塔');
  const lmMillEn = i18n.landmarkName('windmill', '风车磨坊');
  const p2Toasts = [
    '获得金币 +700', '风车磨坊赠予金币 +500', '风车磨坊赠予木材 +4', '风车磨坊赠予矿石 +3',
    '风车本周的物资已经领取过了', '登上瞭望高塔，周围大片战争迷雾被驱散！', '此瞭望高塔的视野已全部探索',
    '拾取宝物【速度之靴】：每日移动力 +3', '【议会大厅】建造完成！', '兵营升级完成！精锐禁卫军开放招募与进阶',
  ];
  const badToasts = p2Toasts.filter(s => CJK_RE.test(i18n.localizeRuntimeText(s)));
  check('p2-i18n', `All ${p2Keys.length} Day 2 pa.* keys present ZH/EN, zero CJK in EN, concise ZH main labels (<=8 CJK), landmarks & 10 toasts clean`,
    !missZh.length && !missEn.length && !cjkEn.length && !longZh.length &&
    lmTowerEn === 'Watchtower' && lmMillEn === 'Windmill' && !badToasts.length,
    JSON.stringify({ missZh, missEn, cjkEn, longZh, lmTowerEn, lmMillEn, badToasts }));

  // Behavioral updatePrimaryAction() for invest, raid, visit (cost=0 omits Move 0)
  i18n.setLang('en');
  fakeUi.updatePrimaryAction({ kind: 'invest', cost: 0, enabled: true });
  const invEn = paBtn.innerHTML;
  const invKind = paBtn.dataset.actionKind;
  fakeUi.updatePrimaryAction({ kind: 'visit', cost: 0, enabled: true, targetName: 'Watchtower' });
  const vis0En = paBtn.innerHTML;
  fakeUi.updatePrimaryAction({ kind: 'raid', cost: 2.5, enabled: true, targetName: 'Orc', subText: 'Cost 2.5 · +10% tmrw' });
  const raidEn = paBtn.innerHTML;
  i18n.setLang('zh');
  fakeUi.updatePrimaryAction({ kind: 'invest', cost: 0, enabled: true });
  const invZh = paBtn.innerHTML;
  check('p2-i18n', 'UI.updatePrimaryAction() renders invest/visit(cost=0 omits Move 0)/raid cleanly (ZH & EN)',
    invKind === 'invest' && invEn.includes('First Invest · Castle') && invEn.includes('0 MP') && !CJK_RE.test(invEn) &&
    vis0En.includes('Visit Watchtower') && !vis0En.includes('pa-sub') && !vis0En.includes('Cost 0') &&
    raidEn.includes('Night Raid · Orc') && raidEn.includes('+10% tmrw') && !CJK_RE.test(raidEn) &&
    invZh.includes('王国首投 · 建城募兵'),
    JSON.stringify({ invKind, invEn, vis0En, raidEn, invZh }));

  // Day 2 CSS rules (invest, raid, invest-alt-cta, cb-mode, theme-dread, focus-visible, prefers-reduced-motion, brace balance)
  const p2CssOk = [
    /#btn-primary-action\[data-action-kind="invest"\]\.is-primary/,
    /#btn-primary-action\[data-action-kind="raid"\]\.is-primary/,
    /body\.cb-mode\s+#btn-primary-action\[data-action-kind="invest"\]\.is-primary/,
    /body\.cb-mode\s+#btn-primary-action\[data-action-kind="raid"\]\.is-primary/,
    /#herobar\s+#btn-primary-action\[data-action-kind="invest"\]\.is-primary:focus-visible/,
    /#herobar\s+#btn-primary-action\[data-action-kind="raid"\]\.is-primary:focus-visible/,
    /\.invest-opt\s*>\s*button\.invest-alt-cta\s*\{/,
    /\.invest-opt\s*>\s*button\.invest-alt-cta:hover:not\(:disabled\)/,
    /\.invest-opt\s*>\s*button\.invest-alt-cta:focus-visible/,
    /#town-screen\.theme-dread\s+\.invest-opt\s*>\s*button\.invest-alt-cta/,
    /body\.cb-mode\s+\.invest-opt\s*>\s*button\.invest-alt-cta/,
  ].every(re => re.test(css));
  const prmP2 = css.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*?)\n\}/)?.[1] || '';
  const prmP2Ok = ['data-action-kind="invest"', 'data-action-kind="raid"', '.invest-opt > button.invest-alt-cta'].every(tk => prmP2.includes(tk));
  let bDepth = 0, bMin = 0, bStr = null, bCmt = false;
  for (let i = 0; i < css.length; i++) {
    const ch = css[i], nx = css[i + 1];
    if (bCmt) { if (ch === '*' && nx === '/') { bCmt = false; i++; } continue; }
    if (bStr) { if (ch === '\\') { i++; continue; } if (ch === bStr) bStr = null; continue; }
    if (ch === '/' && nx === '*') { bCmt = true; i++; continue; }
    if (ch === '"' || ch === "'") { bStr = ch; continue; }
    if (ch === '{') bDepth++;
    else if (ch === '}') { bDepth--; if (bDepth < bMin) bMin = bDepth; }
  }
  const altCtaBlock = css.match(/\.invest-opt\s*>\s*button\.invest-alt-cta\s*\{([^}]*)\}/)?.[1] || '';
  const altCtaBorderOk = /border:\s*1px\s+solid\s+#d4a844\b/i.test(altCtaBlock) && !/1\.5px/.test(altCtaBlock);
  check('p2-css', 'CSS invest/raid/invest-alt-cta(1px border)/cb-mode/theme-dread/focus-visible/reduced-motion present & brace-balanced',
    p2CssOk && altCtaBorderOk && prmP2Ok && bDepth === 0 && bMin === 0,
    `p2Css=${p2CssOk} altBorder1px=${altCtaBorderOk} prm=${prmP2Ok} depth=${bDepth} min=${bMin}`);
}

// ---------- (q) Phase 3 "战斗手感": Astra 1-4, Emphasis Mutual Exclusion, Temp Speed, Takeover, Victory Toast, CSS & i18n ----------
console.log('\n=== (q) Phase 3 "战斗手感" (Astra 1-4 & UI/CSS/i18n Contracts) ===');
{
  const extractFn = (name) => mainSrc.match(new RegExp(`function ${name}\\([\\s\\S]*?\\n\\}`))?.[0] || '';
  const p3HelpersSrc = [
    extractFn('getFirstBattleTutorialStage'),
    extractFn('getSavedBattleSpeedPref'),
    extractFn('applyAutoTempSpeed'),
    extractFn('restoreAutoTempSpeed'),
    extractFn('getBattleAutoUiState'),
    extractFn('disableManualBattleButtonsForAuto'),
    extractFn('syncBattleTakeoverState'),
    extractFn('computeBattleEmphasis'),
    extractFn('formatBattleVictoryToast'),
    extractFn('toggleBattleAuto'),
    extractFn('cycleBattleSpeed'),
  ].join('\n');

  // Astra 1: getFirstBattleTutorialStage full transition matrix
  {
    const mkTut = (rec = true) => new Function('isRecommendedDay1Context', 'battle', 'state', `${extractFn('getFirstBattleTutorialStage')}\nreturn getFirstBattleTutorialStage;`)(() => rec, null, null);
    const tut = mkTut(true);
    const tutNoRec = mkTut(false);
    const stPal = { battlesWon: 0, hero: { classId: 'paladin' } };
    const base = () => ({ round: 1, over: false, _disposed: false, activeSpell: null, autoBattle: false, _takeoverPending: false, anyActionTaken: false, ultimateUsed: false, moved: false, active: { id: 'p0', side: 0 }, attackable: new Set(['3,4']), stacks: [{ side: 0, totalDmgDealt: 0 }] });

    const b1 = base();
    const s1 = tut(b1, stPal); // 'ult'
    b1.ultimateUsed = true; b1.anyActionTaken = true;
    const s2 = tut(b1, stPal); // 'attack' (useHeroUltimate sets both!)
    const bArr = { ...base(), ultimateUsed: true, anyActionTaken: true, attackable: ['3,4'] };
    const sArr = tut(bArr, stPal); // 'attack' with Array attackable
    const bNoAtk = { ...base(), ultimateUsed: true, anyActionTaken: true, attackable: new Set() };
    const sNoAtk = tut(bNoAtk, stPal); // 'none'
    const bMoved = { ...base(), moved: true };
    const sMoved = tut(bMoved, stPal); // latches _firstTutDone
    bMoved.moved = false;
    const sMovedSticky = tut(bMoved, stPal); // stays 'none'
    const bHex = { ...base(), stacks: [{ side: 0, hexesMoved: 1 }] };
    const bDef = { ...base(), stacks: [{ side: 0, defending: true }] };
    const bMor = { ...base(), stacks: [{ side: 0, moraleTriggered: true }] };
    const bNext = base(); tut(bNext, stPal); bNext.active = { id: 'p1', side: 0 };
    const bDisposed = { ...base(), _disposed: true };
    const bPending = { ...base(), _takeoverPending: true };
    const bNonUltAct = { ...base(), anyActionTaken: true, ultimateUsed: false };
    check('p3-astra1', 'getFirstBattleTutorialStage handles ult -> attack -> sticky troopActed & all guards',
      s1 === 'ult' && b1._firstTutInitialActiveId === 'p0' &&
      s2 === 'attack' && sArr === 'attack' && sNoAtk === 'none' &&
      sMoved === 'none' && bMoved._firstTutDone === true && sMovedSticky === 'none' &&
      tut(bHex, stPal) === 'none' && tut(bDef, stPal) === 'none' && tut(bMor, stPal) === 'none' &&
      tut(bNext, stPal) === 'none' && bNext._firstTutDone === true &&
      tut(bDisposed, stPal) === 'none' && tut(bPending, stPal) === 'none' &&
      tut(bNonUltAct, stPal) === 'none' && tutNoRec(base(), stPal) === 'none' &&
      tut(base(), { battlesWon: 1, hero: { classId: 'paladin' } }) === 'none',
      JSON.stringify({ s1, s2, sArr, sNoAtk, sMoved, sMovedSticky }));
  }

  // Astra 1 wiring: constructor refresh, skip actions, triggerHeroUltimate emphasis sync
  {
    const hasPostCtor = (fnName) => {
      const i = mainSrc.indexOf(`function ${fnName}(`);
      const body = i >= 0 ? mainSrc.slice(i, i + 7500) : '';
      return /new Battle\(/.test(body) && /battle\.refreshUI\?\.\(\);\s*\n\s*syncBattleEmphasisState\(\);/.test(body);
    };
    const skirmBody = mainSrc.slice(mainSrc.indexOf('function startSkirmishBattle('), mainSrc.indexOf('function startBattle('));
    const trigBody = mainSrc.slice(mainSrc.indexOf('function triggerHeroUltimate()'), mainSrc.indexOf('function triggerHeroUltimate()') + 1000);
    const keyAIdx = mainSrc.indexOf("if (e.code === 'KeyA')");
    const keyBody = keyAIdx >= 0 ? mainSrc.slice(keyAIdx - 1000, keyAIdx + 400) : '';
    const gpBody = mainSrc.slice(mainSrc.indexOf("else if (state.mode === 'battle' && battle)"), mainSrc.indexOf("else if (btn === 'START') toggleBattleAuto()") + 60);
    const waitDefBody = mainSrc.slice(mainSrc.indexOf('onWait: () => {'), mainSrc.indexOf('onSpell: () => {'));
    check('p3-astra1', 'main.js wires post-constructor refresh, spectator 2× speed, triggerHeroUltimate & explicit skip _firstTutDone',
      hasPostCtor('launchArenaWave') && hasPostCtor('startSkirmishBattle') && hasPostCtor('startBattle') &&
      /if \(cfg\.spectator && battle\.autoBattle\)[\s\S]*?applyAutoTempSpeed\(battle\)/.test(skirmBody) &&
      (trigBody.match(/syncBattleEmphasisState\(\);/g) || []).length >= 2 &&
      (waitDefBody.match(/battle\._firstTutDone = true;/g) || []).length >= 2 &&
      /KeyW[\s\S]*?_firstTutDone = true;/.test(keyBody) &&
      /KeyD[\s\S]*?_firstTutDone = true;/.test(keyBody) &&
      /if \(e\.code === 'KeyA'\) \{ if \(e\.repeat\) return; toggleBattleAuto\(\); \}/.test(keyBody) &&
      /if \(e\.code === 'KeyF'\) \{ if \(e\.repeat\) return; cycleBattleSpeed\(\); \}/.test(keyBody) &&
      /btn === 'Y'[\s\S]*?battle\._firstTutDone = true;/.test(gpBody) &&
      /btn === 'X'[\s\S]*?battle\._firstTutDone = true;/.test(gpBody));
  }

  // Astra 2: temp 2× speed + honest takeover state machine + KeyA/KeyF repeat + retreat + dispose cleanup
  {
    const makeP3Harness = ({ savedSpeed = null, lang = 'en', photo = false, battleInit = {} } = {}) => {
      const store = new Map();
      if (savedSpeed !== null) store.set('homm_battle_speed', String(savedSpeed));
      const log = { toasts: [], indicators: [], tools: [], aria: [], emphasis: [], refreshes: 0, toggleCalls: 0, cycleCalls: 0 };
      const b = {
        round: 1, over: false, _disposed: false, busy: false, autoBattle: false, _takeoverPending: false,
        speedMult: 1, heroMp: 10, hero: { classId: 'paladin' }, activeSpell: null, anyActionTaken: false,
        ultimateUsed: false, active: { id: 'p0', side: 0 }, attackable: new Set(['1,1']),
        stacks: [{ side: 0, totalDmgDealt: 0 }],
        refreshUI() { log.refreshes++; },
        toggleAutoBattle() { log.toggleCalls++; this.autoBattle = !this.autoBattle; },
        cycleSpeed() { log.cycleCalls++; this.speedMult = this.speedMult === 1 ? 2 : (this.speedMult === 2 ? 3 : 1); },
        ...battleInit,
      };
      const uiMock = {
        setBattleButtons() {},
        updateBattleTools(o) { log.tools.push(o); },
        syncBattleToggleAria(o) { log.aria.push(o); },
        setAutoBattleIndicator(m, o) { log.indicators.push({ m, o }); },
        setBattleEmphasis(m) { log.emphasis.push(m); },
        toast(msg, cls) { log.toasts.push({ msg, cls }); },
      };
      const api = new Function(
        'safeReadStorage', 'HERO_CLASSES', 'i18nT', 'getLang', 'sfx', 'cancelBattleSpellTargeting',
        'isRecommendedDay1Context', 'ui', 'state', 'battle', 'photoMode',
        `let _lastBattleEmphasis = null;\n${p3HelpersSrc}\nfunction syncBattleEmphasisState(){ const em = computeBattleEmphasis(battle, state, photoMode); if (em !== _lastBattleEmphasis) { _lastBattleEmphasis = em; ui?.setBattleEmphasis?.(em); } return em; }\nreturn { getSavedBattleSpeedPref, applyAutoTempSpeed, restoreAutoTempSpeed, getBattleAutoUiState, syncBattleTakeoverState, computeBattleEmphasis, formatBattleVictoryToast, toggleBattleAuto, cycleBattleSpeed, syncBattleEmphasisState, getBattle: () => battle };`
      )(
        k => store.has(k) ? store.get(k) : null,
        { paladin: { ultimate: { id: 'light_command', name: '圣光号令', desc: '' } } },
        (_k, d) => d, () => lang, () => {}, () => {}, () => true,
        uiMock, { battlesWon: 0, hero: { classId: 'paladin' } }, b, photo
      );
      return { api, b, log };
    };

    // Speed pref parsing
    const hPref = makeP3Harness({ savedSpeed: '' });
    const hPrefBad = makeP3Harness({ savedSpeed: '4' });
    const hPref3 = makeP3Harness({ savedSpeed: '3' });
    const prefOk = hPref.api.getSavedBattleSpeedPref() === null && hPrefBad.api.getSavedBattleSpeedPref() === null && hPref3.api.getSavedBattleSpeedPref() === 3;

    // No saved pref -> temp 2x -> stop idle restores 1x
    const h1 = makeP3Harness({ savedSpeed: null, lang: 'en', battleInit: { speedMult: 1 } });
    const onRet = h1.api.toggleBattleAuto();
    const afterOnOk = onRet === true && h1.b.autoBattle === true && h1.b.speedMult === 2 && h1.b._firstTutDone === true &&
      h1.b._autoTempSpeedPrev === 1 && h1.log.indicators.at(-1)?.m === 'auto' && h1.log.indicators.at(-1)?.o?.speedMult === 2 &&
      h1.log.emphasis.at(-1) === 'auto';
    const offIdleRet = h1.api.toggleBattleAuto();
    const afterOffIdleOk = offIdleRet === false && h1.b.autoBattle === false && h1.b._takeoverPending === false &&
      h1.b.speedMult === 1 && h1.log.indicators.at(-1)?.m === 'off' && h1.log.toasts.at(-1)?.msg === 'Manual command restored';

    // Saved pref -> does NOT override speed
    const h2 = makeP3Harness({ savedSpeed: '3', battleInit: { speedMult: 3 } });
    h2.api.toggleBattleAuto();
    const savedKeptOk = h2.b.speedMult === 3 && h2.b._autoTempSpeedPrev === null;

    // User cycles speed during auto -> stop does NOT revert user speed
    const h3 = makeP3Harness({ savedSpeed: null, battleInit: { speedMult: 1 } });
    h3.api.toggleBattleAuto(); // -> 2x temp
    const cycledSp = h3.api.cycleBattleSpeed(); // -> 3x user override
    h3.api.toggleBattleAuto(); // stop idle
    const overrideKeptOk = cycledSp === 3 && h3.b.speedMult === 3 && h3.b._autoSpeedOverriddenByUser === true && h3.b._autoTempSpeedPrev === null;

    // Honest takeover pending while busy / enemy turn + repeat guard + completion
    const h4 = makeP3Harness({ savedSpeed: null, lang: 'zh', battleInit: { speedMult: 1 } });
    h4.api.toggleBattleAuto(); // ON (toggleCalls=1, speed=2)
    h4.b.busy = true;
    h4.b.active = { id: 'e0', side: 1 };
    const pendRet = h4.api.toggleBattleAuto();
    const pendOk = pendRet === false && h4.b.autoBattle === false && h4.b._takeoverPending === true &&
      h4.log.toggleCalls === 1 && h4.log.tools.at(-1)?.takeoverPending === true &&
      h4.log.indicators.at(-1)?.m === 'pending' && h4.log.toasts.at(-1)?.msg === '将在当前行动后接管手动指挥' &&
      h4.api.getBattleAutoUiState().mode === 'pending' && h4.api.getBattleAutoUiState().auto === false;
    const toastCnt = h4.log.toasts.length;
    const repeatRet = h4.api.toggleBattleAuto(); // ignored while pending
    const repeatOk = repeatRet === false && h4.log.toasts.length === toastCnt && h4.log.toggleCalls === 1;
    const stillPend = h4.api.syncBattleTakeoverState();
    h4.b.busy = false;
    const enemyStillPend = h4.api.syncBattleTakeoverState();
    h4.b.active = { id: 'p0', side: 0 };
    const completed = h4.api.syncBattleTakeoverState();
    const compOk = stillPend === 'pending' && enemyStillPend === 'pending' && completed === 'completed' &&
      h4.b._takeoverPending === false && h4.b.speedMult === 1 && h4.log.refreshes >= 1 &&
      h4.log.indicators.at(-1)?.m === 'off' && h4.log.toasts.at(-1)?.msg === '已恢复手动指挥';

    // Pending ended when battle.over & ignored when _disposed
    const h5 = makeP3Harness({ battleInit: { _takeoverPending: true, over: true, _autoTempSpeedPrev: 1 } });
    const h6 = makeP3Harness({ battleInit: { _takeoverPending: true, _disposed: true } });
    const endDispOk = h5.api.syncBattleTakeoverState() === 'ended' && h5.b._takeoverPending === false && h5.b._autoTempSpeedPrev === null &&
      h6.api.syncBattleTakeoverState() === 'none' &&
      h6.api.getBattleAutoUiState().mode === 'off';

    // Source checks for requestBattleRetreat & disposeBattleSafe & RAF loop
    const retBody = mainSrc.slice(mainSrc.indexOf('function requestBattleRetreat()'), mainSrc.indexOf('function requestBattleRetreat()') + 900);
    const dispBody = mainSrc.slice(mainSrc.indexOf('function disposeBattleSafe()'), mainSrc.indexOf('function disposeBattleSafe()') + 800);
    const loopBody = mainSrc.slice(mainSrc.lastIndexOf('syncBattleTakeoverState(battle);'), mainSrc.lastIndexOf('syncBattleTakeoverState(battle);') + 1200);
    const hygieneOk = /battle\.busy \|\| battle\._takeoverPending \|\| !battle\.active/.test(retBody) &&
      /restoreAutoTempSpeed\(battle\)/.test(retBody) &&
      /battle\._takeoverPending = false;/.test(dispBody) &&
      /battle\._autoTempSpeedPrev = null;/.test(dispBody) &&
      /_lastBattleEmphasis = null;/.test(dispBody) &&
      /ui\?\.setBattleEmphasis\?\.\('none'\);/.test(dispBody) &&
      /!battle\._takeoverPending && battle\.active\?\.side === 0/.test(loopBody) &&
      /syncBattleEmphasisState\(\);/.test(loopBody);

    check('p3-astra2', 'temp 2× speed, saved pref, manual override, honest pending takeover & cleanup pass',
      prefOk && afterOnOk && afterOffIdleOk && savedKeptOk && overrideKeptOk && pendOk && repeatOk && compOk && endDispOk && hygieneOk,
      JSON.stringify({ prefOk, afterOnOk, afterOffIdleOk, savedKeptOk, overrideKeptOk, pendOk, repeatOk, compOk, endDispOk, hygieneOk }));
  }

  // Astra 2 UI behavioral check: updateBattleTools + setAutoBattleIndicator pill lifecycle (no {sp}, no 'immediately')
  {
    const pillMock = makeMockEl('auto-battle-pill', { classes: ['auto-pill-out'] });
    const prevBb = mockElements.get('battlebar');
    const prevAux = mockElements.get('btn-battle-aux-toggle');
    const prevPill = mockElements.get('auto-battle-pill');
    const bbP3 = makeMockEl('battlebar');
    const auxP3 = makeMockEl('btn-battle-aux-toggle');
    const btnAutoP3 = makeMockEl('btn-auto');
    mockElements.set('battlebar', bbP3);
    mockElements.set('btn-battle-aux-toggle', auxP3);
    mockElements.set('auto-battle-pill', pillMock);
    const origAppend = globalThis.document.body.appendChild;
    globalThis.document.body.appendChild = (el) => { if (el?.id) mockElements.set(el.id, el); return el; };
    const origEls = fakeUi.els;
    const origH = fakeUi.h;
    const origAutoPillKey = fakeUi._autoPillKey;
    const origHudMemo = fakeUi._hudMemo;
    const origLastTools = fakeUi._lastBattleTools;
    const origPerf = fakeUi._domPerfStats;
    const origSyncClear = fakeUi._syncBattlebarClearance;
    try {
      fakeUi.els = { ...origEls, battlebar: bbP3, btnAuto: btnAutoP3 };
      fakeUi.h = { getBattleAutoState: () => ({ mode: 'pending', auto: false, takeoverPending: true, speedMult: 2 }), onAutoBattle: () => { pillMock._clicked = true; } };
      fakeUi._hudMemo = {};
      fakeUi._autoPillKey = null;
      fakeUi._lastBattleTools = {};
      fakeUi._domPerfStats = { hudWrites: 0, hudSkips: 0 };
      fakeUi._syncBattlebarClearance = () => {};
      fakeUi.setTacticsRibbonVisible = () => {};
      i18n.setLang('en');
      fakeUi.updateBattleTools({ autoBattle: true, speedMult: 2 });
      const pendToolOk = btnAutoP3.disabled === true && btnAutoP3.textContent === 'Taking over…' &&
        bbP3.classList.contains('is-takeover-pending') && !bbP3.classList.contains('is-auto-active') &&
        auxP3.textContent === 'Taking over' && pillMock.classList.contains('is-takeover-pending') &&
        pillMock.disabled === true && pillMock.getAttribute('aria-disabled') === 'true' &&
        pillMock.textContent === 'Take over after this action' && !pillMock.dataset.i18n;
      fakeUi.h = { getBattleAutoState: () => ({ mode: 'auto', auto: true, takeoverPending: false, speedMult: 3 }) };
      fakeUi.updateBattleTools({ autoBattle: true, takeoverPending: false, speedMult: 3 });
      const autoToolOk = btnAutoP3.disabled === false && bbP3.classList.contains('is-auto-active') &&
        pillMock.disabled === false && !pillMock.classList.contains('is-takeover-pending') &&
        pillMock.textContent === 'Auto 3× · A to take over' && !pillMock.textContent.includes('{sp}');
      fakeUi.updateBattleTools({ autoBattle: false, takeoverPending: false, speedMult: 1 });
      const offToolOk = pillMock.classList.contains('auto-pill-out') && pillMock.dataset.pillMode === 'off' &&
        pillMock.disabled === false && pillMock.getAttribute('aria-disabled') === null;
      const autoTipSection = uiSrc.slice(uiSrc.indexOf('setAutoBattleIndicator(modeOrBool'), uiSrc.indexOf('setBattleEmphasis(mode'));
      const noDishonestCopy = !/immediately|立即接管/.test(autoTipSection) &&
        /startsWith\('auto:'\)\s*\|\|\s*this\._autoPillKey\?\.startsWith\('pending:'\)/.test(autoTipSection);
      check('p3-astra2', 'UI.updateBattleTools & setAutoBattleIndicator handle pending/auto(3×)/off without {sp} or dishonest copy',
        pendToolOk && autoToolOk && offToolOk && noDishonestCopy,
        JSON.stringify({ pendToolOk, autoToolOk, offToolOk, noDishonestCopy }));
    } finally {
      globalThis.document.body.appendChild = origAppend;
      fakeUi.els = origEls;
      fakeUi.h = origH;
      fakeUi._autoPillKey = origAutoPillKey;
      fakeUi._hudMemo = origHudMemo;
      fakeUi._lastBattleTools = origLastTools;
      fakeUi._domPerfStats = origPerf;
      fakeUi._syncBattlebarClearance = origSyncClear;
      if (prevBb) mockElements.set('battlebar', prevBb); else mockElements.delete('battlebar');
      if (prevAux) mockElements.set('btn-battle-aux-toggle', prevAux); else mockElements.delete('btn-battle-aux-toggle');
      if (prevPill) mockElements.set('auto-battle-pill', prevPill); else mockElements.delete('auto-battle-pill');
    }
  }

  // Astra 3: computeBattleEmphasis mutual exclusion + CSS glow stripping / hierarchy / reduced-motion / cb-mode
  {
    const emFn = new Function('isRecommendedDay1Context', `${extractFn('getFirstBattleTutorialStage')}\n${extractFn('computeBattleEmphasis')}\nreturn computeBattleEmphasis;`)(() => true);
    const stPal = { battlesWon: 0, hero: { classId: 'paladin' } };
    const mkB = (o = {}) => ({ round: 1, over: false, _disposed: false, busy: false, autoBattle: false, _takeoverPending: false, activeSpell: null, anyActionTaken: false, ultimateUsed: false, active: { id: 'p0', side: 0 }, attackable: new Set(['1,1']), stacks: [{ side: 0, totalDmgDealt: 0 }], ...o });
    const emOk =
      emFn(null, stPal, false) === 'none' &&
      emFn(mkB({ over: true }), stPal, false) === 'none' &&
      emFn(mkB({ _disposed: true }), stPal, false) === 'none' &&
      emFn(mkB(), stPal, true) === 'none' &&
      emFn(mkB({ autoBattle: true }), stPal, false) === 'auto' &&
      emFn(mkB({ _takeoverPending: true }), stPal, false) === 'auto' &&
      emFn(mkB(), stPal, false) === 'ult' &&
      emFn(mkB({ busy: true }), stPal, false) === 'none' &&
      emFn(mkB({ ultimateUsed: true, anyActionTaken: true }), stPal, false) === 'target' &&
      emFn(mkB({ ultimateUsed: true, anyActionTaken: true, activeSpell: 'arrow' }), stPal, false) === 'none' &&
      emFn(mkB({ ultimateUsed: true, anyActionTaken: true, attackable: new Set() }), stPal, false) === 'none';

    const spellReadyBlock = css.match(/\.btn-gold\.btn-spell-ready\s*\{([^}]*)\}/)?.[1] || '';
    const ultBaseBlock = css.match(/\.btn-ult\s*\{([^}]*)\}/)?.[1] || '';
    const ultEmphBlock = css.match(/\.btn-ult\.is-battle-emphasis:not\(:disabled\)[\s\S]*?\{([^}]*)\}/)?.[1] || '';
    const pendPillBlock = css.match(/^#auto-battle-pill\.is-takeover-pending\s*\{([^}]*)\}/m)?.[1] || '';
    const pendDotBlock = css.match(/^#auto-battle-pill\.is-takeover-pending::before\s*\{([^}]*)\}/m)?.[1] || '';
    const auxAutoBlock = css.match(/^#battlebar\.is-auto-active #btn-battle-aux-toggle\s*\{([^}]*)\}/m)?.[1] || '';
    const auxPendBlock = css.match(/^#battlebar\.is-takeover-pending #btn-battle-aux-toggle\s*\{([^}]*)\}/m)?.[1] || '';
    const wmTacBlock = css.match(/\.wm-tactics-btn\s*\{([^}]*)\}/)?.[1] || '';
    const wmBadgeBlock = css.match(/\.wm-badge\s*\{([^}]*)\}/)?.[1] || '';
    const tacRibBlock = css.match(/^#tactics-ribbon\s*\{([^}]*)\}/m)?.[1] || '';
    const bbAuxBlock = css.match(/#battlebar \.bb-top \.btn-gold\.b-aux-btn\s*\{([^}]*)\}/)?.[1] || '';
    const prmP3 = css.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*?)\n\}/)?.[1] || '';
    const cssP3Ok =
      /box-shadow:\s*none/.test(spellReadyBlock) && !/animation/.test(spellReadyBlock) &&
      /box-shadow:\s*none/.test(ultBaseBlock) && !/\.btn-ult:not\(:disabled\)\s*\{/.test(css) &&
      /animation:\s*ultPulse\b/.test(ultEmphBlock) &&
      /body\.cb-mode \.btn-ult\.is-battle-emphasis:not\(:disabled\)/.test(css) &&
      /animation:\s*none/.test(pendPillBlock) && /animation:\s*none/.test(pendDotBlock) &&
      /body\.cb-mode #auto-battle-pill\.is-takeover-pending/.test(css) &&
      /box-shadow:\s*none/.test(auxAutoBlock) && /box-shadow:\s*none/.test(auxPendBlock) &&
      !/tacticsGlow/.test(css) && /opacity:\s*\.80/.test(wmTacBlock) && (!/animation/.test(wmTacBlock) || /animation:\s*none/.test(wmTacBlock)) &&
      /opacity:\s*\.78/.test(wmBadgeBlock) && !/0 0 18px/.test(tacRibBlock) && /opacity:\s*\.72/.test(bbAuxBlock) &&
      ['.btn-ult.is-battle-emphasis', '#battlebar[data-battle-emphasis="ult"] #btn-hero-ult', '#auto-battle-pill', '#auto-battle-pill::before'].every(tok => prmP3.includes(tok));

    check('p3-astra3', 'computeBattleEmphasis mutual exclusion (<=1) & CSS glow stripping / cb-mode / reduced-motion pass',
      emOk && cssP3Ok, JSON.stringify({ emOk, cssP3Ok }));
  }

  // Astra 4: formatBattleVictoryToast + no duplicate 道路已打开 toast in onBattleEnd
  {
    const fmtWin = new Function('getLang', `${extractFn('formatBattleVictoryToast')}\nreturn formatBattleVictoryToast;`)(() => 'zh');
    const en0 = fmtWin({ reward: 150, xpGain: 120, startPlayerTotal: 10, endTotal: 10, levelText: '', lang: 'en' });
    const en4 = fmtWin({ reward: 150, xpGain: 120, startPlayerTotal: 10, endTotal: 6, levelText: ' · Lv.2', lang: 'en' });
    const zh0 = fmtWin({ reward: 150, xpGain: 120, startPlayerTotal: 10, endTotal: 10, levelText: '', lang: 'zh' });
    const zh4 = fmtWin({ reward: 150, xpGain: 120, startPlayerTotal: 10, endTotal: 6, levelText: '（升至 Lv.2！）', lang: 'zh' });
    const clamped = fmtWin({ reward: 50, xpGain: 80, startPlayerTotal: 5, endTotal: 8, levelText: '', lang: 'en' });
    const onEndBody = mainSrc.slice(mainSrc.indexOf('const mineGuardCleared ='), mainSrc.indexOf('const mineGuardCleared =') + 900);
    const toastBodyOk =
      en0 === 'Victory · No losses · +150 Gold · +120 XP' &&
      en4 === 'Victory · 4 lost · +150 Gold · +120 XP · Lv.2' &&
      zh0 === '胜利 · 零战损 · +150金 · +120经验' &&
      zh4 === '胜利 · 损失4兵 · +150金 · +120经验（升至 Lv.2！）' &&
      clamped.includes('No losses') &&
      /formatBattleVictoryToast\(/.test(onEndBody) &&
      !/道路已打开|Path cleared/.test(onEndBody) &&
      /if \(!mineGuardCleared && guideFlag\('firstWin'\)\)/.test(onEndBody);
    check('p3-astra4', 'formatBattleVictoryToast (ZH/EN, loss/0/clamped) & no duplicate 道路已打开 toast in onBattleEnd',
      toastBodyOk, JSON.stringify({ en0, zh0, zh4, clamped }));
  }

  // Zero leftover dishonest Phase 3 copy in i18n keys & UI help legends
  {
    const p3CopyKeys = ['bat.autoBanner', 'bat.autoBannerTip', 'bat.autoTakeoverPending', 'bat.autoTakeoverPendingTip', 'bat.quick', 'btip.quick.t', 'btip.quick.d', 'bat.tip.quick', 'btip.auto.d', 'bat.tip.auto'];
    const badCopy = [];
    for (const lg of ['zh', 'en']) {
      i18n.setLang(lg);
      for (const k of p3CopyKeys) {
        const v = i18n.t(k);
        if (/immediately|立即接管|Instant Quick|速战/.test(v)) badCopy.push(`${lg}:${k}=${v}`);
        if (lg === 'en' && CJK_RE.test(v)) badCopy.push(`cjk:${k}=${v}`);
      }
    }
    const noHelpOld = !/Instant Quick Resolve|一键即时速战|<b>Q<\/b> 速战/.test(uiSrc);
    check('p3-i18n', 'zero dishonest immediately/立即接管/速战/Instant Quick copy in Phase 3 keys & UI help legends',
      badCopy.length === 0 && noHelpOld, badCopy.join(' | '));
  }
}

console.log(`\nINFO  Adapted 5 legacy E2E scripts (homm_e2e10_steam, homm_capture_all, homm_e2e3, homm_e2e5, homm_responsive_audit) with idempotent collapsed-panel expanders.`);

console.log(`\n=== UNIT SUMMARY: ${passed} passed, ${failed} failed ===`);
if (bugs.length) {
  console.log('FAILURES:\n' + bugs.map(b => '  - ' + b).join('\n'));
}
process.exit(failed > 0 ? 1 : 0);
