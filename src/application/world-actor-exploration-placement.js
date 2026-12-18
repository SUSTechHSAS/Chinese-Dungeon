import { getItemPlacementPorts } from './item-placement.js';
import { isPositionAvailable } from '../features/world/item-placement.js';

export function createExplorationPlacementPorts(record) {
  const { runtime, actor } = record,
    base = getItemPlacementPorts(runtime);
  return {
    ...base,
    random: () => record.call(runtime.state.game.prng, base.legacyReceiver),
    rules: {
      getPositionAvailable: () => (x, y, considerPlayer, ignoreMonsters) => {
        record.check();
        const result = isPositionAvailable(actor, base, x, y, considerPlayer, ignoreMonsters);
        record.check();
        return result;
      },
    },
    presentation: { getDraw: () => () => record.call(runtime.rules.renderer.绘制, base.legacyReceiver) },
    effects: {
      getScheduleGridEffects:
        () =>
        (...args) =>
          record.call(runtime.rules.effects.计划显示格子特效, base.legacyReceiver, args),
    },
  };
}
