import { exportCurrentLevelState, publishEditorLevel } from '../features/custom-levels/publishing.js';
import {
  createPublishedLevelDownloadElementPorts,
  downloadPublishedLevel,
} from '../ui/custom-level-download.js';
import { getLocalActor } from './actor-directory.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  const actor = getLocalActor(runtime);
  return {
    game: {
      getGameState: () => runtime.state.game.游戏状态,
      isDeveloperMode: () => runtime.state.game.开发者模式,
      getKnockbackSetting: () => runtime.state.game.游戏设置.受伤时击退,
    },
    editor: { getBackup: () => runtime.state.editor.编辑器状态备份 },
    player: { getInitialPosition: () => actor.spawnPosition },
    render: {
      getAnimationMode: () => runtime.state.render.切换动画,
      getCameraSize: () => runtime.state.render.相机显示边长,
    },
    notifications: {
      show: (...args) => runtime.rules.notifications.显示通知.call(void 0, ...args),
    },
    persistence: { saveGameState: () => runtime.rules.persistence.保存游戏状态.call(void 0) },
    security: { sign: (value) => runtime.rules.security.生成签名.call(void 0, value) },
    platform: { prompt: (...args) => runtime.platform.prompt.call(void 0, ...args) },
    console: {
      error: (...args) => Reflect.apply(runtime.platform.console.error, runtime.platform.console, args),
    },
    download: (payload, title, prefix) =>
      downloadPublishedLevel(payload, title, prefix, {
        ...createPublishedLevelDownloadElementPorts(() => runtime.platform.document),
        createBlob: (parts, options) => new runtime.platform.Blob(parts, options),
        createObjectURL: (blob) => runtime.platform.URL.createObjectURL(blob),
        getISOString: () => new runtime.platform.window.Date().toISOString(),
        revokeObjectURL: (url) => runtime.platform.URL.revokeObjectURL(url),
      }),
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function exportCurrentLevelStateWithRuntime(runtime) {
  return exportCurrentLevelState(getPorts(runtime));
}

export function publishEditorLevelWithRuntime(runtime) {
  return publishEditorLevel(getPorts(runtime));
}
