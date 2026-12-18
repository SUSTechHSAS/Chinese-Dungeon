import { getLocalEditorContext } from './editor-context.js';
import {
  openGlobalSettings,
  closeGlobalSettings,
  saveGlobalSettings,
} from '../ui/editor/global-settings-panel.js';
import { routeEditorHudToggle } from '../features/editor/settings-actions.js';

const localPorts = new WeakMap();

export function getLocalEditorSettingsPorts(runtime) {
  if (!localPorts.has(runtime))
    localPorts.set(
      runtime,
      Object.create(getLocalEditorContext(runtime), {
        settings: { get: () => runtime.state.game.自定义全局设置 },
        gameSettings: { get: () => runtime.state.game.自定义游戏设置 },
        weatherTypes: { get: () => runtime.data.所有天气列表 },
        developerMode: { get: () => runtime.state.game.开发者模式 },
        mode: { get: () => runtime.state.game.游戏状态 },
        previousMode: { get: () => runtime.state.editor.旧编辑器状态 },
        cameraSize: {
          get: () => runtime.state.render.相机显示边长,
          set: (value) => {
            runtime.state.render.相机显示边长 = value;
          },
        },
        FileReader: { get: () => runtime.platform.FileReader },
        effects: {
          value: {
            getSetPreviousMode: () => {
              const editor = runtime.state.editor;
              return (value) => {
                editor.旧编辑器状态 = value;
              };
            },
            getRequestFrame: () => runtime.platform.requestAnimationFrame,
            getDownloadMap: () => runtime.rules.editor.下载地图文件,
            getCloseSettings: () => runtime.rules.editorSettings.关闭全局设置窗口,
            getSaveSettings: () => runtime.rules.editorSettings.保存全局设置,
            getChooseFloor: () => runtime.rules.editorSettings.显示楼层选择窗口,
            getSaveHistory: () => runtime.rules.editorHistory.保存编辑器状态,
            getImportMap: () => runtime.rules.editor.导入地图,
            getGenerateTemplate: () => runtime.rules.editor.generateDungeonTemplate,
            getNotify: () => runtime.rules.notifications.显示通知,
            getInitializeCanvas: () => runtime.rules.canvas.初始化canvas,
            getUpdateCamera: () => runtime.rules.camera.更新视口,
            getRender: () => runtime.rules.renderer.绘制,
            getToggleToolbar: () => runtime.rules.editor.切换编辑器工具栏模式,
            getToggleHud: () => runtime.rules.input.切换HUD模式,
          },
        },
      }),
    );
  return localPorts.get(runtime);
}

export function openLocalGlobalSettings(runtime) {
  return openGlobalSettings(getLocalEditorSettingsPorts(runtime));
}
export function closeLocalGlobalSettings(runtime) {
  return closeGlobalSettings(getLocalEditorSettingsPorts(runtime));
}
export function saveLocalGlobalSettings(runtime) {
  return saveGlobalSettings(getLocalEditorSettingsPorts(runtime));
}
export function toggleLocalEditorHud(runtime) {
  return routeEditorHudToggle(getLocalEditorSettingsPorts(runtime));
}
