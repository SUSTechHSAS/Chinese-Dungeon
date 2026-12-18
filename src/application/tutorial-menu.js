import { loadTutorialLevel } from '../features/tutorial/level-loading.js';
import {
  createTutorialMenuElementPorts,
  hideTutorialMenu,
  showTutorialMenu,
} from '../ui/tutorial-menu-view.js';
import { startGameForRuntime } from './game-start.js';

function viewPorts(runtime) {
  return {
    ...createTutorialMenuElementPorts(() => runtime.platform.document),
    hideModeMenu: () => runtime.rules.menu.隐藏游戏模式选择.call(void 0),
    getTutorials: () => runtime.data.教程关卡列表,
    startTutorial: (fileName) => runtime.rules.tutorialMenu.加载并开始教程.call(void 0, fileName),
    hasGsap: () => typeof runtime.platform.optionalGlobal('gsap') !== 'undefined',
    getGsap: () => runtime.platform.globals.gsap,
  };
}

function loadingPorts(runtime) {
  return {
    menu: {
      hide: () => runtime.rules.tutorialMenu.隐藏教程选择菜单.call(void 0),
      show: () => runtime.rules.tutorialMenu.显示教程选择菜单.call(void 0),
    },
    notifications: {
      show: (...args) => runtime.rules.notifications.显示通知.call(void 0, ...args),
    },
    fetch: (fileName) => runtime.platform.fetch.call(void 0, fileName),
    lifecycle: {
      startGame: (...args) => startGameForRuntime(runtime, args),
    },
    game: {
      setCurrentLevelSave: (value) => {
        runtime.state.game.当前关卡存档数据字符串 = value;
      },
    },
    console: {
      error: (...args) => Reflect.apply(runtime.platform.console.error, runtime.platform.console, args),
    },
  };
}

export function showTutorialMenuForRuntime(runtime) {
  showTutorialMenu(viewPorts(runtime));
}

export function hideTutorialMenuForRuntime(runtime, callback) {
  hideTutorialMenu(viewPorts(runtime), callback);
}

export function loadTutorialForRuntime(runtime, fileName) {
  return loadTutorialLevel(fileName, loadingPorts(runtime));
}
