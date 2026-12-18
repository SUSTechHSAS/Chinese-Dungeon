import { requestNativeEquipmentToggle } from './network-equipment-intent.js';
import { getItemOwner } from '../features/items/ownership.js';
import { animateScrollAnnihilation } from '../ui/items/scroll-annihilation.js';
import { createScrollEquipmentHandler } from '../ui/items/equipment-interaction.js';
import { getScrollDisplayIcon } from '../ui/items/scroll-presentation.js';
import { bindScrollEquipmentButton } from '../ui/items/scroll-equipment.js';
import { getInventoryItemEntries } from '../ui/inventory/item-entries.js';
import { hideFloatingTooltip } from '../ui/items/tooltip-visibility.js';
import { getLocalActor } from './actor-directory.js';
import {
  resolveWorldActorScrollContext,
  runWorldActorScrollOperation,
  hasWorldActorScrollBinding,
} from './world-actor-scrolls.js';

const localAdapters = new WeakMap();
const workflowParents = new WeakMap();

function localScrollContext(runtime) {
  if (!localAdapters.has(runtime)) {
    const world = {};
    for (const [field, domain, key] of [
      ['weather', 'world', '当前天气效果'],
      ['roomMap', 'world', '房间地图'],
      ['rooms', 'world', '房间列表'],
      ['monsters', 'world', '所有怪物'],
      ['survivalChallenge', 'game', '生存挑战激活'],
      ['floor', 'world', '当前层数'],
      ['generation', 'world', '地牢生成方式'],
      ['size', 'world', '地牢大小'],
      ['dungeon', 'world', '地牢'],
      ['doors', 'world', '门实例列表'],
    ])
      Object.defineProperty(world, field, { get: () => runtime.state[domain][key] });
    Object.defineProperty(world, 'cellTypes', { get: () => runtime.data.单元格类型 });
    const presentation = {
      get document() {
        return runtime.platform.document;
      },
      get setTimeout() {
        return runtime.platform.setTimeout;
      },
    };
    localAdapters.set(runtime, {
      actor: getLocalActor(runtime),
      ports: {
        world,
        effects: {
          getUnload: (_actor, item) => item.卸下,
          getConsume: (_actor, item) => item.消耗能量,
          getName: (_actor, item) => item.获取名称,
          getUnequip: (_actor, item) => item.取消装备,
          getRemoveStatus: (_actor, status) => status.移除状态,
          getDamageMonster: (_actor, monster) => monster.受伤,
          getScrollType: () => runtime.types.卷轴类,
          getSpendEnergy: () => runtime.rules.energy.扣除能量,
          getNotify: () => runtime.rules.notifications.显示通知,
          getDestroy: () => runtime.rules.inventory.处理销毁物品,
          getRefreshInventory: () => runtime.rules.inventory.更新背包显示,
          getRefreshEquipment: () => runtime.rules.equipment.更新装备显示,
          getRender: () => runtime.rules.renderer.绘制,
          getCellEffect: () => runtime.rules.effects.计划显示格子特效,
          getFailChallenge: () => runtime.rules.challenges.处理挑战失败,
          getRandom: () => runtime.state.game.prng,
          getUpdateViewport: () => runtime.rules.camera.更新视口,
          warn: (message) => runtime.platform.console.warn(message),
          animateAnnihilation: (actor, item) => animateScrollAnnihilation(actor, item, presentation),
        },
      },
    });
  }
  return localAdapters.get(runtime);
}

export function resolveScrollContext(item, runtime) {
  const actor = getLocalActor(runtime);
  const owner = getItemOwner(item);
  if (owner && owner !== actor) return resolveWorldActorScrollContext(item, runtime);
  if (!owner && hasWorldActorScrollBinding(runtime, item) && actor.inventory.get(item.唯一标识) !== item)
    throw new TypeError('Retired world scroll is not in the local inventory');
  return localScrollContext(runtime);
}

/** Keep the unbound/local legacy path; remote public methods retain one authenticated lifetime. */
export function runScrollOperation(item, runtime, operation, action) {
  const owner = getItemOwner(item);
  if (owner && owner !== getLocalActor(runtime))
    return runWorldActorScrollOperation(item, runtime, operation, action);
  if (
    !owner &&
    hasWorldActorScrollBinding(runtime, item) &&
    getLocalActor(runtime).inventory.get(item.唯一标识) !== item
  )
    return false;
  return action(resolveScrollContext(item, runtime));
}

/** Until these UI/session workflows are actor-aware, bound items must never fall back locally. */
export function requireLocalScrollWorkflow(item, operation) {
  for (let current = item; current; current = workflowParents.get(current)) {
    if (getItemOwner(current))
      throw new TypeError(`Owned scroll does not support local workflow: ${operation}`);
  }
}

/** A temporary enchantment dialog depends on its parent as well as its own unbound lifetime. */
export function linkLocalScrollWorkflow(item, parent) {
  if (!item || typeof item !== 'object' || !parent || typeof parent !== 'object')
    throw new TypeError('Scroll workflow dependencies must be objects');
  const previous = workflowParents.get(item);
  if (previous && previous !== parent) throw new TypeError('Scroll workflow parent cannot change');
  for (let current = parent; current; current = workflowParents.get(current)) {
    if (current === item) throw new TypeError('Scroll workflow dependency cannot be cyclic');
  }
  workflowParents.set(item, parent);
}

export function guardLocalScrollHandler(item, handler) {
  return (event) => {
    requireLocalScrollWorkflow(item, '装备按钮');
    return handler(event);
  };
}

export function createScrollDisplayElementForRuntime(runtime, item, purpose, renderBase) {
  requireLocalScrollWorkflow(item, '生成显示元素');

  const element = Reflect.apply(renderBase, void 0, []);
  if (item.装备按钮) {
    bindScrollEquipmentButton(
      item.装备按钮,
      guardLocalScrollHandler(
        item,
        createScrollEquipmentHandler(item, element, {
          getEntries: () => getInventoryItemEntries(runtime.platform.document),
          requestAuthoritativeEquip: (scroll) => {
            const requested = requestNativeEquipmentToggle(runtime, scroll, scroll.装备按钮);
            return requested === null ? undefined : requested;
          },
          sendIfOnline: (scroll) => {
            if (runtime.state.network.联机模式) {
              runtime.session.send('playerAction', { type: 'equip', id: scroll.唯一标识.toString() });
            }
          },
          notify: (...args) => runtime.rules.notifications.显示通知.call(void 0, ...args),
          refreshEquipment: () => runtime.rules.equipment.更新装备显示.call(void 0),
          refreshInventory: () => runtime.rules.inventory.更新背包显示.call(void 0),
          hideTooltip: () => {
            hideFloatingTooltip(runtime.platform.document);
          },
        }),
      ),
    );
  }
  return element;
}

export function getScrollDisplayIconForRuntime(runtime, item) {
  return getScrollDisplayIcon(item, () => runtime.state.render.图标映射.卷轴);
}
