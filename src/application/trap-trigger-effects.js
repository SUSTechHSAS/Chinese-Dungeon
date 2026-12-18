import { igniteTrapRoom, summonTrapMonsters } from '../features/world/trap-trigger-effects.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';

const portsByRuntime = new WeakMap();

function assertLocalActor(runtime, actor) {
  if (!actor) throw new TypeError('Trap trigger requires an explicit actor');
  if (actor !== getLocalActor(runtime) && !isWorldActor(runtime, actor))
    throw new TypeError('Trap trigger only has capabilities for the runtime local actor');
}

function createPorts(runtime) {
  return {
    actor: getLocalActor(runtime),
    world: {
      getRoomId: (y, x) => runtime.state.world.房间地图[y][x],
      getMonsterPool: () => runtime.state.world.怪物池['普通房间'],
      getCurrentFloor: () => runtime.state.world.当前层数,
      findRoom: (id) => runtime.state.world.房间列表.find((room) => room.id == id),
    },
    types: {
      getActiveMonsterState: () => runtime.data.怪物状态.活跃,
      getFireType: () => runtime.types.火焰物品,
    },
    random: () => Reflect.apply(runtime.state.game.prng, undefined, []),
    placement: {
      getMonsterInRoom: () => runtime.rules.placement.放置怪物到房间,
      getMonsterInCell: () => runtime.rules.placement.放置怪物到单元格,
      getFindPosition: () => runtime.rules.generation.寻找可放置位置,
      getPositionAvailable: () => runtime.rules.placement.位置是否可用,
      getPlaceItem: () => runtime.rules.placement.放置物品到单元格,
    },
    effects: {
      getNotify: () => runtime.rules.notifications.显示通知,
    },
  };
}

export function getLocalTrapTriggerPorts(runtime, actor) {
  assertLocalActor(runtime, actor);
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  const ports = portsByRuntime.get(runtime);
  // Another player's body springs the trap: the rule is told it is the triggering actor.
  return actor === ports.actor ? ports : { ...ports, actor };
}

export function triggerSummonTrap(runtime, actor, trap) {
  const ports = getLocalTrapTriggerPorts(runtime, actor);
  return summonTrapMonsters(actor, trap, ports);
}

export function triggerIgniteTrap(runtime, actor, trap) {
  const ports = getLocalTrapTriggerPorts(runtime, actor);
  return igniteTrapRoom(actor, trap, ports);
}
