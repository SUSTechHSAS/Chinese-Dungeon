import { getLocalPlayerTargetQuery } from './player-navigation.js';
import { useEquippedPlayerItem, useInventoryPlayerItem } from '../features/inventory/actor-item-use.js';
import { hideFloatingTooltip } from '../ui/items/tooltip-visibility.js';
import { getLocalActor } from './actor-directory.js';
import { assertItemOwner } from '../features/items/ownership.js';
import { ActorDirectory } from '../core/player-directory.js';
import { beginActorObstaclePlacement, isNativePortableObstacle } from './world-actor-obstacles.js';
import { ITEM_USE_MODE_CAPABILITY } from '../features/network/action-parity.js';
import {
  beginNetworkSniperAim,
  isNetworkSniperItem,
  beginNetworkTranslocationAim,
  isNetworkTranslocationItem,
} from './network-sniper-targeting.js';

const localAdapters = new WeakMap();
const registeredLocalUses = new WeakMap();
const registeredLocalActorCallbacks = new WeakMap();

export function registerLocalPlayerItemUse(runtime, item, method, positionMode) {
  let methods = registeredLocalUses.get(runtime);
  if (!methods) {
    methods = new WeakMap();
    registeredLocalUses.set(runtime, methods);
  }
  methods.set(item, { method, positionMode });
}

/** Register only the exact item callbacks that require a local actor beyond `使用`. */
export function registerLocalPlayerItemActorCallback(runtime, item, name, method) {
  if (typeof method !== 'function') throw new TypeError(`Local actor callback ${name} must be a function`);
  let callbacksByItem = registeredLocalActorCallbacks.get(runtime);
  if (!callbacksByItem) {
    callbacksByItem = new WeakMap();
    registeredLocalActorCallbacks.set(runtime, callbacksByItem);
  }
  let callbacks = callbacksByItem.get(item);
  if (!callbacks) {
    callbacks = new Map();
    callbacksByItem.set(item, callbacks);
  }
  callbacks.set(name, method);
}

/** UI dispatch can identify registered actor items without probing runtime type getters. */
export function isLocalPlayerItemActor(runtime, item) {
  return registeredLocalActorCallbacks.get(runtime)?.has(item) ?? false;
}

/** Generic inventory/equipment operations append actor only for an unchanged registered callback. */
export function getLocalPlayerItemActorCallback(runtime, actor, item, name) {
  const method = item[name];
  const registered = registeredLocalActorCallbacks.get(runtime)?.get(item)?.get(name);
  if (registered !== method) return method;
  return (...args) => Reflect.apply(method, item, [...args, actor]);
}

/** Resolve an item's registered actor-aware use without changing replaced methods. */
export function getLocalPlayerItemUse(runtime, actor, item) {
  const method = item.使用;
  const registered = registeredLocalUses.get(runtime)?.get(item);
  if (registered?.method !== method) return method;
  if (
    runtime.players instanceof ActorDirectory &&
    !runtime.state.network?.联机模式 &&
    isNativePortableObstacle(runtime, item)
  )
    return () => beginActorObstaclePlacement(runtime, actor, item).used;
  return (...args) => {
    const selectedArgs = [...args];
    if (registered.positionMode === 'actor-first') {
      selectedArgs.unshift(actor);
    } else if (registered.positionMode === 'default') {
      if (selectedArgs.length < 3) selectedArgs[2] = undefined;
    } else if (selectedArgs.length < 3 || selectedArgs[2] === undefined) {
      selectedArgs[2] = actor.position;
    }
    selectedArgs[3] = actor;
    return Reflect.apply(method, item, selectedArgs);
  };
}

