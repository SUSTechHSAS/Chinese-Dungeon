import { startGameForActor } from './game-start.js';
import { exportSaveFile, importSaveFile } from '../features/persistence/save-files.js';
import {
  bindSaveFilePicker,
  createSaveFilePickerElementPorts,
  downloadSaveFile,
} from '../ui/persistence/save-files.js';
import { getLocalActor } from './actor-directory.js';
import { hasNativePlayerAuthority } from './network-player-lifecycle.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  const actor = getLocalActor(runtime);
  const downloadPorts = {
    get Blob() {
      return runtime.platform.Blob;
    },
    get URL() {
      return runtime.platform.URL;
    },
    get document() {
      return runtime.platform.document;
    },
    getISOString: () => new runtime.platform.window.Date().toISOString(),
  };
  return {
    actor,
    get game() {
      return runtime.state.game;
    },
    get data() {
      return runtime.data;
    },
    effects: {
      isNativePlayerAuthority: () => hasNativePlayerAuthority(runtime),
      getNotify: () => runtime.rules.notifications.显示通知,
      getSaveGame: () => runtime.rules.persistence.保存游戏状态,
      downloadSave: (_actor, value) => downloadSaveFile(value, downloadPorts),
      getStartGame:
        (selectedActor) =>
        (...args) =>
          startGameForActor(runtime, selectedActor, args),
      getInitializeEquipment: () => runtime.rules.equipment.初始化装备系统,
      getInitializeInventoryEvents: () => runtime.rules.inventory.初始化背包事件监听,
      getAnimationFrame: () => runtime.rules.renderLoop.动画帧,
      logImportError: (_actor, error) =>
        Reflect.apply(runtime.platform.console.error, runtime.platform.console, ['导入存档失败:', error]),
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function exportLocalSaveFile(runtime) {
  return exportSaveFile(getPorts(runtime));
}

export function importLocalSaveFile(runtime, saveString) {
  return importSaveFile(getPorts(runtime), saveString);
}

export function initializeLocalSaveFilePicker(runtime) {
  bindSaveFilePicker(runtime.view.读取存档按钮, {
    on: (...args) => runtime.dom.on(...args),
    ...createSaveFilePickerElementPorts(() => runtime.platform.document),
    createFileReader: () => new runtime.platform.FileReader(),
    notify: (...args) => Reflect.apply(runtime.rules.notifications.显示通知, undefined, args),
    importSave: (value) => Reflect.apply(runtime.rules.saveFiles.导入存档, undefined, [value]),
  });
}
