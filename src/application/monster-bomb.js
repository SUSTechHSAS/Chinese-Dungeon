import { isPositionAvailableWithActor } from './item-placement.js';
import {
  placePlayerItemNearActorForRuntime,
  placeWorldItemNearPositionForRuntime,
} from './player-item-placement.js';
import { getLocalActor } from './actor-directory.js';

const localPorts = new WeakMap();

/** Local compatibility assembly; player placement is bound to this runtime's actor only. */
export function getLocalMonsterBombPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const actor = getLocalActor(runtime);
    const assertActor = (selectedActor) => {
      if (selectedActor !== actor) throw new TypeError('Bomb-monster actor does not match runtime');
    };
    const world = {};
    for (const [name, key] of [
      ['dungeon', '地牢'],
      ['dungeonSize', '地牢大小'],
      ['floor', '当前层数'],
      ['weather', '当前天气效果'],
      ['monsterStatuses', '怪物状态表'],
    ])
      Object.defineProperty(world, name, { get: () => runtime.state.world[key] });

    const types = {};
    for (const [name, key] of [
      ['getBomb', '炸弹'],
      ['getPlacedObstacle', '已放置的障碍物'],
      ['getObsidian', '黑曜石'],
    ])
      types[name] = (selectedActor) => {
        assertActor(selectedActor);
        return runtime.types[key];
      };

    const effects = {
      getPositionAvailable: (selectedActor) => {
        assertActor(selectedActor);
        return (...args) => isPositionAvailableWithActor(runtime, selectedActor, ...args);
      },
      getPlaceItem: (selectedActor) => {
        assertActor(selectedActor);
        return runtime.rules.placement.放置物品到单元格;
      },
      getPlaceNearPlayer: (selectedActor) => {
        assertActor(selectedActor);
        return (placementActor, item) => {
          assertActor(placementActor);
          return placePlayerItemNearActorForRuntime(runtime, placementActor, item, false);
        };
      },
      getPlaceNearTarget: (selectedActor) => {
        assertActor(selectedActor);
        return (position, item) => placeWorldItemNearPositionForRuntime(runtime, position, item, false);
      },
    };
    const view = {
      getDefaultMonsterIcon: (selectedActor) => {
        assertActor(selectedActor);
        return runtime.state.render.图标映射.怪物;
      },
    };
    const platform = {
      getSetTimeout: (selectedActor) => {
        assertActor(selectedActor);
        return runtime.platform.setTimeout;
      },
    };
    localPorts.set(runtime, { actor, world, types, effects, view, platform });
  }
  return localPorts.get(runtime);
}
