import { getLocalGameEventForRuntime } from './game-events.js';
import { adoptLocalInventoryItem } from './owned-local-items.js';
import { collectPlayerItem, destroyPlayerItem } from '../features/inventory/actor-items.js';
import { dropPlayerItem } from '../features/inventory/actor-dropping.js';
import { sortPlayerInventory } from '../features/inventory/actor-inventory.js';
import { animateItemRemoval } from '../ui/items/item-removal.js';
import { hideFloatingTooltip } from '../ui/items/tooltip-visibility.js';
import { getLocalPlayerItemActorCallback } from './player-item-use.js';
import {
  createActorInventoryEffects,
  inventoryCapabilityNames,
  registerInventoryCapabilityProvider,
  resolveInventoryCapabilityProvider,
} from './player-inventory-selectors.js';
import { getLocalActor } from './actor-directory.js';
import { ActorDirectory } from '../core/player-directory.js';
import { collectActorPetBundle, dropActorPetBundle } from './world-actor-pet-items.js';
import { destroyActorPetBundle } from './world-actor-pet-destruction.js';
import { capturePickupCollection, capturePickupStackMethod } from './pickup-animation.js';
import { hasNativePlayerAuthority } from './network-player-lifecycle.js';

const localAdapters = new WeakMap();
const localCapabilities = new WeakMap();

function sendInventorySort(runtime, silent = false) {
  runtime.session.send('playerAction', {
    type: 'sortInventory',
    ...(hasNativePlayerAuthority(runtime) ? { silent: Boolean(silent) } : {}),
  });
}

function localItemPorts(runtime) {
  if (!localAdapters.has(runtime)) {
    const presentation = {
      get document() {
        return runtime.platform.document;
      },
      get setTimeout() {
        return runtime.platform.setTimeout;
      },
    };
    localAdapters.set(runtime, {
      world: {
        get size() {
          return runtime.state.world.地牢大小;
        },
        get dungeon() {
          return runtime.state.world.地牢;
        },
      },
      effects: {
        adoptCollectedItem: (actor, item) => adoptLocalInventoryItem(runtime, actor, item),
        getOnCollect: (_actor, item) => item.当被收集,
        collectTarget: () => '玩家',
        getCanStack: (actor, item) => capturePickupStackMethod(runtime, actor, item, item.可堆叠于),
        getItemName: (_actor, item) => item.获取名称,
        getDestroyItem: (_actor, item) => item.安全销毁,
        getOnDrop: (actor, item) => getLocalPlayerItemActorCallback(runtime, actor, item, '当被丢弃'),
        getUnequip: (actor, item) => getLocalPlayerItemActorCallback(runtime, actor, item, '取消装备'),
        getRefreshPet: (_actor, item) => item.更新宠物管理窗口,
        getPetType: () => runtime.types.宠物,
        getDeployedPets: (actor) => (runtime.players instanceof ActorDirectory ? actor.activePets : []),
        getCollect: () => runtime.rules.inventory.尝试收集物品,
        getCollectionEffect: () => runtime.rules.inventory.显示收集特效,
        getEvent: (actor) => getLocalGameEventForRuntime(runtime, actor),
        getRefreshInventory: () => runtime.rules.inventory.更新背包显示,
        getRefreshEquipment: () => runtime.rules.equipment.更新装备显示,
        getLog: () => runtime.rules.notifications.添加日志,
        getNotify: () => runtime.rules.notifications.显示通知,
        getPositionAvailable: () => runtime.rules.placement.位置是否可用,
        getCanMove: () => runtime.rules.movement.检查移动可行性,
        getPlaceItem: () => runtime.rules.placement.放置物品到单元格,
        getCheckEasterEgg: () => runtime.rules.easterEggs.检查Q字形彩蛋,
        getRender: () => runtime.rules.renderer.绘制,
        getConfirm: () => runtime.platform.confirm,
        getDisplayElement: (_actor, item) => item.显示元素,
        textMode: () => runtime.state.game.中文模式,
        terminalMode: () => runtime.state.game.命令行模式开启,
        easterEggTriggered: () => runtime.state.game.彩蛋1触发,
        playCollectSound: () => runtime.data.音效管理器.播放音效('收集物品'),
        hideTooltip: () => {
          hideFloatingTooltip(runtime.platform.document);
        },
        animateRemoval: (_actor, item, element, direct) =>
          animateItemRemoval(presentation, item, element, direct),
      },
    });
  }
  return localAdapters.get(runtime);
}

