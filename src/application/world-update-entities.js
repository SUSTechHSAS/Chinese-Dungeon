import { runtimeDateNow } from './runtime-clock.js';

import { restoreActiveMonsters } from '../features/world/network-monsters.js';
import { applyMonsterMovementEvents, applyPetMovementEvents } from '../ui/network-entity-movement.js';
import { getLocalActor } from './actor-directory.js';

const localPorts = new WeakMap();

export function getLocalWorldUpdateEntityPorts(runtime) {
  if (!localPorts.has(runtime)) {
    localPorts.set(runtime, {
      get world() {
        return runtime.state.world;
      },
      effects: {
        getRestoreMonster: () => runtime.rules.persistence.恢复怪物,
      },
      now: () => runtimeDateNow(runtime),
      getMovementDuration: () => runtime.data.怪物移动动画时长,
    });
  }
  return localPorts.get(runtime);
}

export function restoreLocalActiveMonsters(runtime, records) {
  restoreActiveMonsters(getLocalWorldUpdateEntityPorts(runtime), records);
}

export function applyLocalMonsterMovementEvents(runtime, events, previous) {
  applyMonsterMovementEvents(getLocalWorldUpdateEntityPorts(runtime), events, previous);
}

export function applyLocalPetMovementEvents(runtime, events, previous) {
  applyPetMovementEvents(getLocalActor(runtime), getLocalWorldUpdateEntityPorts(runtime), events, previous);
}
