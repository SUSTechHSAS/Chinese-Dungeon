import { importPublishedLevel, resetCurrentCustomLevel } from '../features/custom-levels/loading.js';
import { startGameForRuntime } from './game-start.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  return {
    game: {
      getVersion: () => runtime.data.游戏版本,
      nextRandom: () => runtime.state.game.prng.call(void 0),
      isCustomLevel: () => runtime.state.game.是否是自定义关卡,
      getCurrentLevelSave: () => runtime.state.game.当前关卡存档数据字符串,
      setCurrentLevelSave: (value) => {
        runtime.state.game.当前关卡存档数据字符串 = value;
      },
    },
    security: {
      sign: (value) => runtime.rules.security.生成签名.call(void 0, value),
    },
    notifications: {
      show: (...args) => runtime.rules.notifications.显示通知.call(void 0, ...args),
    },
    menu: {
      showMainMenu: () => runtime.rules.menu.显示主菜单.call(void 0),
    },
    lifecycle: {
      startGame: (...args) => startGameForRuntime(runtime, args),
    },
    confirmation: {
      show: (...args) => runtime.rules.confirmation.显示自定义确认对话框.call(void 0, ...args),
    },
    settings: {
      close: () => runtime.rules.settings.关闭设置菜单.call(void 0),
    },
    platform: {
      setTimeout: (...args) => runtime.platform.setTimeout.call(void 0, ...args),
    },
    console: {
      error: (...args) => Reflect.apply(runtime.platform.console.error, runtime.platform.console, args),
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function importCustomLevelWithRuntime(runtime, serializedLevel) {
  return importPublishedLevel(serializedLevel, getPorts(runtime));
}

export function resetCustomLevelWithRuntime(runtime) {
  return resetCurrentCustomLevel(getPorts(runtime));
}
