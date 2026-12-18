/**
 * ui/game-info
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'ui/game-info';

import {
  bindGameInfoCloseButtonWithRuntime,
  bindGameInfoOverlayWithRuntime,
  bindGameInfoTitleWithRuntime,
  getCloseGameInfoButtonElementWithRuntime,
  getGameInfoOverlayElementWithRuntime,
  getGameTitleElementWithRuntime,
  hideGameInfoWithRuntime,
  showGameInfoWithRuntime,
} from '../application/game-info.js';

export function install($game) {
  // Original statement 725, HTML line 49264
  $game.defineFunction('showGameInfo', function showGameInfo() {
    return showGameInfoWithRuntime($game);
  });

  // Original statement 726, HTML line 49275
  $game.defineFunction('hideGameInfo', function hideGameInfo() {
    return hideGameInfoWithRuntime($game);
  });

  // Original statement 727, HTML line 49288
  $game.addInitializer(727, function () {
    $game.initialize('gameTitle', getGameTitleElementWithRuntime($game));
  });

  // Original statement 728, HTML line 49289
  $game.addInitializer(728, function () {
    $game.initialize('gameInfoOverlay', getGameInfoOverlayElementWithRuntime($game));
  });

  // Original statement 729, HTML line 49290
  $game.addInitializer(729, function () {
    $game.initialize('closeGameInfoBtn', getCloseGameInfoButtonElementWithRuntime($game));
  });

  // Original statement 730, HTML line 49292
  $game.addInitializer(730, function () {
    bindGameInfoTitleWithRuntime($game);
  });

  // Original statement 731, HTML line 49298
  $game.addInitializer(731, function () {
    bindGameInfoCloseButtonWithRuntime($game);
  });

  // Original statement 732, HTML line 49302
  $game.addInitializer(732, function () {
    bindGameInfoOverlayWithRuntime($game);
  });
}
