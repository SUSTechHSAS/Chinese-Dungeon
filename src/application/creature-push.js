import { runtimeDateNow } from './runtime-clock.js';
import { pushCreature } from '../features/world/creature-push.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  return {
    world: {
      get dungeon() {
        return runtime.state.world.地牢;
      },
      get monsterAnimationState() {
        return runtime.state.world.怪物动画状态;
      },
    },
    cellTypes: {
      get monster() {
        return runtime.data.单元格类型.怪物;
      },
    },
    placement: {
      getPositionAvailable() {
        return runtime.rules.placement.位置是否可用;
      },
    },
    notifications: {
      getAddLog() {
        return runtime.rules.notifications.添加日志;
      },
    },
    now: () => runtimeDateNow(runtime),
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function install($game) {
  // Original statement 936; source identity remains in content-manifest.json.
  $game.defineFunction('推开生物', function 推开生物(x, y) {
    return pushCreature(x, y, getPorts($game));
  });
}
