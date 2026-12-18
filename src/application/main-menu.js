import {
  collectDefinitions,
  hideMainMenu,
  hideModeMenu,
  showMainMenu,
  showModeMenu,
} from '../features/menu/main-menu.js';
import { createMainMenuDomPorts, getMainMenuElement } from '../ui/menu/main-menu-view.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  return {
    state: {
      setGameMode: (value) => {
        runtime.state.game.游戏状态 = value;
      },
      setItemDefinitions: (value) => {
        runtime.state.game.所有物品定义 = value;
      },
      setDeathShown: (value) => {
        runtime.state.ui.死亡界面已显示 = value;
      },
    },
    world: {
      getDungeonFloors: () => runtime.state.world.所有地牢层,
      setMonsterDefinitions: (value) => {
        runtime.state.world.所有怪物定义 = value;
      },
    },
    dom: {
      ...createMainMenuDomPorts(() => runtime.platform.document),
      getMainMenu: () => runtime.view.主菜单容器,
      getModeMenu: () => runtime.view.游戏模式选择菜单,
    },
    platform: {
      optionalGlobal: (name) => runtime.platform.optionalGlobal(name),
      getGsap: () => runtime.platform.globals.gsap,
    },
    rules: {
      getCatalog: () => runtime.rules.catalog.获取所有可用的定义,
    },
  };
}

export function getLocalMainMenuPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function getMainMenuView(runtime, id) {
  return getMainMenuElement(runtime.platform.document, id);
}

export function collectLocalDefinitions(runtime) {
  return collectDefinitions(getLocalMainMenuPorts(runtime));
}

export function showLocalMainMenu(runtime) {
  return showMainMenu(getLocalMainMenuPorts(runtime));
}

export function hideLocalMainMenu(runtime) {
  return hideMainMenu(getLocalMainMenuPorts(runtime));
}

export function showLocalModeMenu(runtime) {
  return showModeMenu(getLocalMainMenuPorts(runtime));
}

export function hideLocalModeMenu(runtime) {
  return hideModeMenu(getLocalMainMenuPorts(runtime));
}
