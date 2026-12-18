import { captureEditorSnapshot, installEditorSnapshot } from './edit-snapshot.js';

export function createEditorSnapshot(ports) {
  try {
    const current = captureEditorSnapshot(ports);
    return Reflect.apply(ports.effects.getClone(ports.actor), undefined, [current]);
  } catch (error) {
    ports.logger.error('创建编辑器快照失败:', error);
    return null;
  }
}

export function restoreEditorSnapshot(snapshot, ports) {
  if (!snapshot) {
    ports.logger.error('恢复编辑器快照失败: 无效的快照。');
    return;
  }
  try {
    installEditorSnapshot(snapshot, ports);
    Reflect.apply(ports.effects.getGenerateWalls(ports.actor), undefined, []);
    Reflect.apply(ports.effects.getRefreshQuickAccess(ports.actor), undefined, []);
    Reflect.apply(ports.effects.getRender(ports.actor), undefined, []);
  } catch (error) {
    ports.logger.error('恢复编辑器快照失败:', error);
  }
}

export function saveEditorHistory(ports) {
  const current = Reflect.apply(ports.effects.getCreateSnapshot(ports.actor), undefined, []);
  if (!current) return;
  if (ports.undoStack.length > 0 && ports.undoStack[ports.undoStack.length - 1] === current) return;
  ports.undoStack.push(current);
  if (ports.undoStack.length > ports.undoLimit) ports.undoStack.shift();
  ports.redoStack = [];
  Reflect.apply(ports.effects.getRefreshButtons(ports.actor), undefined, []);
}

function refreshHistoryNavigation(ports) {
  Reflect.apply(ports.effects.getRefreshButtons(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getDrawMinimap(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getUpdateCamera(ports.actor), undefined, [true]);
}

export function undoEditorHistory(ports) {
  if (ports.undoStack.length <= 1) {
    Reflect.apply(ports.effects.getNotify(ports.actor), undefined, ['没有更多可撤回的操作', '警告']);
    return;
  }
  const current = ports.undoStack.pop();
  ports.redoStack.push(current);
  const previous = ports.undoStack[ports.undoStack.length - 1];
  Reflect.apply(ports.effects.getRestoreSnapshot(ports.actor), undefined, [previous]);
  refreshHistoryNavigation(ports);
}

export function redoEditorHistory(ports) {
  if (ports.redoStack.length === 0) {
    Reflect.apply(ports.effects.getNotify(ports.actor), undefined, ['没有可重做的操作', '警告']);
    return;
  }
  const next = ports.redoStack.pop();
  ports.undoStack.push(next);
  Reflect.apply(ports.effects.getRestoreSnapshot(ports.actor), undefined, [next]);
  refreshHistoryNavigation(ports);
}
