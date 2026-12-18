import { placeItemInRoom } from '../features/world/item-placement.js';
import { createExplorationPlacementPorts } from './world-actor-exploration-placement.js';

export function createWorldActorTreasureRingPorts(record) {
  const { runtime, actor, item } = record;
  const noop = () => record.check();
  const placePorts = createExplorationPlacementPorts(record);
  return {
    world: {
      get floor() {
        record.check();
        return record.world.当前层数;
      },
      get rooms() {
        record.check();
        return record.world.房间列表;
      },
      get itemCellType() {
        record.check();
        return runtime.data.单元格类型.物品;
      },
    },
    effects: {
      getActivate: () => (record.check(), item.尝试生成折跃门),
      getRandom: () => () => record.call(runtime.state.game.prng, undefined),
      getPortalType: () => {
        record.check();
        return runtime.types.折跃门;
      },
      getPlaceInRoom:
        () =>
        (...args) => {
          record.check();
          // Native random selection can address an absent filtered candidate. Keep the
          // draw, refuse this placement, and let the next real movement retry safely.
          if (!args[1]) return false;
          return record.call(placeItemInRoom, undefined, [placePorts, ...args]);
        },
      getUpdateIndicators: () => noop,
      getRefreshEquipment: () => noop,
      getNotify: () => noop,
      getIndicator: () => null,
      getRemoveIndicator: () => noop,
    },
  };
}
