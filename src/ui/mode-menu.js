/**
 * ui/mode-menu
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import {
  selectLocalCaveGameMode,
  selectLocalDefaultGameMode,
  selectLocalMazeGameMode,
} from '../application/game-mode-selection.js';
import { getGameModeView } from '../application/game-mode-views.js';
import {
  bindModeMenuOpenWithRuntime,
  bindModeMenuReturnWithRuntime,
} from '../application/mode-menu-events.js';

export const id = 'ui/mode-menu';

export function install($game) {
  // Original statement 886, HTML line 55746
  $game.addInitializer(886, function () {
    bindModeMenuOpenWithRuntime($game);
  });

  // Original statement 887, HTML line 55763
  $game.addInitializer(887, function () {
    bindModeMenuReturnWithRuntime($game);
  });

  // Original statement 888, HTML line 55770
  $game.addInitializer(888, function () {
    if ($game.view.无尽地牢按钮) {
      $game.dom.on($game.view.无尽地牢按钮, 'click', () => {
        selectLocalDefaultGameMode($game);
      });
    }
  });

  // Original statement 889, HTML line 55779
  $game.addInitializer(889, function () {
    $game.initialize('无尽洞穴按钮', getGameModeView($game, '无尽洞穴按钮'));
  });

  // Original statement 890, HTML line 55780
  $game.addInitializer(890, function () {
    if ($game.view.无尽洞穴按钮) {
      $game.dom.on($game.view.无尽洞穴按钮, 'click', () => {
        selectLocalCaveGameMode($game);
      });
    }
  });

  // Original statement 891, HTML line 55788
  $game.addInitializer(891, function () {
    $game.initialize('无尽迷宫按钮', getGameModeView($game, '无尽迷宫按钮'));
  });

  // Original statement 892, HTML line 55789
  $game.addInitializer(892, function () {
    if ($game.view.无尽迷宫按钮) {
      $game.dom.on($game.view.无尽迷宫按钮, 'click', () => {
        selectLocalMazeGameMode($game);
      });
    }
  });
}
