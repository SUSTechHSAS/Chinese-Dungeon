import { runtimeDateNow } from './runtime-clock.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';
import { getNativeSeedPlant } from './world-actor-seed-plants.js';
import { reclaimActorSeedPlant } from './world-actor-seeds.js';

const plantPorts = new WeakMap();
const reclaimablePlants = new WeakSet();

export function markLocalPlantInteractionTarget(plant, prototype) {
  if (Object.getPrototypeOf(plant) === prototype) reclaimablePlants.add(plant);
}

function requireLocalActor(runtime, actor) {
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Plant interaction requires this runtime local actor');
}

function createPlantPorts(runtime) {
  const world = {};
  for (const [name, key] of [
    ['dungeon', '地牢'],
    ['dungeonSize', '地牢大小'],
    ['monsters', '所有怪物'],
    ['timers', '所有计时器'],
    ['monsterAnimations', '怪物动画状态'],
  ]) {
    Object.defineProperty(world, name, {
      get: () => runtime.state.world[key],
      set: (value) => {
        runtime.state.world[key] = value;
      },
    });
  }

  return {
    seedPlant: (plant) => getNativeSeedPlant(runtime, plant),
    reclaimSeedPlant: (actor, plant) => reclaimActorSeedPlant(runtime, actor, plant).used,
    world,
    types: {
      getSeedType: (kind) => runtime.types[kind],
      getActiveMonsterStatus: () => runtime.data.怪物状态.活跃,
      getMonsterCellType: () => runtime.data.单元格类型.怪物,
    },
    effects: {
      getCollect: (actor) => {
        requireLocalActor(runtime, actor);
        return runtime.rules.inventory.尝试收集物品;
      },
      getNotify: () => runtime.rules.notifications.显示通知,
      getRender: () => runtime.rules.renderer.绘制,
      getCheckLineOfSight: () => runtime.rules.pathfinding.检查视线,
      getStraightPath: () => runtime.rules.pathfinding.获取直线路径,
      getPlanCellEffects: () => runtime.rules.effects.计划显示格子特效,
    },
    monster: {
      getDamage: (monster) => monster.受伤,
      getKnockbackPosition: (monster) => monster.计算最大甩飞位置,
      getRestoreBackground: (monster) => monster.恢复背景类型,
      getSavePositionType: (monster) => monster.保存新位置类型,
      getTerrainEffects: (monster) => monster.处理地形效果,
      getHealthBar: (monster) => monster.绘制血条,
    },
    getNow: () => runtimeDateNow(runtime),
  };
}

export function getPlantWorldPorts(runtime) {
  if (!plantPorts.has(runtime)) plantPorts.set(runtime, createPlantPorts(runtime));
  return plantPorts.get(runtime);
}

export function getLocalPlantInteractionPorts(runtime, actor) {
  if (!isWorldActor(runtime, actor)) requireLocalActor(runtime, actor);
  return getPlantWorldPorts(runtime);
}

export function isLocalPlantInteractionTarget(item) {
  return item != null && reclaimablePlants.has(item);
}
