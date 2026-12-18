export const worldMapModes = Object.freeze({
  marker: Object.freeze({
    key: '标记模式',
    other: '传送模式',
    button: '大地图标记模式按钮',
    otherButton: '大地图传送按钮',
    color: '#2196f3',
    label: '标记模式',
  }),
  teleport: Object.freeze({
    key: '传送模式',
    other: '标记模式',
    button: '大地图传送按钮',
    otherButton: '大地图标记模式按钮',
    color: '#f44336',
    label: '传送模式',
  }),
});

export function beginWorldMapSession(ports) {
  if (ports.state.可见) return false;
  if (
    (ports.customLevel || ports.mode === '编辑器游玩') &&
    ports.customSettings.禁用大地图 &&
    !ports.developer
  ) {
    Reflect.apply(ports.effects.getNotify(ports.actor), undefined, ['此关卡禁用了大地图。', '警告']);
    return false;
  }
  if (
    (ports.world.当前天气效果.includes('诡魅') || ports.world.当前天气效果.includes('深夜')) &&
    ports.mode !== '地图编辑器'
  )
    return false;
  ports.state.可见 = true;
  ports.state.当前查看楼层 = ports.world.当前层数;
  ports.state.标记模式 = false;
  ports.state.传送模式 = false;
  return true;
}

export function lockWorldMapMovement(ports) {
  ports.actor.attributes.允许移动++;
}

export function endWorldMapSession(ports) {
  if (!ports.state.可见) return false;
  ports.state.可见 = false;
  ports.actor.attributes.允许移动 = Math.max(0, ports.actor.attributes.允许移动 - 1);
  return true;
}

export function flipWorldMapMode(ports, mode) {
  ports.state[mode.key] = !ports.state[mode.key];
}

export function activateWorldMapMode(ports, mode) {
  if (!ports.state[mode.key]) return false;
  ports.state[mode.other] = false;
  return true;
}

export function switchWorldMapFloor(ports, direction) {
  let floor = ports.state.当前查看楼层 + direction;
  const target = ports.world.所有地牢层.get(floor);
  if (target && target.当前天气效果 && target.当前天气效果.includes('深夜')) {
    Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [
      `第 ${floor} 层一片漆黑，地图无法显示。`,
      '警告',
    ]);
    // A warning historically does not prohibit the switch, and callbacks can change the current floor.
    floor = ports.state.当前查看楼层 + direction;
  }
  if (floor === ports.world.当前层数 || ports.world.所有地牢层.has(floor)) {
    ports.state.当前查看楼层 = floor;
    Reflect.apply(ports.effects.getCenter(ports.actor), undefined, [false]);
    Reflect.apply(ports.effects.getUpdateFloorDisplay(ports.actor), undefined, []);
  } else {
    Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [
      `无法查看第 ${floor} 层的地图。`,
      '警告',
    ]);
  }
}

export function worldMapFloorUnavailable(ports, direction) {
  const adjacent = () => (direction < 0 ? ports.state.当前查看楼层 - 1 : ports.state.当前查看楼层 + 1);
  return !ports.world.所有地牢层.has(adjacent()) && adjacent() !== ports.world.当前层数;
}

export function drawWorldMapLoop(ports) {
  if (!ports.state.可见) return;
  Reflect.apply(ports.effects.getDrawMap(ports.actor), undefined, []);
  ports.state.动画帧ID = Reflect.apply(ports.effects.getRequestFrame(ports.actor), undefined, [
    ports.effects.getDrawLoop(ports.actor),
  ]);
}
