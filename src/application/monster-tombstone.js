import { getLocalActor } from './actor-directory.js';

const localPorts = new WeakMap();
const damagePorts = new WeakMap();

function createLocalPorts(runtime) {
  const actor = getLocalActor(runtime);
  const requireActor = (selectedActor) => {
    if (selectedActor !== actor) {
      throw new TypeError('Tombstone operation requires this runtime local actor');
    }
  };
  return {
    actor,
    world: {
      getCell(selectedActor) {
        requireActor(selectedActor);
        return (y, x) => runtime.state.world.地牢[y][x];
      },
    },
    get data() {
      return {
        get activeMonsterState() {
          return runtime.data.怪物状态.活跃;
        },
      };
    },
    get types() {
      return { ghostServant: runtime.types.幽灵仆从 };
    },
    effects: {
      getFindPlacement(selectedActor) {
        requireActor(selectedActor);
        return runtime.rules.generation.寻找可放置位置;
      },
      getPlaceMonster(selectedActor) {
        requireActor(selectedActor);
        return runtime.rules.placement.放置怪物到单元格;
      },
      getPlanCellEffects(selectedActor) {
        requireActor(selectedActor);
        return runtime.rules.effects.计划显示格子特效;
      },
    },
  };
}

export function getLocalMonsterTombstonePorts(runtime, actor) {
  if (!localPorts.has(runtime)) localPorts.set(runtime, createLocalPorts(runtime));
  const ports = localPorts.get(runtime);
  if (actor !== ports.actor) {
    throw new TypeError('Tombstone operation requires this runtime local actor');
  }
  return ports;
}

export function getLocalMonsterTombstoneDamagePorts(runtime) {
  if (!damagePorts.has(runtime)) {
    damagePorts.set(runtime, {
      ui: {
        showNotification: (...args) => runtime.rules.notifications.显示通知.call(void 0, ...args),
      },
    });
  }
  return damagePorts.get(runtime);
}
