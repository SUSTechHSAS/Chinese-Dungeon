import { placeEditorBackground, toggleEditorForcedWalls } from './edit-placement-background.js';
import {
  deleteEditorCellContents,
  prepareEditorMonsterPlacement,
  prepareEditorItemPlacement,
  placeEditorItem,
  placeEditorMonster,
} from './edit-placement-entities.js';

function rotateDirection(item, directions, fallback) {
  const current = item.自定义数据.get('方向') || fallback;
  const index = directions.indexOf(current);
  const next = (index + 1) % directions.length;
  item.自定义数据.set('方向', directions[next]);
}

export function rotateEditorConveyor(ports, conveyor) {
  if (!(conveyor instanceof ports.types.传送带)) return;
  rotateDirection(conveyor, ['N', 'E', 'S', 'W'], 'E');
  ports.lastPlaced.conveyor = conveyor;
  Reflect.apply(ports.effects.getRender(ports.actor), undefined, []);
}

function rotateExistingArrow(ports, cell) {
  const now = Reflect.apply(ports.effects.getNow(ports.actor), undefined, []);
  if (now - ports.lastSwitch > ports.switchCooldown) {
    const arrow = cell.关联物品;
    rotateDirection(arrow, ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'], 'N');
    ports.lastPlaced.arrow = arrow;
    Reflect.apply(ports.effects.getRender(ports.actor), undefined, []);
    Reflect.apply(ports.effects.getSaveHistoryAsync(ports.actor), undefined, []);
    ports.lastSwitch = now;
  }
}

function rotateExistingConveyor(ports, cell) {
  const now = Reflect.apply(ports.effects.getNow(ports.actor), undefined, []);
  if (now - ports.lastSwitch > ports.switchCooldown) {
    Reflect.apply(ports.effects.getRotateConveyor(ports.actor), undefined, [cell.关联物品]);
    ports.lastSwitch = now;
  }
  Reflect.apply(ports.effects.getSaveHistoryAsync(ports.actor), undefined, []);
}

function openEditorRoomAt(ports, x, y) {
  const id = ports.world.房间地图[y]?.[x];
  if (id !== -1 && ports.world.房间列表[ports.world.房间列表.findIndex((item) => item?.id == id)]) {
    Reflect.apply(ports.effects.getOpenProperties(ports.actor), undefined, [
      ports.world.房间列表[ports.world.房间列表.findIndex((item) => item?.id == id)],
      x,
      y,
    ]);
  } else {
    const cell = ports.world.地牢[y]?.[x];
    if (cell) Reflect.apply(ports.effects.getOpenProperties(ports.actor), undefined, [cell, x, y]);
  }
}

function tryStackEditorItem(ports, selected, existing) {
  if (
    !(
      existing &&
      selected.可堆叠于 &&
      selected.可堆叠于(existing) &&
      existing.最大堆叠数量 > 1 &&
      existing.是否正常物品
    )
  )
    return false;
  const now = Reflect.apply(ports.effects.getNow(ports.actor), undefined, []);
  if (now - ports.lastSwitch > ports.switchCooldown) {
    const amount = Math.min(1, existing.最大堆叠数量 - existing.堆叠数量);
    if (amount > 0) {
      existing.堆叠数量 += amount;
      Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [
        `增加了 1 个 ${existing.名称}。`,
        '成功',
      ]);
      Reflect.apply(ports.effects.getSaveHistoryAsync(ports.actor), undefined, []);
      Reflect.apply(ports.effects.getRender(ports.actor), undefined, []);
      return true;
    }
    ports.lastSwitch = now;
  }
  return false;
}

function placeNewEditorSelection(ports, selected, cell, x, y) {
  const existingMonster = cell.关联怪物;
  const existingItem = cell.关联物品;
  const isMonster = selected instanceof ports.types.怪物;
  const isItem = selected instanceof ports.types.物品;
  if (isItem && tryStackEditorItem(ports, selected, existingItem)) return;
  if (isMonster) prepareEditorMonsterPlacement(ports, cell, existingMonster, existingItem);
  else if (isItem) prepareEditorItemPlacement(ports, selected, cell, existingMonster, existingItem);

  if (selected.类型 === '背景') placeEditorBackground(ports, cell, selected, x, y);
  else if (selected instanceof ports.types.物品) placeEditorItem(ports, selected, x, y);
  else if (isMonster) placeEditorMonster(ports, selected, x, y);
}

/** Precedence is intentional: room tool, inspection, rotation, deletion, walls, then replacement. */
export function placeEditorSelection(ports, x, y) {
  if (ports.editor.当前选中?.名称 === '房间编辑工具') {
    openEditorRoomAt(ports, x, y);
    return;
  }
  const selected = ports.editor.当前选中;
  const cell = ports.world.地牢[y]?.[x];
  if (!cell) return;
  if (!selected || ports.editor.模式 === '编辑') {
    Reflect.apply(ports.effects.getOpenProperties(ports.actor), undefined, [cell, x, y]);
    return;
  }
  if (selected instanceof ports.types.箭头 && cell.关联物品 instanceof ports.types.箭头) {
    rotateExistingArrow(ports, cell);
    return;
  }
  if (selected instanceof ports.types.传送带 && cell.关联物品 instanceof ports.types.传送带) {
    rotateExistingConveyor(ports, cell);
    return;
  }
  if (selected.名称 === '删除工具') deleteEditorCellContents(ports, cell, x, y);
  else if (selected.名称 === '去皮器') toggleEditorForcedWalls(ports, cell, x, y);
  else placeNewEditorSelection(ports, selected, cell, x, y);
}
