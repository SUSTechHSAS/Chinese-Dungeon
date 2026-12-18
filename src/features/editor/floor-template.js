import { convertFloorToEditor, editorFloorNumber, markEditorStartRoomExplored } from './floor-conversion.js';

/** Return an explicit wait phase so the async legacy entry adds no await to special-floor branches. */
export function prepareEditorTemplate(ports) {
  const input = Reflect.apply(ports.effects.getPrompt(ports.actor), undefined, [
    '请输入要生成的模板地牢层数 (例如: 3):',
    '3',
  ]);
  if (input === null) return;
  const level = parseInt(input);
  if (isNaN(level) || level < 0) {
    Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [
      '请输入一个有效的非负整数层数！',
      '错误',
    ]);
    return;
  }
  if (
    !Reflect.apply(ports.effects.getConfirm(ports.actor), undefined, [
      `确定要生成第 ${level} 层的模板吗？这将覆盖当前编辑器中的所有内容。`,
    ])
  )
    return;
  Reflect.apply(ports.effects.getSaveHistory(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getResetGame(ports.actor), undefined, []);
  ports.mode = '游戏中';
  ports.world.当前层数 = level;
  if (ports.world.当前层数 === 5) Reflect.apply(ports.effects.getGenerateMaze(ports.actor), undefined, []);
  else if (ports.world.当前层数 === 10)
    Reflect.apply(ports.effects.getGenerateLibrary(ports.actor), undefined, []);
  else if (ports.world.当前层数 === 15)
    Reflect.apply(ports.effects.getGenerateBoss(ports.actor), undefined, []);
  else
    return {
      level,
      wait: true,
      pending: Reflect.apply(ports.effects.getGenerateDungeon(ports.actor), undefined, [true]),
    };
  return { level, wait: false };
}

export function completeEditorTemplate(ports, level) {
  markEditorStartRoomExplored(ports);
  convertFloorToEditor(ports);
  ports.mode = '地图编辑器';
  ports.world.当前层数 = editorFloorNumber;
  Reflect.apply(ports.effects.getPrepareRooms(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getRefreshQuickAccess(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getFillPalette(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getDrawMinimap(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getUpdateCamera(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getSaveHistory(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [`已生成第 ${level} 层地牢模板。`, '成功']);
}

/** The old save format has a fixed coordinate fallback, not a center derived from live map size. */
const legacyFloorFallbackPosition = 50;

export function createEditorFloorImport(save, floor) {
  return {
    所有传送门: save.所有传送门,
    编辑器状态数据: {},
    所有地牢层数据: { [editorFloorNumber]: floor },
    当前层数: editorFloorNumber,
    玩家: {
      x: floor.玩家初始位置?.x ?? legacyFloorFallbackPosition,
      y: floor.玩家初始位置?.y ?? legacyFloorFallbackPosition,
      属性: {},
      背包: [],
      装备: [],
    },
  };
}

export function selectEditorImportFloor(save, floorKey, ports) {
  const floor = save.所有地牢层数据[floorKey];
  const imported = createEditorFloorImport(save, floor);
  Reflect.apply(ports.effects.getSaveHistory(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getImportMap(ports.actor), undefined, [JSON.stringify(imported)]);
  Reflect.apply(ports.effects.getSetSettings(ports.actor), undefined, [save.自定义全局设置]);
  markEditorStartRoomExplored(ports);
  if (parseInt(floorKey, 10) !== editorFloorNumber) convertFloorToEditor(ports);
  ports.mode = '地图编辑器';
  ports.world.红蓝开关状态 = '红';
  ports.world.绿紫开关状态 = '绿';
  ports.world.当前层数 = editorFloorNumber;
  Reflect.apply(ports.effects.getPrepareRooms(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getCloseFloorPicker(ports.actor), undefined, []);
}
