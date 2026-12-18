import { processMonsterTerrainEffect } from '../features/monsters/terrain-effects.js';
import { getNativeThornContact } from './world-actor-seed-contact.js';
import { shouldTickWorldSurvivalMonster } from './world-survival-stone.js';

const localPorts = new WeakMap();

function getPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const world = {};
    Object.defineProperties(world, {
      dungeon: { get: () => runtime.state.world.地牢 },
      monsterStatuses: { get: () => runtime.state.world.怪物状态表 },
    });

    const data = {};
    Object.defineProperties(data, {
      environments: { get: () => runtime.data.环境类型 },
      effectColorIds: { get: () => runtime.data.效果颜色编号映射 },
      effectNameIds: { get: () => runtime.data.效果名称编号映射 },
    });

    const types = {};
    Object.defineProperties(types, {
      redBlueSwitch: { get: () => runtime.types.红蓝开关 },
      greenPurpleSwitch: { get: () => runtime.types.绿紫开关 },
      fireItem: { get: () => runtime.types.火焰物品 },
      thornBush: { get: () => runtime.types.荆棘丛 },
      statusEffect: { get: () => runtime.types.状态效果 },
    });

    localPorts.set(runtime, {
      getNativeThornContact: (bush, monster) => getNativeThornContact(runtime, bush, monster),
      world,
      data,
      types,
      random: {
        getPrng() {
          return runtime.state.game.prng;
        },
      },
      effects: {
        getAddLog() {
          return runtime.rules.notifications.添加日志;
        },
        getPotionWaterEffect() {
          return runtime.rules.environment.触发药水水域效果;
        },
      },
    });
  }
  return localPorts.get(runtime);
}

export function processLocalMonsterTerrainEffect(runtime, monster) {
  if (shouldTickWorldSurvivalMonster(runtime, monster) === false) return;
  processMonsterTerrainEffect(monster, getPorts(runtime));
}
