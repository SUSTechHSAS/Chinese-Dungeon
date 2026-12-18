import {
  worldMapModes,
  beginWorldMapSession,
  lockWorldMapMovement,
  endWorldMapSession,
  flipWorldMapMode,
  activateWorldMapMode,
  worldMapFloorUnavailable,
} from '../../features/world-map/session.js';

const transitions = new WeakMap();

function nextTransition(ports) {
  const previous = transitions.get(ports);
  if (previous?.closeTimer !== undefined && ports.effects.getClearTimeout)
    Reflect.apply(ports.effects.getClearTimeout(ports.actor), undefined, [previous.closeTimer]);
  const transition = {};
  transitions.set(ports, transition);
  return transition;
}

export function openWorldMap(ports) {
  if (!beginWorldMapSession(ports)) return;
  const transition = nextTransition(ports);
  ports.document.getElementById(worldMapModes.marker.button).classList.remove('active');
  ports.container.style.cursor = 'grab';
  lockWorldMapMovement(ports);
  const teleport = ports.document.getElementById(worldMapModes.teleport.button);
  if (ports.developer || ports.mode == '地图编辑器') {
    teleport.style.display = 'block';
    teleport.classList.remove('active');
    teleport.style.borderColor = '';
  } else {
    teleport.style.display = 'none';
  }
  ports.overlay.style.display = 'flex';
  Reflect.apply(ports.effects.getRequestFrame(ports.actor), undefined, [
    () => {
      if (transitions.get(ports) === transition && ports.state.可见) ports.overlay.classList.add('显示');
    },
  ]);
  Reflect.apply(ports.effects.getCenter(ports.actor), undefined, [false]);
  Reflect.apply(ports.effects.getAddListeners(ports.actor), undefined, []);
  ports.state.动画帧ID = Reflect.apply(ports.effects.getRequestFrame(ports.actor), undefined, [
    ports.effects.getDrawLoop(ports.actor),
  ]);
  Reflect.apply(ports.effects.getUpdateFloorDisplay(ports.actor), undefined, []);
}

function toggleWorldMapMode(ports, mode) {
  flipWorldMapMode(ports, mode);
  const button = ports.document.getElementById(mode.button);
  const other = ports.document.getElementById(mode.otherButton);
  if (activateWorldMapMode(ports, mode)) {
    other.classList.remove('active');
    other.style.borderColor = '';
    button.classList.add('active');
    button.style.borderColor = mode.color;
    ports.container.style.cursor = 'crosshair';
    Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [mode.label + '已开启', '信息']);
  } else {
    button.classList.remove('active');
    button.style.borderColor = '';
    ports.container.style.cursor = 'grab';
    Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [mode.label + '已关闭', '信息']);
  }
}

export function toggleWorldMapMarker(ports) {
  toggleWorldMapMode(ports, worldMapModes.marker);
}
export function toggleWorldMapTeleport(ports) {
  toggleWorldMapMode(ports, worldMapModes.teleport);
}

export function updateWorldMapFloorDisplay(ports) {
  const title = ports.document.getElementById('大地图楼层标题');
  if (title) title.textContent = `地牢地图 - 第 ${ports.state.当前查看楼层} 层`;
  ports.document.getElementById('大地图上一层按钮').disabled = worldMapFloorUnavailable(ports, -1);
  ports.document.getElementById('大地图下一层按钮').disabled = worldMapFloorUnavailable(ports, 1);
}

export function closeWorldMap(ports) {
  if (!endWorldMapSession(ports)) return;
  const transition = nextTransition(ports);
  ports.state.拖拽中 = false;
  ports.state.可能是一个点击 = false;
  ports.overlay.classList.remove('显示');
  transition.closeTimer = Reflect.apply(ports.effects.getSetTimeout(ports.actor), undefined, [
    () => {
      if (transitions.get(ports) !== transition || ports.state.可见) return;
      let button = ports.document.getElementById(worldMapModes.marker.button);
      ports.overlay.style.display = 'none';
      ports.state.标记模式 = false;
      button.classList.remove('active');
      button.style.borderColor = '';
      button = ports.document.getElementById(worldMapModes.teleport.button);
      button.classList.remove('active');
      button.style.borderColor = '';
      ports.state.传送模式 = false;
    },
    400,
  ]);
  Reflect.apply(ports.effects.getRemoveListeners(ports.actor), undefined, []);
  if (ports.state.动画帧ID) {
    Reflect.apply(ports.effects.getCancelFrame(ports.actor), undefined, [ports.state.动画帧ID]);
    ports.state.动画帧ID = null;
  }
}

const listeners = Object.freeze(
  [
    ['container', 'mousedown', 'getDragStart'],
    ['window', 'mousemove', 'getDragMove'],
    ['window', 'mouseup', 'getDragEnd'],
    ['container', 'wheel', 'getWheel', true],
    ['container', 'touchstart', 'getTouchStart', true],
    ['container', 'touchmove', 'getTouchMove', true],
    ['container', 'touchend', 'getTouchEnd'],
    ['container', 'mousemove', 'getHover'],
  ].map(Object.freeze),
);

function bindWorldMapListeners(ports, operation) {
  for (const [target, event, handler, nonPassive] of listeners) {
    // Do not cache dom: selecting its method precedes target and handler getters.
    if (operation === 'on' && nonPassive)
      ports.dom[operation](ports[target], event, ports.effects[handler](ports.actor), { passive: false });
    else ports.dom[operation](ports[target], event, ports.effects[handler](ports.actor));
  }
}
export function addWorldMapListeners(ports) {
  bindWorldMapListeners(ports, 'on');
}
export function removeWorldMapListeners(ports) {
  bindWorldMapListeners(ports, 'off');
}
