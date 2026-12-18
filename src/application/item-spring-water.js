import { useSpringWater } from '../features/items/spring-water.js';
import { getLocalActor } from './actor-directory.js';
import { ActorDirectory } from '../core/player-directory.js';
import { isWorldActor } from './actor-rules.js';
import { isNativeSpringWater, useWorldActorSpringWater } from './world-actor-spring-water.js';

export const id = 'application/item-spring-water';

const portsByRuntime = new WeakMap();
const localTargets = new WeakMap();
const networkSources = new WeakSet(),
  watched = new WeakSet(),
  disposed = new WeakSet();

export function markLocalSpringWaterInteractionTarget(item, prototype, runtime = null) {
  if (Object.getPrototypeOf(item) === prototype) localTargets.set(item, prototype.尝试互动);
  if (runtime?.session?.protocol?.enabled === true) networkSources.add(item);
  if (runtime && !watched.has(runtime)) {
    watched.add(runtime);
    runtime.onDispose?.(() => disposed.add(runtime));
  }
}

export function isLocalSpringWaterInteractionTarget(item) {
  return item != null && localTargets.has(item);
}

function assertLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Spring water operation requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Spring water operation requires this runtime local actor');
}

function createPorts(runtime) {
  const assertActor = (actor) => assertLocalActor(runtime, actor);
  return {
    assertActor,
    settings: {
      getInitialEnergy(actor) {
        assertActor(actor);
        return runtime.state.game.自定义全局设置.初始能量值;
      },
    },
    effects: {
      applyPermanentBuffs(actor) {
        assertActor(actor);
        return runtime.rules.playerBuffs.应用永久Buffs.call(void 0);
      },
      notify(actor, ...args) {
        assertActor(actor);
        return runtime.rules.notifications.显示通知.call(void 0, ...args);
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

export function getLocalSpringWaterInteractionForRuntime(runtime, actor, item) {
  assertLocalActor(runtime, actor);
  if (runtime.players instanceof ActorDirectory) return () => useSpringWaterForRuntime(runtime, item, actor);
  const method = item?.尝试互动;
  if (localTargets.get(item) !== method) return method;
  return (...args) => Reflect.apply(method, item, [actor, ...args]);
}

export function useSpringWaterForRuntime(runtime, item, actor) {
  if (disposed.has(runtime)) return false;
  // Native hydrated sources retain their client provenance across protocol reset.
  // A failed/late request must never become a local heal or permanent-buff clear.
  if (runtime.session?.protocol?.enabled === true || networkSources.has(item)) {
    if (item === null || typeof item !== 'object') return false;
    networkSources.add(item);
    const local = getLocalActor(runtime);
    if (actor != null && actor !== local) throw new TypeError('Spring water client actor is not local');
    const field = (key) => Object.getOwnPropertyDescriptor(item, key)?.value;
    const x = field('x'),
      y = field('y'),
      data = field('自定义数据');
    if (
      disposed.has(runtime) ||
      runtime.session?.ready === false ||
      runtime.session?.protocol?.enabled !== true ||
      !runtime.state.network?.联机模式 ||
      !isNativeSpringWater(runtime, item) ||
      !(local.attributes.当前生命值 > 0) ||
      local.attributes.允许移动 !== 0 ||
      Map.prototype.get.call(data, '已使用') !== false ||
      typeof field('唯一标识') !== 'symbol' ||
      !Number.isSafeInteger(x) ||
      !Number.isSafeInteger(y) ||
      runtime.state.world.地牢?.[y]?.[x]?.关联物品 !== item ||
      Math.abs(local.position.x - x) + Math.abs(local.position.y - y) > 1
    )
      return false;
    return runtime.session.send('playerAction', { type: 'interact' }) !== false;
  }
  if (isWorldActor(runtime, actor)) return useWorldActorSpringWater(runtime, actor, item).used === true;
  assertLocalActor(runtime, actor);
  if (!runtime.state.network?.联机模式 && runtime.players instanceof ActorDirectory)
    return useWorldActorSpringWater(runtime, actor, item).used === true;
  return useSpringWater(actor, item, getPorts(runtime));
}
