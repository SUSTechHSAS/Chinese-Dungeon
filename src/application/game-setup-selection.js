import { hideCustomGamePanel, showCustomGamePanel } from '../ui/custom-game-panel.js';
import { hideProfessionSelectionPanel, showProfessionSelectionPanel } from '../ui/profession-panel.js';
import { startGameForRuntime } from './game-start.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  return {
    get document() {
      return runtime.platform.document;
    },
    get customSettings() {
      return runtime.state.game.自定义游戏设置;
    },
    get generationMode() {
      return runtime.state.world.地牢生成方式;
    },
    get iconMap() {
      return runtime.state.render.图标映射;
    },
    get globals() {
      return runtime.platform.globals;
    },
    get Date() {
      return runtime.platform.window?.Date ?? Date;
    },
    get setTimeout() {
      return runtime.platform.setTimeout;
    },
    get clearTimeout() {
      return runtime.platform.clearTimeout;
    },
    optionalGlobal: (name) => runtime.platform.optionalGlobal(name),
    thisValue: (value) => runtime.compat.thisValue(value),
    on: (target, type, callback, options) => {
      runtime.dom.on(target, type, callback, options);
      return () => runtime.dom.off?.(target, type, callback, options);
    },
    applyDifficultyPreset(preset) {
      return runtime.rules.rooms.应用难度预设.call(void 0, preset);
    },
    hideCustomGame(callback) {
      return runtime.rules.customGame.隐藏自定义游戏界面.call(void 0, callback);
    },
    getShowModeSelection() {
      return runtime.rules.menu.显示游戏模式选择;
    },
    getShowProfessionSelection() {
      return runtime.rules.professions.显示职业选择界面;
    },
    hideModeSelection() {
      return runtime.rules.menu.隐藏游戏模式选择.call(void 0);
    },
    hideProfession(callback) {
      return runtime.rules.professions.隐藏职业选择界面.call(void 0, callback);
    },
    getShowCustomGame() {
      return runtime.rules.customGame.显示自定义游戏界面;
    },
    startGame(seed, profession) {
      return startGameForRuntime(runtime, [null, false, seed, profession]);
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function showCustomGameWithRuntime(runtime) {
  return showCustomGamePanel(getPorts(runtime));
}

export function hideCustomGameWithRuntime(runtime, callback) {
  return hideCustomGamePanel(getPorts(runtime), callback);
}

export function showProfessionSelectionWithRuntime(runtime, options) {
  return showProfessionSelectionPanel(getPorts(runtime), options);
}

export function hideProfessionSelectionWithRuntime(runtime, callback) {
  return hideProfessionSelectionPanel(getPorts(runtime), callback);
}
