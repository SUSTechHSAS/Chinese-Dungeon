import {
  damageCentipedePart,
  removeCentipedeHead,
  removeCentipedePart,
  settleCentipedeHeadDamage,
  splitCentipedeAtDestroyedPart,
  splitCentipedeAtHalfHealth,
} from '../features/monsters/centipede-lifecycle.js';
import { removeMonsterHealthBar } from '../ui/monster-health-bar.js';
import { isRetiredMonsterWork } from './monster-work-lifetime.js';
import { captureRoomChallengeSuccession } from '../features/challenges/monster-cohort.js';
import { getWorldFloorEpoch } from './world-floor-lifetime.js';
import { shouldTickWorldSurvivalMonster } from './world-survival-stone.js';

const localPorts = new WeakMap();

function getPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const world = {};
    for (const [name, key] of [
      ['allTimers', '所有计时器'],
      ['dungeon', '地牢'],
      ['monsterStatuses', '怪物状态表'],
      ['monsterAnimations', '怪物动画状态'],
    ])
      Object.defineProperty(world, name, { get: () => runtime.state.world[key] });
    Object.defineProperty(world, 'allMonsters', {
      get: () => runtime.state.world.所有怪物,
      set: (value) => {
        runtime.state.world.所有怪物 = value;
      },
    });

    const data = {};
    Object.defineProperty(data, 'itemCellType', { get: () => runtime.data.单元格类型.物品 });

    const types = {
      isCentipedeHead: (entity) => entity instanceof runtime.types.蜈蚣怪物,
      isCentipedePart: (entity) => entity instanceof runtime.types.蜈蚣部位,
    };
    const settings = {};
    Object.defineProperty(settings, 'chineseMode', { get: () => runtime.state.game.中文模式 });

    const effects = {
      captureChallengeSuccession: (source, firstPart) =>
        captureRoomChallengeSuccession(
          {
            get world() {
              return runtime.state.world;
            },
            get types() {
              return runtime.types;
            },
            getFloorEpoch: () => getWorldFloorEpoch(runtime),
            current: () => !runtime.disposed,
          },
          source,
          firstPart,
        ),
      createHead: (configuration) => new runtime.types.蜈蚣怪物(configuration),
      createPoison: (configuration) => new runtime.types.毒气(configuration),
      getAddLog: () => runtime.rules.notifications.添加日志,
      getPlaceItem: () => runtime.rules.placement.放置物品到单元格,
      getShowNotice: () => runtime.rules.notifications.显示通知,
    };
    const monster = {
      getDrawHealthBar: (entity) => entity.绘制血条,
      getHitAnimation: (entity) => entity.触发受击动画,
      getRemoveSelf: (entity) => entity.移除自身,
      getRestoreBackground: (entity) => entity.恢复背景类型,
      getSplit: (entity) => entity.执行分裂,
      getSplitAtHalfHealth: (entity) => entity.执行半血分裂,
    };

    localPorts.set(runtime, {
      world,
      data,
      types,
      settings,
      effects,
      monster,
      ui: { removeHealthBar: removeMonsterHealthBar },
    });
  }
  return localPorts.get(runtime);
}

export function damageLocalCentipedePart(runtime, part, damage) {
  if (isRetiredMonsterWork(runtime, part) || shouldTickWorldSurvivalMonster(runtime, part) === false) return;
  return damageCentipedePart(part, damage, getPorts(runtime));
}

export function splitLocalCentipede(runtime, monster, destroyedPart) {
  if (isRetiredMonsterWork(runtime, monster) || shouldTickWorldSurvivalMonster(runtime, monster) === false)
    return;
  return splitCentipedeAtDestroyedPart(monster, destroyedPart, getPorts(runtime));
}

export function splitLocalCentipedeAtHalfHealth(runtime, monster) {
  if (isRetiredMonsterWork(runtime, monster) || shouldTickWorldSurvivalMonster(runtime, monster) === false)
    return;
  return splitCentipedeAtHalfHealth(monster, getPorts(runtime));
}

export function settleLocalCentipedeHeadDamage(runtime, monster, originalHealth) {
  if (isRetiredMonsterWork(runtime, monster) || shouldTickWorldSurvivalMonster(runtime, monster) === false)
    return;
  return settleCentipedeHeadDamage(monster, originalHealth, getPorts(runtime));
}

export function removeLocalCentipedeHead(runtime, monster) {
  if (isRetiredMonsterWork(runtime, monster) || shouldTickWorldSurvivalMonster(runtime, monster) === false)
    return;
  return removeCentipedeHead(monster, getPorts(runtime));
}

export function removeLocalCentipedePart(runtime, part, overallDeletion) {
  if (isRetiredMonsterWork(runtime, part) || shouldTickWorldSurvivalMonster(runtime, part) === false) return;
  return removeCentipedePart(part, overallDeletion, getPorts(runtime));
}
