import { createRuntimeDateNowReader } from './runtime-clock.js';
import { getLocalEditorContext } from './editor-context.js';
import { bindLocalCellReset } from './cell-reset.js';
import { openPropertyEditor } from '../ui/editor/property-panel.js';

const localPorts = new WeakMap();

function editorEffects(runtime) {
  return {
    getDefinitions: () => runtime.rules.catalog.获取所有可用的定义,
    getSaveHistory: () => runtime.rules.editorHistory.保存编辑器状态,
    getSaveHistoryAsync: () => runtime.rules.editorInput.异步保存编辑器状态,
    getNotify: () => runtime.rules.notifications.显示通知,
    getClose: () => runtime.rules.editor.关闭属性编辑器,
    getOpenChildEditor: () => runtime.rules.editorProperties.打开子属性编辑器,
    getIconHTML: () => runtime.rules.icons.getIconHTML,
    getConfirm: () => runtime.platform.confirm,
    getConfirmDialog: () => runtime.rules.confirmation.显示自定义确认对话框,
    getSchedule: () => runtime.platform.setTimeout,
    getAnimationFrame: () => runtime.platform.requestAnimationFrame,
    getNow: () => createRuntimeDateNowReader(runtime),
    getRandom: () => runtime.state.game.prng,
    getLegacyThis: () => (value) => runtime.compat.thisValue(value),
    getResetCell: (actor) => bindLocalCellReset(runtime, actor),
    getClearRoom: () => runtime.rules.placement.清空房间内容,
    getGenerateChess: () => runtime.rules.chess.生成解谜棋盘,
    getGenerateJars: () => runtime.rules.generation.生成罐子房间内容,
    getGeneratePlants: () => runtime.rules.generation.生成植物房间内容,
    getGenerateLibrary: () => runtime.rules.generation.生成书库房间内容,
    getGeneratePotions: () => runtime.rules.generation.生成药水房内容,
    getGenerateSokoban: () => runtime.rules.sokoban.生成推箱子谜题,
    getGenerateWalls: () => runtime.rules.rooms.生成墙壁,
  };
}

/** One local editor adapter; no network actor is inferred from the selected object. */
export function getLocalPropertyEditorPorts(runtime) {
  if (!localPorts.has(runtime))
    localPorts.set(
      runtime,
      Object.create(getLocalEditorContext(runtime), {
        effects: { value: editorEffects(runtime) },
      }),
    );
  return localPorts.get(runtime);
}

export function openLocalPropertyEditor(runtime, source, x, y, legacyReceiver) {
  return openPropertyEditor(source, x, y, getLocalPropertyEditorPorts(runtime), legacyReceiver);
}
