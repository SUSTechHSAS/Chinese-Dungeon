import { executeShrineWish, tryInteractShrine } from '../features/items/shrine.js';
import { getLocalActor } from './actor-directory.js';
import { ActorDirectory } from '../core/player-directory.js';
import { isWorldActor } from './actor-rules.js';
import { beginWorldActorShrine } from './world-actor-shrine.js';
import { requestNetworkShrine } from './network-shrine.js';

export const id = 'application/item-shrine';

const portsByRuntime = new WeakMap();
const localTargets = new WeakMap();

export function markLocalShrineInteractionTarget(item, prototype) {
  if (Object.getPrototypeOf(item) === prototype) localTargets.set(item, prototype.尝试互动);
}

export function isLocalShrineInteractionTarget(item) {
  return item != null && localTargets.has(item);
}

function assertLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Shrine operation requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Shrine operation requires this runtime local actor');
}

function createPorts(runtime) {
  const assertActor = (actor) => assertLocalActor(runtime, actor);
  return {
    assertActor,
    data: {
      getEffects(actor) {
        assertActor(actor);
        return runtime.data.神龛效果列表;
      },
    },
    effects: {
      confirm(actor, message, callback) {
        assertActor(actor);
        return runtime.rules.confirmation.显示自定义确认对话框.call(void 0, message, callback);
      },
      executeWish(actor, item) {
        assertActor(actor);
        const method = item.执行许愿;
        return Reflect.apply(method, item, [actor]);
      },
      getRandom(actor) {
        assertActor(actor);
        return runtime.state.game.prng;
      },
      applyPermanentBuffs(actor) {
        assertActor(actor);
        return runtime.rules.playerBuffs.应用永久Buffs.call(void 0);
      },
      refreshEquipment(actor) {
        assertActor(actor);
        return runtime.rules.equipment.更新装备显示.call(void 0);
      },
      refreshInventory(actor) {
        assertActor(actor);
        return runtime.rules.inventory.更新背包显示.call(void 0);
      },
      notify(actor, ...args) {
        assertActor(actor);
        return runtime.rules.notifications.显示通知.call(void 0, ...args);
      },
      log(actor, ...args) {
        assertActor(actor);
        return runtime.rules.notifications.添加日志.call(void 0, ...args);
      },
      render(actor) {
        assertActor(actor);
        return runtime.rules.renderer.绘制.call(void 0);
      },
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

function registeredInteraction(item) {
  return localTargets.get(item) ?? null;
}

export function getLocalShrineInteractionForRuntime(runtime, actor, item) {
  assertLocalActor(runtime, actor);
  const method = item?.尝试互动;
  if (registeredInteraction(item) !== method) return method;
  return (...args) => Reflect.apply(method, item, [actor, ...args]);
}

export function tryInteractShrineForRuntime(runtime, item, actor) {
  if (isWorldActor(runtime, actor)) return beginWorldActorShrine(runtime, actor, item);
  assertLocalActor(runtime, actor);
  const network = requestNetworkShrine(runtime, actor);
  if (network !== null) return network;
  if (
    !runtime.state.network?.联机模式 &&
    runtime.players instanceof ActorDirectory &&
    Object.getPrototypeOf(item) === runtime.types.神龛?.prototype
  )
    return beginWorldActorShrine(runtime, actor, item);
  return tryInteractShrine(actor, item, getPorts(runtime));
}

export function executeShrineWishForRuntime(runtime, item, actor) {
  // A bare native method is not a consent receipt; both names request the same owner session.
  if (isWorldActor(runtime, actor)) return beginWorldActorShrine(runtime, actor, item);
  assertLocalActor(runtime, actor);
  const network = requestNetworkShrine(runtime, actor);
  if (network !== null) return network;
  if (
    !runtime.state.network?.联机模式 &&
    runtime.players instanceof ActorDirectory &&
    Object.getPrototypeOf(item) === runtime.types.神龛?.prototype
  )
    return beginWorldActorShrine(runtime, actor, item);
  const ports = getPorts(runtime);
  return executeShrineWish(actor, item, ports.data.getEffects(actor), ports);
}
