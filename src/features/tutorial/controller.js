/**
 * features/tutorial/controller
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import {
  closeCurrentLocalTutorialReplay,
  openCurrentLocalTutorialReplay,
  renderTutorialReplayPageWithRuntime,
} from '../../application/tutorial-replay.js';
import {
  enterTutorialLayerFromLegacy,
  generateTutorialDungeonFromLegacy,
  resetTutorialPlayerFromLegacy,
  skipTutorialFromLegacy,
} from '../../application/tutorial-session.js';
import {
  closeTutorialPromptFromLegacy,
  getTutorialTextForRuntime,
  showTutorialPromptFromLegacy,
} from '../../application/tutorial-prompt.js';
import {
  getNextTutorialStageForRuntime,
  getPreviousTutorialStageForRuntime,
} from '../../application/tutorial-stage.js';

export const id = 'features/tutorial/controller';

export function install($game) {
  // Original statement 798, HTML line 52153
  $game.defineFunction('进入教程层', function 进入教程层(actor) {
    return enterTutorialLayerFromLegacy($game, actor);
  });

  // Original statement 799, HTML line 52169
  $game.defineFunction('跳过教程', function 跳过教程(actor) {
    return skipTutorialFromLegacy($game, actor);
  });

  // Original statement 800, HTML line 52185
  $game.defineFunction('重置玩家状态', function 重置玩家状态(actor) {
    return resetTutorialPlayerFromLegacy($game, actor);
  });

  // Original statement 801, HTML line 52213
  $game.defineFunction('生成教程地牢', function 生成教程地牢(actor) {
    return generateTutorialDungeonFromLegacy($game, actor);
  });

  // Original statement 802, HTML line 52329
  $game.defineFunction('显示教程提示', function 显示教程提示(强制 = false, actor) {
    return showTutorialPromptFromLegacy($game, 强制, actor);
  });

  // Original statement 803, HTML line 52352
  $game.defineFunction('打开教程回放窗口', function 打开教程回放窗口() {
    openCurrentLocalTutorialReplay($game);
  });

  // Original statement 804, HTML line 52375
  $game.defineFunction('获取上一个有效阶段', function 获取上一个有效阶段(当前阶段) {
    return getPreviousTutorialStageForRuntime($game, 当前阶段);
  });

  // Original statement 805, HTML line 52387
  $game.defineFunction('获取下一个有效阶段', function 获取下一个有效阶段(当前阶段) {
    return getNextTutorialStageForRuntime($game, 当前阶段);
  });

  // Original statement 806, HTML line 52400
  $game.defineFunction('显示回放教程页', function 显示回放教程页(阶段) {
    renderTutorialReplayPageWithRuntime($game, 阶段);
  });

  // Original statement 807, HTML line 52427
  $game.defineFunction('关闭教程回放窗口', function 关闭教程回放窗口() {
    closeCurrentLocalTutorialReplay($game);
  });

  // Original statement 808, HTML line 52436
  $game.defineFunction('获取教程文本', function 获取教程文本(阶段) {
    return getTutorialTextForRuntime($game, 阶段);
  });

  // Original statement 809, HTML line 52579
  $game.defineFunction('关闭教程提示', function 关闭教程提示(actor) {
    return closeTutorialPromptFromLegacy($game, actor);
  });
}
