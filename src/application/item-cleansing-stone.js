import { tryInteractCleansingStone, useCleansingStone } from '../features/items/cleansing-stone.js';
import { getLocalActor } from './actor-directory.js';
import { ActorDirectory } from '../core/player-directory.js';
import { isWorldActor } from './actor-rules.js';
import { beginWorldActorCleansing } from './world-actor-cleansing-stone.js';
import { requestNetworkCleansingStone } from './network-cleansing-stone.js';

export const id = 'application/item-cleansing-stone';

const portsByRuntime = new WeakMap();
const localTargets = new WeakMap();

export function markLocalCleansingStoneInteractionTarget(item, prototype) {
  if (Object.getPrototypeOf(item) === prototype) localTargets.set(item, prototype.尝试互动);
}

export function isLocalCleansingStoneInteractionTarget(item) {
  return item != null && localTargets.has(item);
}

function assertLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Cleansing stone operation requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Cleansing stone operation requires this runtime local actor');
}

function createPorts(runtime) {
  const assertActor = (actor) => assertLocalActor(runtime, actor);
  return {
    assertActor,
    capture(actor, item, phase) {
      assertActor(actor);
      const state = runtime.state,
        world = state.world,
        dungeon = world?.地牢,
        floor = world?.当前层数;
      const position = actor.position,
        attributes = actor.attributes,
        permanent = actor.permanentBuffs,
        initial = actor.initialAttributes;
      const origin = { ...position };
      const inventory = actor.inventory,
        equipment = actor.equipment,
        data = item.自定义数据;
      const x = item.x,
        y = item.y,
        mapped = dungeon?.[y]?.[x]?.关联物品 === item;
      const online = state.network?.联机模式;
      return () =>
        actor === getLocalActor(runtime) &&
        runtime.state === state &&
        state.world === world &&
        world?.地牢 === dungeon &&
        world?.当前层数 === floor &&
        state.network?.联机模式 === online &&
        item.自定义数据 === data &&
        (!mapped || (item.x === x && item.y === y && dungeon[y]?.[x]?.关联物品 === item)) &&
        (phase !== 'confirm' ||
          (actor.position === position &&
            actor.attributes === attributes &&
            actor.permanentBuffs === permanent &&
            actor.position.x === origin.x &&
            actor.position.y === origin.y &&
            actor.attributes.当前生命值 > 0 &&
            actor.initialAttributes === initial &&
            actor.inventory === inventory &&
            actor.equipment === equipment));
    },
    data: {
      getShrineEffects: () => runtime.data.神龛效果列表,
      getColorTableLength: () => runtime.data.颜色表.length,
    },
    effects: {
      confirm(actor, message, callback) {
        assertActor(actor);
        return runtime.rules.confirmation.显示自定义确认对话框.call(void 0, message, callback);
      },
      applyPermanentEffect(actor, effect) {
        assertActor(actor);
        return Reflect.apply(effect.apply, effect, [
          actor,
          {
            applyPermanentBuffs: (selected) => {
              assertActor(selected);
              return runtime.rules.playerBuffs.应用永久Buffs.call(void 0);
            },
            refreshEquipment: (selected) => {
              assertActor(selected);
              return runtime.rules.equipment.更新装备显示.call(void 0);
            },
            refreshInventory: (selected) => {
              assertActor(selected);
              return runtime.rules.inventory.更新背包显示.call(void 0);
            },
          },
        ]);
      },
      applyPermanentBuffs(actor) {
        assertActor(actor);
        return runtime.rules.playerBuffs.应用永久Buffs.call(void 0);
      },
      removeStatus(actor, status) {
        assertActor(actor);
        return Reflect.apply(status.移除状态, status, []);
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

function registeredInteraction(item) {
  return localTargets.get(item) ?? null;
}

export function getLocalCleansingStoneInteractionForRuntime(runtime, actor, item) {
  assertLocalActor(runtime, actor);
  const method = item?.尝试互动;
  if (registeredInteraction(item) !== method) return method;
  return (...args) => Reflect.apply(method, item, [actor, ...args]);
}

export function tryInteractCleansingStoneForRuntime(runtime, item, actor) {
  if (isWorldActor(runtime, actor)) return beginWorldActorCleansing(runtime, actor, item);
  assertLocalActor(runtime, actor);
  const network = requestNetworkCleansingStone(runtime, actor);
  if (network !== null) return network;
  if (
    !runtime.state.network?.联机模式 &&
    runtime.players instanceof ActorDirectory &&
    Object.getPrototypeOf(item) === runtime.types.洗身砚?.prototype
  )
    return beginWorldActorCleansing(runtime, actor, item);
  return tryInteractCleansingStone(actor, item, getPorts(runtime));
}

export function useCleansingStoneForRuntime(runtime, item, actor) {
  if (isWorldActor(runtime, actor)) return beginWorldActorCleansing(runtime, actor, item);
  assertLocalActor(runtime, actor);
  const network = requestNetworkCleansingStone(runtime, actor);
  if (network !== null) return network;
  if (
    !runtime.state.network?.联机模式 &&
    runtime.players instanceof ActorDirectory &&
    Object.getPrototypeOf(item) === runtime.types.洗身砚?.prototype
  )
    return beginWorldActorCleansing(runtime, actor, item);
  return useCleansingStone(actor, item, getPorts(runtime));
}
