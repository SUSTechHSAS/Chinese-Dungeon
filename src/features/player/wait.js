import { isPlayerContext } from './context.js';

export function waitForPlayer(actor, fromRest, ports) {
  if (!isPlayerContext(actor)) throw new TypeError('Waiting requires an explicit player actor');

  if (actor.attributes.允许移动 > 0 || ports.isDeathScreenVisible(actor)) {
    if (fromRest) ports.stopRest(actor);
    return;
  }

  if (!fromRest) actor.movementHistory.push('等待');
  ports.processTurn(actor);
  ports.updateCamera(actor);
}
