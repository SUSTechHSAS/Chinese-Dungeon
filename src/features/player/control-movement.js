import { isPlayerContext } from './context.js';

function requireCapability(ports, name) {
  const capability = ports?.[name];
  if (typeof capability !== 'function') {
    throw new TypeError(`Missing control-movement capability: ${name}`);
  }
  return capability;
}

function requireActor(actor) {
  if (!isPlayerContext(actor)) throw new TypeError('Control movement requires an explicit player actor');
  return actor;
}

function moveImmediately(actor, ports) {
  const dx = ports.input.移动状态.left
    ? -actor.attributes.移动步数
    : ports.input.移动状态.right
      ? actor.attributes.移动步数
      : 0;
  const dy = ports.input.移动状态.up
    ? -actor.attributes.移动步数
    : ports.input.移动状态.down
      ? actor.attributes.移动步数
      : 0;

  if (dx !== 0 || dy !== 0) {
    requireCapability(ports, 'move')(actor, dx, dy, true, requireCapability(ports, 'movementSteps')(actor));
  }
}

export function controlMovement(actor, ports, pc = false) {
  requireActor(actor);
  const current = () => !ports.isCurrent || ports.isCurrent();
  if (!current()) return;
  requireCapability(ports, 'clearTimeout')(ports.input.移动定时器);
  requireCapability(ports, 'clearTimeout')(ports.input.单击移动定时器);

  const immediateMove = () => {
    if (current()) moveImmediately(actor, ports);
  };
  const recordMovementTime = (time) => {
    ports.input.最后移动时间 = ports.lastSubmittedMoveTime?.() ?? time ?? requireCapability(ports, 'now')();
  };
  const continuousMove = () => {
    if (!current()) return;
    if (
      !ports.input.移动状态.left &&
      !ports.input.移动状态.right &&
      !ports.input.移动状态.up &&
      !ports.input.移动状态.down
    )
      return;

    const currentTime = requireCapability(ports, 'now')();
    if (
      currentTime - ports.input.最后移动时间 >= ports.input.移动间隔 &&
      (ports.canQueueMove?.() ?? true)
    ) {
      ports.input.长按移动 = true;
      immediateMove();
      if (!current()) return;
      recordMovementTime(currentTime);
    }
    if (!current()) return;
    requireCapability(ports, 'setMovementAnimationFrame')(continuousMove);
  };

  immediateMove();
  if (!current()) return;
  if (pc) {
    ports.input.长按移动 = true;
    recordMovementTime();
    requireCapability(ports, 'setMovementTimer')(() => {
      if (!current()) return;
      requireCapability(ports, 'cancelMovementAnimationFrame')(ports.input.移动定时器);
      if (!current()) return;
      requireCapability(ports, 'setMovementAnimationFrame')(continuousMove);
    }, 0);
  } else {
    recordMovementTime();
    requireCapability(ports, 'setMovementTimer')(() => {
      if (!current()) return;
      requireCapability(ports, 'cancelMovementAnimationFrame')(ports.input.移动定时器);
      if (!current()) return;
      requireCapability(ports, 'setMovementAnimationFrame')(continuousMove);
    }, ports.input.首次移动延迟);
  }
}

export function stopControlMovement(actor, ports) {
  requireActor(actor);
  requireCapability(ports, 'clearTimeout')(ports.input.移动定时器);
  requireCapability(ports, 'clearTimeout')(ports.input.单击移动定时器);
  requireCapability(ports, 'clearTimeout')(ports.input.开始移动定时器);
  ports.input.移动状态 = {
    up: false,
    down: false,
    left: false,
    right: false,
  };
  ports.input.长按移动 = false;
}
