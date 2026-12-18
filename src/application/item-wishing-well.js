import { runActorInventoryOperation } from './player-items.js';
import { assertItemOwner } from '../features/items/ownership.js';
import { executeWishingWell, tryInteractWishingWell } from '../features/items/wishing-well.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';
import { beginWorldActorWish, sweepWorldActorWish } from './world-actor-wishing-well.js';
import { beginWishingWellSettlement } from './wishing-well-settlement.js';
import { requestNetworkWish } from './network-wishing-well.js';

export const id = 'application/item-wishing-well';

const portsByRuntime = new WeakMap();
const localTargets = new WeakMap();

export function markLocalWishingWellInteractionTarget(item, prototype) {
  if (Object.getPrototypeOf(item) === prototype) localTargets.set(item, prototype.尝试互动);
}

export function isLocalWishingWellInteractionTarget(item) {
  return item != null && localTargets.has(item);
}

function assertLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Wishing well operation requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Wishing well operation requires this runtime local actor');
}

function createPorts(runtime) {
  const assertActor = (actor) => assertLocalActor(runtime, actor);
  const inventory = {
    assertOwner(actor, item) {
      assertActor(actor);
      assertItemOwner(actor, item);
    },
    clone(actor, item) {
      assertActor(actor);
      assertItemOwner(actor, item);
      return runtime.rules.cloning.克隆物品.call(void 0, item);
    },
    collect(actor, item, direct) {
      assertActor(actor);
      return runActorInventoryOperation(runtime, actor, 'collectItem', item, direct);
    },
    place(actor, item, x, y) {
      assertActor(actor);
      return runtime.rules.placement.放置物品到单元格.call(void 0, item, x, y);
    },
    destroy(actor, id, direct) {
      assertActor(actor);
      return runActorInventoryOperation(runtime, actor, 'destroyItem', id, direct);
    },
  };

  return {
    assertActor,
    capture(actor, item) {
      const world = runtime.state.world,
        dungeon = world?.地牢,
        floor = world?.当前层数,
        x = item.x,
        y = item.y,
        mapped = dungeon?.[y]?.[x]?.关联物品 === item,
        online = runtime.state.network?.联机模式;
      return () =>
        actor === getLocalActor(runtime) &&
        runtime.state.world === world &&
        world?.地牢 === dungeon &&
        world?.当前层数 === floor &&
        runtime.state.network?.联机模式 === online &&
        (!mapped || (item.x === x && item.y === y && dungeon[y]?.[x]?.关联物品 === item));
    },
    types: {
      isEquipment: (item) => item instanceof runtime.types.武器类 || item instanceof runtime.types.防御装备类,
    },
    inventory,
    effects: {
      getRandom(actor) {
        assertActor(actor);
        return runtime.state.game.prng;
      },
      confirm(actor, message, callback, offerings) {
        assertActor(actor);
        return runtime.rules.confirmation.显示自定义确认对话框.call(void 0, message, callback, {
          kind: 'wish',
          title: '向许愿井祈愿',
          items: offerings.map((item) => ({ icon: item.图标 ?? '', name: item.名称 ?? '未命名装备' })),
        });
      },
      executeWish(actor, item, offerings) {
        assertActor(actor);
        const method = item?.执行许愿;
        if (typeof method !== 'function') throw new TypeError('Wishing well target has no execute method');
        return Reflect.apply(method, item, [actor, offerings]);
      },
      notify(actor, ...args) {
        assertActor(actor);
        return runtime.rules.notifications.显示通知.call(void 0, ...args);
      },
      planCellEffect(actor, ...args) {
        assertActor(actor);
        return runtime.rules.effects.计划显示格子特效.call(void 0, ...args);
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

export function getLocalWishingWellInteractionForRuntime(runtime, actor, item) {
  assertLocalActor(runtime, actor);
  const method = item?.尝试互动;
  if (localTargets.get(item) !== method) return method;
  return (...args) => Reflect.apply(method, item, [actor, ...args]);
}

export function tryInteractWishingWellForRuntime(runtime, item, actor) {
  if (isWorldActor(runtime, actor)) return beginWorldActorWish(runtime, actor, item);
  assertLocalActor(runtime, actor);
  const network = requestNetworkWish(runtime, actor);
  if (network !== null) return network;
  const ports = getPorts(runtime);
  return tryInteractWishingWell(actor, item, ports);
}

export function executeWishingWellForRuntime(runtime, item, actor, offerings) {
  assertLocalActor(runtime, actor);
  if (
    runtime.state.network?.联机模式 &&
    (runtime.session?.ready === false || runtime.session?.protocol?.enabled)
  )
    return false;
  const base = getPorts(runtime);
  let transaction;
  const result = executeWishingWell(actor, item, offerings, {
    ...base,
    beginSettlement: (owner, well, offering) => {
      transaction = beginWishingWellSettlement(
        runtime,
        owner,
        well,
        offering,
        base,
        base.capture(owner, well),
      );
      return transaction;
    },
  });
  if (result?.used) {
    for (const other of runtime.players?.list() ?? []) sweepWorldActorWish(runtime, other);
    transaction?.flush();
  }
  return result;
}
