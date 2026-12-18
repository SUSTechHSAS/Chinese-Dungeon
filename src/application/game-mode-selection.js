import {
  selectCaveGameMode,
  selectDefaultGameMode,
  selectMazeGameMode,
} from '../features/game/mode-selection.js';
import { setSeedFilterButtonVisibility } from '../ui/game/mode-selection.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  return {
    world: {
      setDungeonGenerationMode: (value) => {
        runtime.state.world.地牢生成方式 = value;
      },
    },
    ui: {
      setSeedFilterVisibility: (visible) => setSeedFilterButtonVisibility(runtime.platform.document, visible),
    },
    rules: {
      hideModeMenu: () => runtime.rules.menu.隐藏游戏模式选择.call(void 0),
      showCustomGame: () => runtime.rules.customGame.显示自定义游戏界面.call(void 0),
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function selectLocalDefaultGameMode(runtime) {
  selectDefaultGameMode(getPorts(runtime));
}

export function selectLocalCaveGameMode(runtime) {
  selectCaveGameMode(getPorts(runtime));
}

export function selectLocalMazeGameMode(runtime) {
  selectMazeGameMode(getPorts(runtime));
}
