import { isPlayerContext } from './context.js';

function requireCapability(ports, name) {
  if (typeof ports?.[name] !== 'function') {
    throw new TypeError(`Missing player rest capability: ${name}`);
  }
  return ports[name];
}

export function startPlayerRest(actor, ports) {
  if (!isPlayerContext(actor)) throw new TypeError('Starting rest requires an explicit player actor');

  const isNetworkGame = requireCapability(ports, 'isNetworkGame');
  const isDeathScreenVisible = requireCapability(ports, 'isDeathScreenVisible');
  const isRestDisabled = requireCapability(ports, 'isRestDisabled');
  const notify = requireCapability(ports, 'notify');
  const wait = requireCapability(ports, 'wait');
  const schedule = requireCapability(ports, 'schedule');

  if (isNetworkGame(actor)) {
    notify(actor, '联机模式禁止休息', '错误');
    return;
  }
  if (actor.isResting || actor.attributes.允许移动 > 0 || isDeathScreenVisible(actor)) return;
  if (actor.statuses.length > 0) {
    notify(actor, '你身中药水效果，无法静心休息。', '警告');
    return;
  }
  if (isRestDisabled(actor)) {
    notify(actor, '这个关卡禁用了休息功能。', '警告');
    return;
  }

  actor.isResting = true;
  notify(actor, '开始休息...', '信息');

  const restTick = () => {
    if (!actor.isResting) return;
    wait(actor);
    schedule(actor, restTick);
  };

  restTick();
}

export function stopPlayerRest(actor, ports) {
  if (!isPlayerContext(actor)) throw new TypeError('Stopping rest requires an explicit player actor');
  const cancelRestTimer = requireCapability(ports, 'cancelRestTimer');
  cancelRestTimer(actor);
  actor.isResting = false;
}
