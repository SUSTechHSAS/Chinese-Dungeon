import { createRuntimeDateNowReader } from './runtime-clock.js';
import { getLocalEditorContext } from './editor-context.js';
import { bindLocalCellReset } from './cell-reset.js';
import { placeEditorSelection, rotateEditorConveyor } from '../features/editor/edit-placement.js';
import { fillEditorTerrain, paintEditorBrush } from '../features/editor/edit-paint.js';
import {
  updateEditorDoorOrientations,
  findNearestEditorRoom,
} from '../features/editor/edit-placement-doors.js';

const localPorts = new WeakMap();

function placementEffects(runtime) {
  return {
    getOpenProperties: () => runtime.rules.editorProperties.打开属性编辑器,
    getRender: () => runtime.rules.renderer.绘制,
    getSaveHistory: () => runtime.rules.editorHistory.保存编辑器状态,
    getSaveHistoryAsync: () => runtime.rules.editorInput.异步保存编辑器状态,
    getRotateConveyor: () => runtime.rules.editor.旋转传送带,
    getResetCell: (actor) => bindLocalCellReset(runtime, actor),
    getDestroyItem: () => runtime.rules.inventory.处理销毁物品,
    getNotify: () => runtime.rules.notifications.显示通知,
    getGenerateWalls: () => runtime.rules.rooms.生成墙壁,
    getFillTerrain: () => runtime.rules.editor.油漆桶填充,
    getUpdateDoorOrientations: () => runtime.rules.editor.更新所有门朝向,
    getFindNearestRoom: () => runtime.rules.editor.寻找最近的房间,
    getCloneItem: () => runtime.rules.cloning.克隆物品,
    getPlaceItem: () => runtime.rules.placement.放置物品到单元格,
    getPlaceMonster: () => runtime.rules.placement.放置怪物到单元格,
    getNow: () => createRuntimeDateNowReader(runtime),
  };
}

export function getLocalEditorPlacementPorts(runtime) {
  if (!localPorts.has(runtime)) {
    localPorts.set(
      runtime,
      Object.create(getLocalEditorContext(runtime), {
        effects: { value: placementEffects(runtime) },
        lastSwitch: {
          get: () => runtime.state.game.上次切换,
          set: (value) => {
            runtime.state.game.上次切换 = value;
          },
        },
        switchCooldown: { get: () => runtime.data.编辑器切换冷却 },
        clearMonsterFlag: {
          get: () => runtime.platform.globals.清除怪物,
          set: (value) => {
            runtime.platform.globals.清除怪物 = value;
          },
        },
      }),
    );
  }
  return localPorts.get(runtime);
}

export function updateLocalEditorDoorOrientations(runtime) {
  return updateEditorDoorOrientations(getLocalEditorPlacementPorts(runtime));
}

export function rotateLocalEditorConveyor(runtime, conveyor) {
  return rotateEditorConveyor(getLocalEditorPlacementPorts(runtime), conveyor);
}

export function fillLocalEditorTerrain(runtime, x, y, selected) {
  return fillEditorTerrain(getLocalEditorPlacementPorts(runtime), x, y, selected);
}

export function paintLocalEditorBrush(runtime, x, y) {
  return paintEditorBrush(getLocalEditorPlacementPorts(runtime), x, y);
}

export function placeLocalEditorSelection(runtime, x, y) {
  return placeEditorSelection(getLocalEditorPlacementPorts(runtime), x, y);
}

export function findLocalNearestEditorRoom(runtime, x, y) {
  return findNearestEditorRoom(getLocalEditorPlacementPorts(runtime), x, y);
}
