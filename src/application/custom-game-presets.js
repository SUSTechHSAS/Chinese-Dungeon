import { applyDifficultyPreset } from '../features/game/difficulty-presets.js';

export function applyDifficultyPresetWithRuntime(runtime, preset) {
  applyDifficultyPreset(preset, () => runtime.state.game.自定义游戏设置);
  runtime.rules.customGame.显示自定义游戏界面.call(void 0);
}
