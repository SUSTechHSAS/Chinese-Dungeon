import { initializeNetworkSocket } from '../../application/network-socket-events.js';

/** integrations/multiplayer/socket-events: injected runtime module. */
export const id = 'integrations/multiplayer/socket-events';

export function install($game) {
  // Original statement 1076, HTML line 68194
  $game.defineFunction('初始化Socket连接', function 初始化Socket连接(url, playerCreation = undefined) {
    return initializeNetworkSocket($game, url, playerCreation);
  });
}
