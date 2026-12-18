import { runtimeDateNow } from './runtime-clock.js';

import { moveSynchronizedMonster } from '../features/monsters/synchronized-movement.js';
import { getLocalActor } from './actor-directory.js';

const localPorts = new WeakMap();

function getPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const actor = getLocalActor(runtime);
    const world = {};
    for (const [name, key] of [
      ['dungeon', '地牢'],
      ['dungeonSize', '地牢大小'],
      ['monsterAnimationState', '怪物动画状态'],
    ])
      Object.defineProperty(world, name, { get: () => runtime.state.world[key] });

    const data = {};
    for (const [name, key] of [
      ['wall', '墙壁'],
      ['lockedDoor', '上锁的门'],
      ['monsterCell', '怪物'],
    ])
      Object.defineProperty(data, name, { get: () => runtime.data.单元格类型[key] });

    localPorts.set(runtime, {
      actor,
      world,
      data,
      types: {
        isToggle: (item) => item instanceof runtime.types.红蓝开关 || item instanceof runtime.types.绿紫开关,
      },
      movement: {
        getTargetPosition: (monster) => {
          if (runtime.players?.localIsObserver !== true) return actor.position;
          const target = monster?.目标;
          return Number.isSafeInteger(target?.x) && Number.isSafeInteger(target?.y) ? target : actor.position;
        },
      },
      effects: {
        getAdjacentMoveCheck(selectedActor) {
          if (selectedActor !== actor)
            throw new TypeError('Synchronized monster movement requires this runtime local actor');
          return runtime.rules.portals.快速检查相邻移动;
        },
        now: () => runtimeDateNow(runtime),
      },
      monster: {
        getRestoreBackground: (monster) => monster.恢复背景类型,
        getSavePositionType: (monster) => monster.保存新位置类型,
        getUse: (toggle) => toggle.使用,
      },
    });
  }
  return localPorts.get(runtime);
}

export function moveLocalSynchronizedMonster(runtime, actor, monster) {
  const ports = getPorts(runtime);
  if (actor !== ports.actor)
    throw new TypeError('Synchronized monster movement requires this runtime local actor');
  return moveSynchronizedMonster(actor, monster, ports);
}
