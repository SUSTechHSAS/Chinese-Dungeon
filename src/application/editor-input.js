import { createRuntimeDateNowReader } from './runtime-clock.js';
import { getLocalEditorContext } from './editor-context.js';
import { bindLocalCellReset } from './cell-reset.js';
import { handleEditorCanvasInput } from '../ui/editor/canvas-input.js';
import { clickEditorCell } from '../features/editor/edit-click.js';
import { scheduleEditorHistorySave } from '../features/editor/edit-input.js';

const localPorts = new WeakMap();

function inputEffects(runtime, actor) {
  const assertActor = (selected) => {
    if (selected !== actor) throw new TypeError('Editor input received a foreign actor');
  };
  return {
    getRender: () => runtime.rules.renderer.绘制,
    getMinimap: () => runtime.rules.minimap.绘制小地图,
    getUpdateCamera: () => runtime.rules.camera.更新视口,
    getSaveHistory: () => runtime.rules.editorHistory.保存编辑器状态,
    getSaveHistoryAsync: () => runtime.rules.editorInput.异步保存编辑器状态,
    getNotify: () => runtime.rules.notifications.显示通知,
    getPlaceItem: () => runtime.rules.placement.放置物品到单元格,
    getPlaceMonster: () => runtime.rules.placement.放置怪物到单元格,
    getResetCell: (actor) => bindLocalCellReset(runtime, actor),
    getPositionAvailable: () => runtime.rules.placement.位置是否可用,
    getCloneSceneItem: () => runtime.rules.cloning.克隆场景物品,
    getPaintBrush: () => runtime.rules.editor.笔刷绘制,
    getFillTerrain: () => runtime.rules.editor.油漆桶填充,
    getPlaceSelection: () => runtime.rules.editor.编辑器放置逻辑,
    getClickCell: () => runtime.rules.editorInput.编辑器单击处理,
    getCopyRegion: () => runtime.rules.editor.编辑器复制选区,
    getPasteRegion: () => runtime.rules.editor.编辑器粘贴选区,
    getUpdateDoorOrientations: () => runtime.rules.editor.更新所有门朝向,
    getGenerateWalls: () => runtime.rules.rooms.生成墙壁,
    getCreateRoom: () => runtime.rules.editor.创建并放置房间,
    getApplyWrench: () => runtime.rules.wrench.应用扳手规则,
    getCellEffect: () => runtime.rules.effects.计划显示格子特效,
    getCancelSchedule: () => runtime.platform.clearTimeout,
    getSchedule: () => runtime.platform.setTimeout,
    getCancelFrame: () => runtime.platform.cancelAnimationFrame,
    getRequestFrame: () => runtime.platform.requestAnimationFrame,
    getNow: () => createRuntimeDateNowReader(runtime),
    getFrameNow: () => {
      const clock = runtime.platform.performance;
      const read = clock.now;
      return () => Reflect.apply(read, clock, []);
    },
    getSetPlayerAnimation: (selected) => {
      assertActor(selected);
      return (animation) => {
        actor.playerAnimation = animation;
      };
    },
  };
}

/** The local UI uses one stable actor; explicit model ports can supply a different editor participant. */
export function getLocalEditorInputPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const context = getLocalEditorContext(runtime);
    localPorts.set(
      runtime,
      Object.create(context, {
        effects: { value: inputEffects(runtime, context.actor) },
        canvas: { get: () => runtime.view.canvas },
        gameMode: { get: () => runtime.state.game.游戏状态 },
        cameraX: { get: () => runtime.state.render.当前相机X },
        cameraY: { get: () => runtime.state.render.当前相机Y },
        cellSize: { get: () => runtime.state.game.单元格大小 },
        movementSpeed: { get: () => runtime.state.game.游戏设置.移动速度 },
        clipboard: { get: () => runtime.state.editor.编辑器剪贴板 },
        wrenchRules: { get: () => runtime.state.editor.扳手规则集 },
        wrenchSlot: { get: () => runtime.state.editor.当前扳手快捷槽 },
        previousMode: { get: () => runtime.state.editor.旧编辑器状态 },
        saveDelay: { get: () => runtime.data.EDITOR_SAVE_DEBOUNCE_DELAY },
        saveTimeout: {
          get: () => runtime.state.game.editorSaveTimeout,
          set: (value) => {
            runtime.state.game.editorSaveTimeout = value;
          },
        },
      }),
    );
  }
  return localPorts.get(runtime);
}

export function handleLocalEditorCanvasInput(runtime, clientX, clientY, phase, event) {
  return handleEditorCanvasInput(getLocalEditorInputPorts(runtime), clientX, clientY, phase, event);
}

export function clickLocalEditorCell(runtime, x, y) {
  return clickEditorCell(getLocalEditorInputPorts(runtime), x, y);
}

export function saveLocalEditorHistoryAsync(runtime) {
  return scheduleEditorHistorySave(getLocalEditorInputPorts(runtime));
}