/** The old target query and entity methods are local-only; this is not a remote actor adapter. */
function localItemUseAdapter(runtime) {
  if (!localAdapters.has(runtime)) {
    localAdapters.set(runtime, {
      world: {
        get weather() {
          return runtime.state.world.当前天气效果;
        },
        get monsters() {
          return runtime.state.world.所有怪物;
        },
      },
      effects: {
        getTargets: (actor) => getLocalPlayerTargetQuery(runtime, actor),
        getFinalWeaponAttackRange: (actor, item) => {
          if (actor !== getLocalActor(runtime))
            throw new TypeError('Weapon attack range requires this runtime local actor');
          return item.最终攻击范围;
        },
        getBurst: () => runtime.rules.equipment.执行连发攻击,
        getPetType: () => runtime.types.宠物,
        getUseItem: (actor, item) => getLocalPlayerItemUse(runtime, actor, item),
        getItemName: (_actor, item) => item.获取名称,
        getPetAttack: (_actor, item) => item.当玩家攻击,
        getNotify: () => runtime.rules.notifications.显示通知,
        getRefreshEquipment: () => runtime.rules.equipment.更新装备显示,
        getRefreshInventory: () => runtime.rules.inventory.更新背包显示,
        getRender: () => runtime.rules.renderer.绘制,
        playWeaponHit: () => runtime.data.音效管理器.播放音效('武器命中'),
        markInteraction: () => {
          runtime.platform.globals.互动 = true;
        },
        hideTooltip: () => {
          hideFloatingTooltip(runtime.platform.document);
        },
      },
    });
  }
  return localAdapters.get(runtime);
}

function selectLocalActor(runtime, actor) {
  const localActor = getLocalActor(runtime);
  if (actor == null) return localActor;
  if (actor !== localActor) throw new TypeError('Equipped item use requires this runtime local actor');
  return actor;
}

/** V2 settles items on the authority. Native use can consume, heal, target or start timers before
 * a rejected/backpressured request can be rolled back, so only the item's stable intent is sent.
 * V1 retains its existing compatibility path below. True here means queued, not locally applied.
 */
function requestAuthoritativeItemUse(runtime, actor, item, mode) {
  assertItemOwner(actor, item);
  if (
    !item ||
    !(actor.attributes.当前生命值 > 0) ||
    item.唯一标识 == null ||
    actor.inventory.get(item.唯一标识) !== item
  )
    return false;
  // A sniper needs a complete target intent. Arming/cancellation is UI-only; its native method
  // cannot run here because it also owns local payment, damage and delayed targeting state.
  if (isNetworkSniperItem(runtime, item)) return beginNetworkSniperAim(runtime, actor, item);
  if (isNetworkTranslocationItem(runtime, item)) return beginNetworkTranslocationAim(runtime, actor, item);
  return (
    runtime.session.send('playerAction', {
      type: 'useItem',
      id: item.唯一标识.toString(),
      ...(mode === 'equipment' && runtime.session.hasCapability?.(ITEM_USE_MODE_CAPABILITY) === true
        ? { mode: 'equipment' }
        : {}),
    }) !== false
  );
}

export function useLocalEquippedItem(runtime, slot, actor) {
  const localActor = selectLocalActor(runtime, actor);
  if (runtime.state.ui.死亡界面已显示) return;
  const online = runtime.state.network.联机模式;
  // Without a ready connection the use could not be confirmed, so it must not happen locally.
  if (online && runtime.session?.ready === false) return false;
  if (online && runtime.session?.protocol?.enabled) {
    if (runtime.state.game.游戏设置.自动移动可打断) runtime.rules.automove.停止自动移动.call(void 0);
    return requestAuthoritativeItemUse(runtime, localActor, localActor.equipment.get(slot), 'equipment');
  }
  // Capture the identity before local use (a consumed stack clears it); an empty slot has none.
  const id = online ? localActor.equipment.get(slot)?.唯一标识 : undefined;
  if (runtime.state.game.游戏设置.自动移动可打断) runtime.rules.automove.停止自动移动.call(void 0);
  const { world, effects } = localItemUseAdapter(runtime);
  const used = useEquippedPlayerItem(localActor, slot, world, effects);
  // Only announce uses the local rules accepted, so a refused use never reaches the server.
  if (online && used) runtime.session.send('playerAction', { type: 'useItem', id: id.toString() });
  return used;
}

export function useLocalInventoryItem(runtime, id) {
  const online = runtime.state.network.联机模式;
  if (online && runtime.session?.ready === false) return false;
  if (online && runtime.session?.protocol?.enabled) {
    const actor = getLocalActor(runtime);
    return requestAuthoritativeItemUse(runtime, actor, actor.inventory.get(id));
  }
  const { world, effects } = localItemUseAdapter(runtime);
  const used = useInventoryPlayerItem(getLocalActor(runtime), id, world, effects);
  if (online && used) runtime.session.send('playerAction', { type: 'useItem', id: id.toString() });
  return used;
}
