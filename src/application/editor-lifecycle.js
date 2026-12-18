import { getLocalEditorContext } from './editor-context.js';
import { getLocalPlayerFieldSetter } from './player-context.js';
import { cycleEditorToolbarMode } from '../features/editor/toolbar-state.js';
import { applyEditorToolbarMode, initializeEditorToolbar } from '../ui/editor/editor-toolbar.js';
import { enterEditor } from '../ui/editor/editor-setup.js';

const localPorts = new WeakMap();

function lifecycleEffects(runtime, actor) {
  const assertActor = (selected) => {
    if (selected !== actor) throw new TypeError('Editor lifecycle received a foreign actor');
  };
  return {
    getSetSpawn: (selected) => {
      assertActor(selected);
      return getLocalPlayerFieldSetter(runtime, 'spawnPosition');
    },
    getSetPlayTimer: () => {
      const editor = runtime.state.editor;
      return (value) => {
        editor.编辑器游玩按钮双击计时器 = value;
      };
    },
    getApplyToolbar: () => runtime.rules.editor.应用编辑器工具栏模式,
    getNotify: () => runtime.rules.notifications.显示通知,
    getSchedule: () => runtime.platform.setTimeout,
    getCancelSchedule: () => runtime.platform.clearTimeout,
    getPlayCurrent: () => runtime.rules.editor.从当前位置开始游玩,
    getPlaySpawn: () => runtime.rules.editor.进入编辑器游玩模式,
    getReturnEditor: () => runtime.rules.editor.返回编辑器模式,
    getGlobalSettings: () => runtime.rules.editorSettings.打开全局设置窗口,
    getUndo: () => runtime.rules.editorHistory.undoEditorAction,
    getRedo: () => runtime.rules.editorHistory.redoEditorAction,
    getHideMenu: () => runtime.rules.menu.隐藏主菜单,
    getReset: () => runtime.rules.lifecycle.重置所有游戏状态,
    getInitializeCanvas: () => runtime.rules.canvas.初始化canvas,
    getInitializeEquipment: () => runtime.rules.equipment.初始化装备系统,
    getInitializeInventory: () => runtime.rules.inventory.初始化背包事件监听,
    getInitializeToolbar: () => runtime.rules.editor.初始化编辑器工具栏,
    getCatalog: () => runtime.rules.catalog.获取所有可用的定义,
    getFillInventory: () => runtime.rules.editor.填充编辑器背包,
    getCamera: () => runtime.rules.camera.更新视口,
    getMonsterPlan: () => runtime.rules.spawning.生成怪物引入计划,
    getPlaceRoom: () => runtime.rules.rooms.放置房间,
    getGenerateWalls: () => runtime.rules.rooms.生成墙壁,
    getMinimap: () => runtime.rules.minimap.绘制小地图,
    getAnimationFrame: () => runtime.rules.renderLoop.动画帧,
    getSaveHistory: () => runtime.rules.editorHistory.保存编辑器状态,
    getHistoryButtons: () => runtime.rules.editorHistory.updateUndoRedoButtons,
    getTutorial: () => runtime.rules.editorTutorial.显示编辑器教程,
    getMapClick: () => runtime.rules.input.处理地图单击,
    getMouseDown: () => runtime.rules.editor.编辑器鼠标按下处理,
    getMouseMove: () => runtime.rules.editor.编辑器鼠标移动处理,
    getMouseUp: () => runtime.rules.editor.编辑器鼠标抬起处理,
    getTouchStart: () => runtime.rules.editor.编辑器触摸开始处理,
    getTouchMove: () => runtime.rules.editor.编辑器触摸移动处理,
    getTouchEnd: () => runtime.rules.editor.编辑器触摸结束处理,
    getContextMenu: () => runtime.rules.editor.编辑器右键处理,
  };
}

export function getLocalEditorLifecyclePorts(runtime) {
  if (!localPorts.has(runtime))
    (() => {
      const context = getLocalEditorContext(runtime);
      localPorts.set(
        runtime,
        Object.create(context, {
          effects: { value: lifecycleEffects(runtime, context.actor) },
          canvas: { get: () => runtime.view.canvas },
          initialized: { get: () => runtime.state.game.已初始化 },
          toolbarMode: {
            get: () => runtime.state.editor.编辑器工具栏模式,
            set: (value) => {
              runtime.state.editor.编辑器工具栏模式 = value;
            },
          },
          playTimer: {
            get: () => runtime.state.editor.编辑器游玩按钮双击计时器,
            set: (value) => {
              runtime.state.editor.编辑器游玩按钮双击计时器 = value;
            },
          },
          gameMode: {
            get: () => runtime.state.game.游戏状态,
            set: (value) => {
              runtime.state.game.游戏状态 = value;
            },
          },
          tutorialStage: {
            set: (value) => {
              runtime.state.game.最高教程阶段 = value;
            },
          },
        }),
      );
    })();
  return localPorts.get(runtime);
}

export function cycleLocalEditorToolbarMode(runtime) {
  return cycleEditorToolbarMode(getLocalEditorLifecyclePorts(runtime));
}
export function applyLocalEditorToolbarMode(runtime) {
  return applyEditorToolbarMode(getLocalEditorLifecyclePorts(runtime));
}
export function initializeLocalEditorToolbar(runtime) {
  return initializeEditorToolbar(getLocalEditorLifecyclePorts(runtime));
}
export function enterLocalEditor(runtime) {
  return enterEditor(getLocalEditorLifecyclePorts(runtime));
}
