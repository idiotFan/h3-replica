// ================= Steam Deck / 手柄原生控制器支持（HTML5 Gamepad API） =================
// 零开销设计：仅当检测到控制器连接后才轮询；兼容 Xbox / PlayStation / Steam Deck 标准布局。

let connectedCount = 0;
let lastConnectedToast = false;
const prevButtons = new Map();

export function initGamepad(onConnectToast) {
  if (typeof window === 'undefined') return;
  window.addEventListener('gamepadconnected', e => {
    connectedCount++;
    if (!lastConnectedToast) {
      lastConnectedToast = true;
      onConnectToast?.(`🎮 控制器已接入（${(e.gamepad?.id || 'Steam Deck / Gamepad').slice(0, 28)}）· 左摇杆移镜头 · X城堡 · Y结束回合`);
    }
  });
  window.addEventListener('gamepaddisconnected', () => {
    connectedCount = Math.max(0, connectedCount - 1);
  });
  try {
    const pads = navigator.getGamepads?.() || [];
    for (const p of pads) if (p) connectedCount++;
  } catch (e) {}
}

export function isGamepadConnected() {
  return connectedCount > 0;
}

/**
 * 每帧轮询控制器状态（仅连接手柄时执行）
 * @param {number} dt
 * @param {{
 *   mode: string,
 *   modalOpen: boolean,
 *   onPan: (dx: number, dz: number) => void,
 *   onButton: (btn: 'A'|'B'|'X'|'Y'|'LB'|'RB'|'START'|'SELECT') => void,
 * }} hooks
 */
export function pollGamepad(dt, hooks) {
  if (connectedCount <= 0 || !navigator.getGamepads) return;
  const pads = navigator.getGamepads();
  let gp = null;
  for (let i = 0; i < pads.length; i++) {
    if (pads[i] && pads[i].connected) { gp = pads[i]; break; }
  }
  if (!gp) return;

  // 左摇杆平滑平移镜头（带死区 0.22 防漂移）
  const DEAD = 0.22;
  const ax = Math.abs(gp.axes[0] || 0) > DEAD ? gp.axes[0] : 0;
  const ay = Math.abs(gp.axes[1] || 0) > DEAD ? gp.axes[1] : 0;
  if ((ax !== 0 || ay !== 0) && !hooks.modalOpen && hooks.mode === 'map') {
    hooks.onPan?.(ax, ay);
  }
  // 右摇杆平滑旋转视角与缩放镜头（Steam Deck / Xbox 完整 3D 镜头操控）
  const rx = Math.abs(gp.axes[2] || 0) > DEAD ? gp.axes[2] : 0;
  const ry = Math.abs(gp.axes[3] || 0) > DEAD ? gp.axes[3] : 0;
  if ((rx !== 0 || ry !== 0) && !hooks.modalOpen && (hooks.mode === 'map' || hooks.mode === 'battle')) {
    hooks.onRightStick?.(rx, ry);
  }

  // 标准 XInput / Steam Deck 键位边沿触发（避免按住连发）
  const map = [
    [0, 'A'],
    [1, 'B'],
    [2, 'X'],
    [3, 'Y'],
    [4, 'LB'],
    [5, 'RB'],
    [6, 'LT'],
    [7, 'RT'],
    [8, 'SELECT'],
    [9, 'START'],
    [12, 'UP'],
    [13, 'DOWN'],
  ];
  for (const [idx, name] of map) {
    const pressed = !!gp.buttons[idx]?.pressed;
    const key = `${gp.index}:${idx}`;
    const was = !!prevButtons.get(key);
    prevButtons.set(key, pressed);
    if (pressed && !was) {
      hooks.onButton?.(name);
    }
  }
}
