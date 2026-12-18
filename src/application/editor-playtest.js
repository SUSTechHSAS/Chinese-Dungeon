import { getLocalEditorContext } from './editor-context.js';
import { getLocalPlayerFieldSetter } from './player-context.js';
import { beginEditorPlaytest, returnToEditor } from '../ui/editor/playtest-view.js';

const localPorts = new WeakMap();

function playtestEffects(runtime, actor) {
  const assertActor = (selected) => {
    if (selected !== actor) throw new TypeError('Editor playtest received a foreign actor');
  };
  return {
    getSetBackup: () => {
      const editor = runtime.state.editor;
      return (value) => {
        editor.编辑器状态备份 = value;
      };
    },
    getSetSavedPosition: () => {
      const editor = runtime.state.editor;
      return (value) => {
        editor.编辑器玩家 = value;
      };
    },
    getSetInitialAttributes: (selected) => {
      assertActor(selected);
      return getLocalPlayerFieldSetter(runtime, 'initialAttributes');
    },
    getSetInventoryCapacity: (selected) => {
      assertActor(selected);
      return getLocalPlayerFieldSetter(runtime, 'inventoryCapacity');
    },
    getProcessRooms: () => runtime.rules.editorProperties.处理房间状态,
    getExportMap: () => runtime.rules.editor.导出地图,
    getImportMap: () => runtime.rules.editor.导入地图,
    getPositionAvailable: () => runtime.rules.placement.位置是否可用,
    getRandom: () => runtime.state.game.prng,
    getNotify: () => runtime.rules.notifications.显示通知,
    getEquipment: () => runtime.rules.equipment.更新装备显示,
    getInventory: () => runtime.rules.inventory.更新背包显示,
    getCamera: () => runtime.rules.camera.更新视口,
    getLighting: () => runtime.rules.lighting.更新光源地图,
    getFov: () => runtime.rules.turns.更新洞穴视野,
    getMinimap: () => runtime.rules.minimap.绘制小地图,
    getVictory: (actor) => {
      const update = runtime.rules.victory.更新胜利条件显示;
      return (...args) => Reflect.apply(update, undefined, [actor, ...args]);
    },
    getPortals: (actor) => {
      const process = runtime.rules.portals.处理沉浸式传送门;
      return (...args) => Reflect.apply(process, undefined, [actor, ...args]);
    },
    getRender: () => runtime.rules.renderer.绘制,
    getFillInventory: () => runtime.rules.editor.填充编辑器背包,
    getQuickAccess: () => runtime.rules.editor.更新编辑器快速访问栏,
    getToolbarMode: () => runtime.rules.editor.应用编辑器工具栏模式,
    getMouseDown: () => runtime.rules.editor.编辑器鼠标按下处理,
    getMouseMove: () => runtime.rules.editor.编辑器鼠标移动处理,
    getMouseUp: () => runtime.rules.editor.编辑器鼠标抬起处理,
    getTouchStart: () => runtime.rules.editor.编辑器触摸开始处理,
    getTouchMove: () => runtime.rules.editor.编辑器触摸移动处理,
    getTouchEnd: () => runtime.rules.editor.编辑器触摸结束处理,
    getContextMenu: () => runtime.rules.editor.编辑器右键处理,
    getMapClick: () => runtime.rules.input.处理地图单击,
  };
}

/** Movement-turn statistics are a narrow participant port, not a second exposed player container. */
export function getLocalEditorPlaytestPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const actor = getLocalEditorContext(runtime).actor;
    const stats = {
      set totalMovementTurns(value) {
        actor.totalTurns = value;
      },
    };
    localPorts.set(
      runtime,
      Object.create(getLocalEditorContext(runtime), {
        effects: { value: playtestEffects(runtime, actor) },
        stats: { value: stats },
        canvas: { get: () => runtime.view.canvas },
        settings: { get: () => runtime.state.game.自定义全局设置 },
        gameMode: {
          get: () => runtime.state.game.游戏状态,
          set: (value) => {
            runtime.state.game.游戏状态 = value;
          },
        },
        temporary: {
          get: () => runtime.state.game.临时测试,
          set: (value) => {
            runtime.state.game.临时测试 = value;
          },
        },
        backup: {
          get: () => runtime.state.editor.编辑器状态备份,
          set: (value) => {
            runtime.state.editor.编辑器状态备份 = value;
          },
        },
        savedPosition: {
          get: () => runtime.state.editor.编辑器玩家,
          set: (value) => {
            runtime.state.editor.编辑器玩家 = value;
          },
        },
      }),
    );
  }
  return localPorts.get(runtime);
}

export function playFromCurrentEditorPosition(runtime) {
  return beginEditorPlaytest(getLocalEditorPlaytestPorts(runtime), false);
}

export function playFromEditorSpawn(runtime) {
  return beginEditorPlaytest(getLocalEditorPlaytestPorts(runtime), true);
}

export function returnToLocalEditor(runtime) {
  return returnToEditor(getLocalEditorPlaytestPorts(runtime));
}
