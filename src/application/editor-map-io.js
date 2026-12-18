import { getLocalEditorContext } from './editor-context.js';
import { runtimeDateNow } from './runtime-clock.js';
import { prepareEditorRoomState, exportEditorMap, importEditorMap } from '../features/editor/map-io.js';
import { downloadEditorMap, presentImportedEditor } from '../ui/editor/map-file.js';

const localPorts = new WeakMap();

export function getLocalEditorMapPorts(runtime) {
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
        tutorialStage: {
          set: (value) => {
            runtime.state.game.最高教程阶段 = value;
          },
        },
        logger: { get: () => runtime.platform.console },
        Blob: { get: () => runtime.platform.Blob },
        URL: { get: () => runtime.platform.URL },
        now: { value: () => runtimeDateNow(runtime) },
        effects: {
          value: {
            getPrepareRooms: () => runtime.rules.editorProperties.处理房间状态,
            getSaveGame: () => runtime.rules.persistence.保存游戏状态,
            getFillPalette: () => runtime.rules.editor.填充编辑器背包,
            getNotify: () => runtime.rules.notifications.显示通知,
            getResetGame: () => runtime.rules.lifecycle.重置所有游戏状态,
            getRestoreGame: () => runtime.rules.persistence.恢复游戏状态,
            getRefreshQuickAccess: () => runtime.rules.editor.更新编辑器快速访问栏,
            getCatalog: () => runtime.rules.catalog.获取所有可用的定义,
            getUpdateCamera: () => runtime.rules.camera.更新视口,
            getDrawMinimap: () => runtime.rules.minimap.绘制小地图,
            getEnterEditor: () => runtime.rules.editor.进入地图编辑器,
            getExportMap: () => runtime.rules.editor.导出地图,
            getPresentImportedEditor: () => () => presentImportedEditor(getLocalEditorMapPorts(runtime)),
          },
        },
      }),
    );
  return localPorts.get(runtime);
}

export function prepareLocalEditorRooms(runtime) {
  return prepareEditorRoomState(getLocalEditorMapPorts(runtime));
}

export function exportLocalEditorMap(runtime) {
  return exportEditorMap(getLocalEditorMapPorts(runtime));
}

export function importLocalEditorMap(runtime, serialized) {
  return importEditorMap(serialized, getLocalEditorMapPorts(runtime));
}

export function downloadLocalEditorMap(runtime) {
  return downloadEditorMap(getLocalEditorMapPorts(runtime));
}
