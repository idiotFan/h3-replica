// ================= 商业级全屏交互式 3D 主城全景引擎（TownScene3D） =================
// 接口契约由 Step 0 锁定，由 town-3d 工作室迭代构建完整 12 建筑王城/魔城山谷、实时建造动效与 3D 拾取。
import * as THREE from 'three';
import { disposeObject3D } from './utils.js';

export const TOWN_BUILDING_PLOT_MAP = {
  citadel:      { tab: 'build',   labelZh: '王国主城 / 市政厅', labelEn: 'Royal Citadel & Hall' },
  barracks:     { tab: 'recruit', labelZh: '皇家兵营',          labelEn: 'Royal Barracks' },
  tavern:       { tab: 'tavern',  labelZh: '英雄酒馆',          labelEn: 'Hero Tavern' },
  mage_guild_2: { tab: 'build',   labelZh: '魔法高塔',          labelEn: 'Mage Guild' },
  marketplace:  { tab: 'market',  labelZh: '王国商行',          labelEn: 'Marketplace' },
  blacksmith:   { tab: 'market',  labelZh: '皇家铁匠铺',        labelEn: 'Blacksmith' },
  stables_town: { tab: 'build',   labelZh: '皇家马厩',          labelEn: 'Royal Stables' },
  grail_shrine: { tab: 'recruit', labelZh: '圣杯神殿',          labelEn: 'Grail Sanctuary' },
};

export class TownScene3D {
  constructor({ envMap = null, renderer = null } = {}) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x5a8ec7);
    if (envMap) this.scene.environment = envMap;
    this.camera = new THREE.PerspectiveCamera(42, window.innerWidth / Math.max(1, window.innerHeight), 0.2, 260);
    this.camera.position.set(0, 12, 24);
    this.camera.lookAt(0, 2.5, 0);
    this.active = false;
    this.theme = 'royal';
    this.camPreset = 'overview';
    this.hoveredId = null;
    this._onSelect = null;
    this._onHover = null;
    this._root = new THREE.Group();
    this.scene.add(this._root);
  }

  open(state, opts = {}) {
    this.active = true;
    this.theme = opts.castleTheme || 'royal';
    this._onSelect = opts.onSelectBuilding || null;
    this._onHover = opts.onHoverBuilding || null;
    this.syncState(state);
    return this;
  }

  syncState(state, opts = {}) {
    this._lastState = state;
    this._justBuiltId = opts?.justBuiltId || null;
  }

  setCameraPreset(preset = 'overview') {
    this.camPreset = preset;
  }

  focusBuilding(_buildingId) {}

  onPointerMove(_ndcX, _ndcY) {
    return null;
  }

  onPointerClick(_ndcX, _ndcY) {
    return null;
  }

  onResize(w, h) {
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  update(_dt) {}

  getStats() {
    let meshes = 0;
    let shadows = 0;
    this.scene.traverse((o) => {
      if (o.isMesh) {
        meshes++;
        if (o.castShadow) shadows++;
      }
    });
    return { meshes, shadows, theme: this.theme, camPreset: this.camPreset, hoveredId: this.hoveredId, active: this.active };
  }

  close() {
    this.active = false;
    this.hoveredId = null;
  }

  dispose() {
    this.close();
    disposeObject3D(this._root);
    this.scene.clear();
  }
}
