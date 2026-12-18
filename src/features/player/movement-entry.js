import { isPlayerContext } from './context.js';

export function movePlayer(actor, dx, dy, cooldown, remainingSteps, ports, options = undefined) {
  if (!isPlayerContext(actor)) throw new TypeError('Moving requires an explicit player actor');

  if (ports.getGameMode() === '地图编辑器') return ports.moveEditor(actor, dx, dy);
  if (
    actor.attributes.允许移动 > 0 ||
    (ports.getGameMode() !== '游戏中' &&
      ports.getGameMode() !== '图鉴' &&
      ports.getGameMode() !== '编辑器游玩')
  )
    return false;

  const online = ports.isOnline();
  // Recovery clears the negotiated capabilities. It must not select local authority again.
  if (online && ports.isReady?.() === false) return false;
  const intentOnly = online && ports.isAuthoritative?.() === true;
  const routeLimit = intentOnly ? options?.maxSteps : undefined;
  if (
    intentOnly &&
    (!(actor.attributes.当前生命值 > 0) ||
      !Number.isFinite(dx) ||
      !Number.isFinite(dy) ||
      (dx === 0 && dy === 0) ||
      !Number.isFinite(remainingSteps) ||
      remainingSteps <= 0)
  )
    return false;
  if (
    routeLimit !== undefined &&
    (!Number.isSafeInteger(routeLimit) ||
      routeLimit < 1 ||
      routeLimit > 512 ||
      ports.canLimitAutoMovement?.() !== true)
  )
    return false;

  // Working from the current tile has its own repeat clock. Do not spend the next walking input.
  const time = cooldown && !ports.targetsFence?.(actor, dx, dy) ? ports.now() : null;
  if (time !== null) {
    if (time - ports.getLastMoveTime() < ports.getMovementSpeed()) return;
    if (!intentOnly) ports.setLastMoveTime(time);
  }
  if (online) {
    const sent =
      routeLimit === undefined
        ? ports.sendMovement(dx, dy, intentOnly)
        : ports.sendMovement(dx, dy, intentOnly, routeLimit);
    if (sent === false) return false;
    // One input, one unit intent. Native authority owns all steps, landing, inventory and stairs.
    if (intentOnly) {
      if (time !== null) ports.setLastMoveTime(time);
      return true;
    }
  }
  if (options?.maxSteps !== undefined) {
    if (!Number.isSafeInteger(options.maxSteps) || options.maxSteps < 1 || options.maxSteps > 512) return false;
    return ports.moveActor(actor, dx, dy, remainingSteps, options.maxSteps);
  }
  return ports.moveActor(actor, dx, dy, remainingSteps);
}
