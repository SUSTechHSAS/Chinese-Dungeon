import {
  advanceResurrectionCooldown,
  attackMonsterTransmuter,
  attackResurrectionMonster,
  damageResurrectionMonster,
  recordResurrectionTarget,
  transformDollMonster,
} from '../features/monsters/resurrection.js';
import { getLocalActor } from './actor-directory.js';

const localPorts = new WeakMap();

/** Local world assembly for resurrection and monster replacement rules. */
export function getLocalMonsterResurrectionPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const actor = getLocalActor(runtime);
    const owner = (selectedActor) => {
      if (selectedActor !== actor) throw new TypeError('Monster resurrection actor does not match runtime');
    };
    const world = {};
    for (const [name, key] of [
      ['dungeon', '地牢'],
      ['dungeonSize', '地牢大小'],
      ['monsters', '所有怪物'],
      ['monsterStatuses', '怪物状态表'],
    ])
      Object.defineProperty(world, name, {
        get: () => runtime.state.world[key],
        set: (value) => {
          runtime.state.world[key] = value;
        },
      });
    const data = {
      get activeMonsterState() {
        return runtime.data.怪物状态.活跃;
      },
    };
    const types = {};
    Object.defineProperty(types, 'doll', { get: () => runtime.types.娃娃怪物 });
    Object.defineProperty(types, 'resurrector', { get: () => runtime.types.复活怪物 });
    const effects = {
      getRandom: (selectedActor) => {
        owner(selectedActor);
        return runtime.state.game.prng;
      },
      getFindPosition: (selectedActor) => {
        owner(selectedActor);
        return runtime.rules.generation.寻找可放置位置;
      },
      getPlaceMonster: (selectedActor) => {
        owner(selectedActor);
        return runtime.rules.placement.放置怪物到单元格;
      },
      getShowNotification: (selectedActor) => {
        owner(selectedActor);
        return runtime.rules.notifications.显示通知;
      },
      getLog: (selectedActor) => {
        owner(selectedActor);
        return runtime.rules.notifications.添加日志;
      },
      getPlanCellEffects: (selectedActor) => {
        owner(selectedActor);
        return runtime.rules.effects.计划显示格子特效;
      },
      getRestoreBackground: (selectedActor) => {
        owner(selectedActor);
        return (monster) => monster.恢复背景类型();
      },
    };
    localPorts.set(runtime, {
      actor,
      world,
      data,
      types,
      registry: {
        get constructors() {
          return runtime.registry.constructors;
        },
      },
      effects,
    });
  }
  return localPorts.get(runtime);
}

export {
  advanceResurrectionCooldown,
  attackMonsterTransmuter,
  attackResurrectionMonster,
  damageResurrectionMonster,
  recordResurrectionTarget,
  transformDollMonster,
};
