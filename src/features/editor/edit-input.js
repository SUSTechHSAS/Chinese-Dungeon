import {
  cancelEditorPlayerFrame,
  finishEditorPlayerDrag,
  moveEditorPlayerDrag,
  renderEditorView,
  startEditorPlayerDrag,
} from './edit-player-drag.js';
import {
  finishEditorEntityDrag,
  restoreEditorEntityDrag,
  startEditorEntityDragOnMove,
} from './edit-entity-drag.js';
import { finishEditorArea, finishEditorCopySelection } from './edit-area.js';

export const editorGestureDefaults = Object.freeze({
  doubleClickMilliseconds: 300,
  doubleClickGridDistance: 1,
  clickGridDistance: 2,
});

/** Select the current history callback now, not again when the timer eventually fires. */
export function scheduleEditorHistorySave(ports) {
  Reflect.apply(ports.effects.getCancelSchedule(ports.actor), undefined, [ports.saveTimeout]);
  ports.saveTimeout = Reflect.apply(ports.effects.getSchedule(ports.actor), undefined, [
    ports.effects.getSaveHistory(ports.actor),
    ports.saveDelay,
  ]);
}

export function cancelBlockedEditorGesture(ports, phase) {
  if (phase === 'start' || phase === 'move') {
    ports.editor.正在拖拽 = false;
    ports.editor.正在划区 = false;
    ports.editor.正在复制选区 = false;
    ports.editor.正在拖拽玩家 = false;
    cancelEditorPlayerFrame(ports);
  }
}

function cancelOutsideEditorGesture(ports) {
  restoreEditorEntityDrag(ports);
  ports.editor.正在拖拽 = false;
  ports.editor.拖拽对象 = null;
  ports.editor.正在拖拽玩家 = false;
  cancelEditorPlayerFrame(ports);
  Reflect.apply(ports.effects.getRender(ports.actor), undefined, []);
}

function startEditorGesture(ports, x, y, now, pointer) {
  if (
    now - (ports.editor.上次点击时间 || 0) < editorGestureDefaults.doubleClickMilliseconds &&
    ports.editor.上次点击格子?.x === x &&
    ports.editor.上次点击格子?.y === y &&
    ports.editor.当前选中?.类型 === '背景' &&
    ports.editor.笔刷模式 === '单个'
  ) {
    ports.editor.正在划区 = true;
    ports.editor.划区起点 = { x, y };
    pointer.suppressDefault();
    return true;
  }
  if (ports.editor.当前选中?.名称 === '房间工具' || ports.editor.当前选中?.名称 === '扳手') {
    ports.editor.正在划区 = true;
    ports.editor.划区起点 = { x, y };
    ports.actor.position.x = x;
    ports.actor.position.y = y;
    return true;
  }
  ports.editor.拖拽起始坐标 = { x, y };
  const cell = ports.world.地牢[y]?.[x];
  if (x === ports.actor.position.x && y === ports.actor.position.y && ports.editor.当前选中?.名称 == null) {
    startEditorPlayerDrag(ports, pointer.clientX, pointer.clientY);
    return true;
  }
  const target = cell?.关联怪物 || cell?.关联物品;
  if (ports.editor.当前选中?.名称 === '复制工具' && !ports.clipboard) {
    ports.editor.正在复制选区 = true;
    ports.editor.复制起点 = { x, y };
    ports.actor.position.x = x;
    ports.actor.position.y = y;
    return true;
  }
  if (target && (!ports.editor.当前选中 || ports.editor.当前选中.名称 === '手形/编辑'))
    ports.editor.拖拽对象 = target;
  return false;
}

function moveEditorGesture(ports, x, y, pointer) {
  if (ports.editor.正在拖拽玩家) {
    moveEditorPlayerDrag(ports, pointer.clientX, pointer.clientY);
    return true;
  }
  startEditorEntityDragOnMove(ports, x, y);
  if (ports.editor.正在拖拽) ports.editor.拖拽当前坐标 = { x, y };
  else if (ports.editor.正在划区 || ports.editor.正在复制选区) {
    ports.actor.position.x = x;
    ports.actor.position.y = y;
  } else if (pointer.pressed && ports.editor.当前选中) {
    if (ports.editor.当前选中.类型 === '背景' && ports.editor.笔刷模式 === '笔刷') {
      Reflect.apply(ports.effects.getPaintBrush(ports.actor), undefined, [x, y]);
      Reflect.apply(ports.effects.getSaveHistoryAsync(ports.actor), undefined, []);
    } else if (
      ports.editor.当前选中 &&
      ports.editor.当前选中.名称 !== '房间工具' &&
      ports.editor.当前选中.名称 !== '复制工具'
    ) {
      Reflect.apply(ports.effects.getPlaceSelection(ports.actor), undefined, [x, y]);
      Reflect.apply(ports.effects.getSaveHistoryAsync(ports.actor), undefined, []);
    }
  }
  return false;
}

function finishEditorGesture(ports, x, y, now) {
  if (ports.editor.正在拖拽玩家) {
    finishEditorPlayerDrag(ports);
    return true;
  }
  const wasDragging = ports.editor.正在拖拽;
  const start = ports.editor.拖拽起始坐标 || { x: -1, y: -1 };
  const distance = Math.abs(x - start.x) + Math.abs(y - start.y);
  if (ports.editor.正在复制选区) finishEditorCopySelection(ports, x, y);
  else if (ports.editor.正在划区) finishEditorArea(ports, x, y);
  else if (wasDragging) finishEditorEntityDrag(ports, x, y);
  else if (
    distance < editorGestureDefaults.doubleClickGridDistance &&
    now - (ports.editor.上次点击时间 || 0) < editorGestureDefaults.doubleClickMilliseconds &&
    ports.editor.上次点击格子?.x === x &&
    ports.editor.上次点击格子?.y === y
  ) {
    ports.editor.上次点击时间 = 0;
  } else if (distance < editorGestureDefaults.clickGridDistance) {
    Reflect.apply(ports.effects.getClickCell(ports.actor), undefined, [x, y]);
  }
  if (ports.editor.当前选中?.类型 === '背景')
    Reflect.apply(ports.effects.getGenerateWalls(ports.actor), undefined, []);
  ports.editor.正在拖拽 = false;
  ports.editor.拖拽对象 = null;
  ports.editor.拖拽当前坐标 = null;
  ports.editor.上次点击时间 = now;
  ports.editor.上次点击格子 = { x, y };
  return false;
}

/** Ordered flags preserve overlapping legacy gestures; UI event/DOM access stays outside the model. */
export function handleEditorGesture(ports, x, y, phase, pointer) {
  const now = Reflect.apply(ports.effects.getNow(ports.actor), undefined, []);
  if (
    !ports.editor.正在拖拽玩家 &&
    (x < 0 || x >= ports.world.地牢大小 || y < 0 || y >= ports.world.地牢大小)
  ) {
    cancelOutsideEditorGesture(ports);
    return;
  }
  if (phase === 'start') {
    if (startEditorGesture(ports, x, y, now, pointer)) return;
  } else if (phase === 'move') {
    if (moveEditorGesture(ports, x, y, pointer)) return;
  } else if (phase === 'end') {
    if (finishEditorGesture(ports, x, y, now)) return;
  }
  renderEditorView(ports);
}
