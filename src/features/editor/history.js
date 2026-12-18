import { getLocalEditorHistoryPorts } from '../../application/editor-history.js';
import { cloneEditorGraph } from './edit-snapshot.js';
import {
  createEditorSnapshot,
  restoreEditorSnapshot,
  saveEditorHistory,
  undoEditorHistory,
  redoEditorHistory,
} from './edit-history.js';
import { updateEditorHistoryButtons } from '../../ui/editor/history-controls.js';

/**
 * features/editor/history
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'features/editor/history';

export function install($game) {
  // Original statement 921, HTML line 56723
  $game.addInitializer(921, function () {
    $game.initialize('编辑器游玩按钮双击计时器', null);
  });

  // Original statement 922, HTML line 56724
  $game.addInitializer(922, function () {
    $game.initialize('编辑器状态备份', null);
  });

  // Original statement 923, HTML line 56725
  $game.addInitializer(923, function () {
    $game.initialize('编辑器玩家', { ...getLocalEditorHistoryPorts($game).actor.position });
  });

  // Original statement 924, HTML line 56727
  $game.defineFunction('深度克隆', function 深度克隆(源对象, 记忆 = new WeakMap()) {
    return cloneEditorGraph(源对象, 记忆, getLocalEditorHistoryPorts($game));
  });

  // Original statement 925, HTML line 56769
  $game.defineFunction('创建编辑器快照', function 创建编辑器快照() {
    return createEditorSnapshot(getLocalEditorHistoryPorts($game));
  });

  // Original statement 926, HTML line 56800
  $game.defineFunction('恢复编辑器快照', function 恢复编辑器快照(快照) {
    return restoreEditorSnapshot(快照, getLocalEditorHistoryPorts($game));
  });

  // Original statement 927, HTML line 56840
  $game.defineFunction('保存编辑器状态', function 保存编辑器状态() {
    return saveEditorHistory(getLocalEditorHistoryPorts($game));
  });

  // Original statement 928, HTML line 56856
  $game.defineFunction('undoEditorAction', function undoEditorAction() {
    return undoEditorHistory(getLocalEditorHistoryPorts($game));
  });

  // Original statement 929, HTML line 56873
  $game.defineFunction('redoEditorAction', function redoEditorAction() {
    return redoEditorHistory(getLocalEditorHistoryPorts($game));
  });

  // Original statement 930, HTML line 56889
  $game.defineFunction('updateUndoRedoButtons', function updateUndoRedoButtons() {
    return updateEditorHistoryButtons(getLocalEditorHistoryPorts($game));
  });
}
