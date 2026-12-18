import { moveSplitMonster, splitMonster } from '../features/monsters/splitting.js';
import { getLocalActor } from './actor-directory.js';

const localPorts = new WeakMap();

/** Local compatibility assembly for the four-way split monster chain. */
export function getLocalMonsterSplittingPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const actor = getLocalActor(runtime);
    const world = {};
    Object.defineProperty(world, 'monsters', {
      get: () => runtime.state.world.所有怪物,
      set: (value) => {
        runtime.state.world.所有怪物 = value;
      },
    });
    const data = {};
    Object.defineProperty(data, 'activeMonsterState', {
      get: () => runtime.data.怪物状态.活跃,
    });
    const types = {};
    Object.defineProperty(types, 'patrolMonster', { get: () => runtime.types.巡逻怪物 });
    Object.defineProperty(types, 'splitMonster', { get: () => runtime.types.分裂怪物 });
    const owner = (selectedActor) => {
      if (selectedActor !== actor) throw new TypeError('Split-monster actor does not match runtime');
    };
    const effects = {
      getRandom: (selectedActor) => {
        owner(selectedActor);
        return runtime.state.game.prng;
      },
      getPositionAvailable: (selectedActor) => {
        owner(selectedActor);
        return runtime.rules.placement.位置是否可用;
      },
      getPlaceMonster: (selectedActor) => {
        owner(selectedActor);
        return runtime.rules.placement.放置怪物到单元格;
      },
      getPlanCellEffects: (selectedActor) => {
        owner(selectedActor);
        return runtime.rules.effects.计划显示格子特效;
      },
    };
    localPorts.set(runtime, { actor, world, data, types, effects });
  }
  return localPorts.get(runtime);
}

export { moveSplitMonster, splitMonster };
