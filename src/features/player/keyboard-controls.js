import { isPlayerContext } from './context.js';

function requireCapability(ports, name) {
  const capability = ports?.[name];
  if (typeof capability !== 'function') {
    throw new TypeError(`Missing keyboard-control capability: ${name}`);
  }
  return capability;
}

function requireActor(actor) {
  if (!isPlayerContext(actor)) throw new TypeError('Keyboard controls require an explicit player actor');
  return actor;
}

function movementKeys() {
  return {
    ArrowUp: 'up',
    w: 'up',
    W: 'up',
    ArrowLeft: 'left',
    a: 'left',
    A: 'left',
    ArrowDown: 'down',
    s: 'down',
    S: 'down',
    ArrowRight: 'right',
    d: 'right',
    D: 'right',
  };
}

export function handlePlayerKeyboardDown(actor, event, ports) {
  requireActor(actor);
  const keyMap = movementKeys();
  if (
    event.key.toLowerCase() === (ports.game.游戏设置.热键绑定.等待 || ' ').toLowerCase() &&
    !ports.game.休息定时器 &&
    actor.attributes.允许移动 <= 0 &&
    !actor.isResting
  ) {
    event.preventDefault();
    requireCapability(ports, 'scheduleRest')(actor);
    return true;
  }

  if (keyMap[event.key] && actor.attributes.允许移动 <= 0) {
    const direction = keyMap[event.key];
    if (ports.setMovementKey) {
      if (!ports.setMovementKey(event, direction, true)) return 'repeated';
    } else {
      if (ports.input.移动状态[direction]) return 'repeated';
      ports.input.移动状态[direction] = true;
    }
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
      const move = requireCapability(ports, 'move');
      const movementSteps = requireCapability(ports, 'movementSteps');
      move(actor, dx, dy, !ports.immediateKeyMovement, movementSteps(actor));
    }
    requireCapability(ports, 'clearMovementStartTimer')(actor);
    requireCapability(ports, 'scheduleMovementStart')(actor);
    event.preventDefault();
    return true;
  }

  return false;
}

export function handlePlayerKeyboardUp(actor, event, ports) {
  requireActor(actor);
  const keyMap = movementKeys();
  if (event.key.toLowerCase() === (ports.game.游戏设置.热键绑定.等待 || ' ').toLowerCase()) {
    if (ports.game.休息定时器) {
      requireCapability(ports, 'clearRestTimer')(actor, ports.game.休息定时器);
      ports.game.休息定时器 = null;
      if (!actor.isResting) requireCapability(ports, 'waitLocalActor')(actor);
    }
    if (actor.isResting) requireCapability(ports, 'stopRestLocalActor')(actor);
    event.preventDefault();
  }

  if (keyMap[event.key]) {
    const direction = keyMap[event.key];
    const released = ports.setMovementKey ? ports.setMovementKey(event, direction, false) : true;
    if (!ports.setMovementKey) ports.input.移动状态[direction] = false;
    if (!released || (ports.keepOtherDirections && Object.values(ports.input.移动状态).some(Boolean))) {
      event.preventDefault();
      return true;
    }
    requireCapability(ports, 'clearMovementStartTimer')(actor);
    requireCapability(ports, 'stopMovement')(actor);
    event.preventDefault();
    return true;
  }

  return false;
}
