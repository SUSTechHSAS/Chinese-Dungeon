import { attemptPlayerInteractionWithRuntime } from '../../application/player-interaction-entry.js';
import {
  bindCurrentLocalInteractionButton,
  getInteractionButtonElement,
} from '../../application/player-interaction-button.js';
/**
 * features/player/interaction
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'features/player/interaction';

export function install($game) {
  // Original statement 649, HTML line 43307
  $game.addInitializer(649, function () {
    $game.initialize('互动按钮长按定时器', null);
  });

  // Original statement 650, HTML line 43308
  $game.addInitializer(650, function () {
    $game.initialize('互动按钮触摸移动', false);
  });

  // Original statement 651, HTML line 43309
  $game.addInitializer(651, function () {
    $game.initialize('互动按钮长按已触发', false);
  });

  // Original statement 652, HTML line 43310
  $game.addInitializer(652, function () {
    $game.initialize('互动按钮', getInteractionButtonElement($game));
  });

  // Original statement 653, HTML line 43311
  $game.addInitializer(653, function () {
    bindCurrentLocalInteractionButton($game);
  });

  //修改时记得同步修改使用背包物品
  // Original statement 654, HTML line 43346
  $game.defineFunction('尝试互动', function 尝试互动(actor) {
    return attemptPlayerInteractionWithRuntime($game, actor);
  });
}
