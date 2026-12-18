import { checkVictoryConditions } from '../features/player/victory-conditions.js';
import { getLocalActor } from './actor-directory.js';

const portsByRuntime = new WeakMap();

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) {
    portsByRuntime.set(runtime, {
      getConditions: () => runtime.state.game.自定义全局设置.胜利条件,
      showNotification: (...args) => runtime.rules.notifications.显示通知.call(void 0, ...args),
      showVictory: () => {
        runtime.rules.victory.显示胜利界面.call(void 0);
      },
    });
  }
  return portsByRuntime.get(runtime);
}

export function checkLocalVictoryConditions(runtime, actor) {
  if (actor == null) throw new TypeError('Victory conditions require an explicit actor');
  const ports = getPorts(runtime);
  checkVictoryConditions(actor, ports.getConditions(), ports);
}

export function checkCurrentLocalVictoryConditions(runtime) {
  return checkLocalVictoryConditions(runtime, getLocalActor(runtime));
}
