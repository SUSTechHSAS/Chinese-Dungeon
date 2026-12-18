import { getLocalEditorContext } from './editor-context.js';
import { openEditorFloorPicker, closeEditorFloorPicker } from '../ui/editor/floor-picker.js';

const localPorts = new WeakMap();

export function getLocalEditorTemplatePorts(runtime) {
  if (!localPorts.has(runtime))
    localPorts.set(
      runtime,
      Object.create(getLocalEditorContext(runtime), {
        mode: {
          get: () => runtime.state.game.游戏状态,
          set: (value) => {
            runtime.state.game.游戏状态 = value;
          },
        },
        effects: {
          value: {
            getPrompt: () => runtime.platform.prompt,
            getConfirm: () => runtime.platform.confirm,
            getNotify: () => runtime.rules.notifications.显示通知,
            getSaveHistory: () => runtime.rules.editorHistory.保存编辑器状态,
            getResetGame: () => runtime.rules.lifecycle.重置所有游戏状态,
            getGenerateMaze: () => runtime.rules.specialLevels.生成迷宫关卡,
            getGenerateLibrary: () => runtime.rules.specialLevels.生成法师图书馆,
            getGenerateBoss: () => runtime.rules.specialLevels.生成最终首领楼层,
            getGenerateDungeon: () => runtime.rules.generation.生成地牢,
            getPlaceItem: () => runtime.rules.placement.放置物品到单元格,
            getPrepareRooms: () => runtime.rules.editorProperties.处理房间状态,
            getRefreshQuickAccess: () => runtime.rules.editor.更新编辑器快速访问栏,
            getFillPalette: () => runtime.rules.editor.填充编辑器背包,
            getDrawMinimap: () => runtime.rules.minimap.绘制小地图,
            getUpdateCamera: () => runtime.rules.camera.更新视口,
            getImportMap: () => runtime.rules.editor.导入地图,
            getCloseFloorPicker: () => runtime.rules.editorSettings.关闭楼层选择窗口,
            getSetSettings: () => {
              const game = runtime.state.game;
              return (value) => {
                game.自定义全局设置 = value;
              };
            },
          },
        },
      }),
    );
  return localPorts.get(runtime);
}

export function openLocalEditorFloorPicker(runtime, serialized) {
  return openEditorFloorPicker(serialized, getLocalEditorTemplatePorts(runtime));
}

export function closeLocalEditorFloorPicker(runtime) {
  return closeEditorFloorPicker(getLocalEditorTemplatePorts(runtime));
}
