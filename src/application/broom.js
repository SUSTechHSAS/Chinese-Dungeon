import { getItemOwner } from '../features/items/ownership.js';
import { findNearestBroomMonster, useBroom } from '../features/combat/broom.js';
import { resolveWeaponContext } from './weapon-domain.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';

const broomPortsByRuntime = new WeakMap();

function requireLocalActor(runtime, actor) {
  if (!actor || (actor !== getLocalActor(runtime) && !isWorldActor(runtime, actor)))
    throw new TypeError('Broom requires this runtime local actor');
}

function createScope(runtime, actor, item) {
  requireLocalActor(runtime, actor);
  const owner = getItemOwner(item);
  if (owner && owner !== actor) throw new TypeError('Broom item belongs to another actor');

  const context = resolveWeaponContext(item, runtime);
  if (context.actor !== actor) throw new TypeError('Broom requires this runtime local actor');
  const ports = context.ports;
  const extendedPorts = Object.create(ports);
  Object.defineProperties(extendedPorts, {
    getBroomMonsters: {
      value: () => runtime.state.world.所有怪物,
    },
    getBroomCell: {
      value: (y, x) => runtime.state.world.地牢[y]?.[x],
    },
  });

  return Object.freeze({
    actor,
    item,
    ports: extendedPorts,
    check() {
      if (getItemOwner(item) !== owner) throw new TypeError('Broom item ownership changed');
      if (owner && owner !== actor) throw new TypeError('Broom item belongs to another actor');
    },
  });
}

export function findNearestBroomMonsterForRuntime(runtime, actor, item, user) {
  return findNearestBroomMonster(actor, createScope(runtime, actor, item), user);
}

export function useBroomForRuntime(runtime, actor, item, targets, paths, user, selectNearest) {
  const scope = createScope(runtime, actor, item);
  const selectedUser = user === undefined ? actor.position : user;
  return useBroom(actor, scope, targets, paths, selectedUser, selectNearest);
}
