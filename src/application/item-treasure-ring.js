import { getItemOwner } from '../features/items/ownership.js';
import {
  appendTreasureRingFloorLabel,
  getTreasureRingIndicatorElement,
} from '../ui/items/treasure-ring-presentation.js';
import { getLocalActor } from './actor-directory.js';
import { resolveWorldExplorationContext } from './world-actor-exploration-lifetime.js';

const localContexts = new WeakMap();

function localTreasureRingContext(runtime) {
  if (!localContexts.has(runtime)) {
    localContexts.set(runtime, {
      actor: getLocalActor(runtime),
      ports: {
        world: {
          get floor() {
            return runtime.state.world.当前层数;
          },
          get rooms() {
            return runtime.state.world.房间列表;
          },
          get itemCellType() {
            return runtime.data.单元格类型.物品;
          },
        },
        effects: {
          getActivate: (_actor, ring) => ring.尝试生成折跃门,
          getRandom: () => runtime.state.game.prng,
          getPortalType: () => runtime.types.折跃门,
          getPlaceInRoom: () => runtime.rules.placement.放置物品到房间,
          getUpdateIndicators: () => runtime.rules.indicators.更新物体指示器,
          getRefreshEquipment: () => runtime.rules.equipment.更新装备显示,
          getNotify: () => runtime.rules.notifications.显示通知,
          getIndicator: () => getTreasureRingIndicatorElement(runtime.platform.document),
          getRemoveIndicator: (_actor, indicator) => indicator.remove,
        },
      },
    });
  }
  return localContexts.get(runtime);
}

export function resolveTreasureRingContext(item, runtime) {
  const managed = resolveWorldExplorationContext(runtime, item);
  if (managed) return managed;
  const actor = getLocalActor(runtime);
  const owner = getItemOwner(item);
  if (owner && owner !== actor) throw new TypeError('Treasure ring requires this runtime local actor');
  return localTreasureRingContext(runtime);
}

export function requireLocalTreasureRingView(item) {
  if (getItemOwner(item))
    throw new TypeError('Owned treasure ring does not support the local inventory view');
}

export function createTreasureRingDisplayElementForRuntime(runtime, item, purpose, renderBase) {
  requireLocalTreasureRingView(item);
  const element = renderBase();
  if (purpose === '装备')
    appendTreasureRingFloorLabel(element, runtime.platform.document, runtime.state.world.当前层数);
  return element;
}