function getLocalInventoryCapabilities(runtime) {
  if (!localCapabilities.has(runtime)) {
    const actor = getLocalActor(runtime);
    const ports = localItemPorts(runtime);
    const capabilities = {
      collectItem: (selectedActor, item, direct) => {
        if (selectedActor !== actor) throw new TypeError('Local inventory adapter received a foreign actor');
        return capturePickupCollection(runtime, actor, item, () =>
          collectActorPetBundle(runtime, actor, item, direct, ports.effects),
        );
      },
      destroyItem: (selectedActor, id, direct) => {
        if (selectedActor !== actor) throw new TypeError('Local inventory adapter received a foreign actor');
        return runtime.players instanceof ActorDirectory
          ? destroyActorPetBundle(runtime, actor, id, direct, ports.effects)
          : destroyPlayerItem(actor, id, direct, ports.effects);
      },
      dropItem: (selectedActor, id) => {
        if (selectedActor !== actor) throw new TypeError('Local inventory adapter received a foreign actor');
        return runtime.players instanceof ActorDirectory
          ? dropActorPetBundle(runtime, actor, id, ports.world, ports.effects)
          : dropPlayerItem(actor, id, ports.world, ports.effects);
      },
      sortInventory: (selectedActor, silent) => {
        if (selectedActor !== actor) throw new TypeError('Local inventory adapter received a foreign actor');
        return sortPlayerInventory(actor, silent, {
          refreshInventory: () => runtime.rules.inventory.更新背包显示.call(void 0),
          notify: (...args) => runtime.rules.notifications.显示通知.call(void 0, ...args),
        });
      },
    };
    localCapabilities.set(runtime, { actor, capabilities });
  }
  return localCapabilities.get(runtime);
}

/** Execute one inventory operation for an explicit actor. */
export function runActorInventoryOperation(runtime, actor, operation, ...args) {
  if (actor == null) throw new TypeError('Inventory operation requires an explicit actor');
  if (!inventoryCapabilityNames.includes(operation))
    throw new TypeError('Unknown inventory operation: ' + String(operation));
  const local = getLocalActor(runtime);
  if (actor === local) {
    if (operation === 'dropItem' && runtime.state.network?.联机模式) {
      return runtime.session.send('playerAction', { type: 'drop', id: args[0].toString() }) !== false;
    }
    if (operation === 'sortInventory' && runtime.state.network?.联机模式) {
      sendInventorySort(runtime, args[0]);
      return;
    }
    return getLocalInventoryCapabilities(runtime).capabilities[operation](actor, ...args);
  }
  const provider = resolveInventoryCapabilityProvider(runtime, actor, local);
  if (!provider) {
    runtime.platform?.console?.warn?.('背包操作拒绝未装配的 actor capability: ' + String(actor?.id));
    return false;
  }
  try {
    return createActorInventoryEffects(actor, provider, [operation])[operation](...args);
  } catch (error) {
    runtime.platform?.console?.warn?.('背包操作拒绝 actor capability: ' + String(error?.message || error));
    return false;
  }
}

/** Preserve omitted-actor compatibility while keeping local selection in application composition. */
export function runInventoryOperationWithLocalFallback(runtime, actor, operation, ...args) {
  return runActorInventoryOperation(runtime, actor ?? getLocalActor(runtime), operation, ...args);
}

/** Preserve legacy offline/online routing before resolving an omitted local actor. */
export function sortInventoryCommandWithRuntime(runtime, noPrompt = false, actor = null) {
  if (actor == null && runtime.state.network.联机模式) {
    sendInventorySort(runtime, noPrompt);
    return;
  }
  return runActorInventoryOperation(runtime, actor ?? getLocalActor(runtime), 'sortInventory', noPrompt);
}

export function registerActorInventoryCapabilityProvider(runtime, actor, capabilities) {
  return registerInventoryCapabilityProvider(runtime, actor, capabilities);
}

export function collectLocalPlayerItem(runtime, item, direct) {
  return runActorInventoryOperation(runtime, getLocalActor(runtime), 'collectItem', item, direct);
}

export function destroyLocalPlayerItem(runtime, id, direct) {
  return runActorInventoryOperation(runtime, getLocalActor(runtime), 'destroyItem', id, direct);
}

export function dropLocalPlayerItem(runtime, id) {
  return runActorInventoryOperation(runtime, getLocalActor(runtime), 'dropItem', id);
}

export const collectActorInventoryItem = (runtime, actor, item, direct) =>
  runActorInventoryOperation(runtime, actor, 'collectItem', item, direct);
export const destroyActorInventoryItem = (runtime, actor, id, direct) =>
  runActorInventoryOperation(runtime, actor, 'destroyItem', id, direct);
export const dropActorInventoryItem = (runtime, actor, id) =>
  runActorInventoryOperation(runtime, actor, 'dropItem', id);
export const sortActorInventory = (runtime, actor, silent = false) =>
  runActorInventoryOperation(runtime, actor, 'sortInventory', silent);
