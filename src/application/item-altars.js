import { getLocalActorScope, getLocalActor } from './actor-directory.js';
import { ActorDirectory } from '../core/player-directory.js';
import { isWorldActor } from './actor-rules.js';
import {
  isNativeAltar,
  beginWorldActorAltar,
  strikeWorldActorAltar,
  activateWorldActorFireAltar,
  claimWorldActorAltarReward,
} from './world-actor-altars.js';
import { requestNetworkAltar } from './network-altars.js';

import { runActorInventoryOperation } from './player-items.js';
import { getActiveEquipment } from '../features/player/equipment-query.js';
import { victimAtCell } from '../features/world/effect-victim.js';
import {
  activateAltar,
  damageAltar,
  generateItemAltarStock,
  giveAltarReward,
  initializeAltar,
  initializeItemAltarStock,
  tryInteractAltar,
} from '../features/items/altars.js';
import { getAltarHint } from '../ui/items/altar-tooltip.js';
import { setInventoryCapacityText } from '../ui/inventory/capacity.js';

export const id = 'application/item-altars';

const portsByRuntime = new WeakMap();
const localTargetsByRuntime = new WeakMap();

function targetsFor(runtime) {
  let targets = localTargetsByRuntime.get(runtime);
  if (!targets) {
    targets = new WeakMap();
    localTargetsByRuntime.set(runtime, targets);
  }
  return targets;
}

export function markLocalAltarInteractionTarget(runtime, item, prototype) {
  if (Object.getPrototypeOf(item) === prototype) {
    targetsFor(runtime).set(item, {
      interaction: prototype.尝试互动,
      attack: prototype.当被攻击,
    });
  }
}

export function isLocalAltarInteractionTarget(runtime, item) {
  const target = targetsFor(runtime).get(item);
  return target != null && target.interaction === item?.尝试互动;
}

function assertLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Altar operation requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Altar operation requires this runtime local actor');
}

function createPorts(runtime) {
  const assertActor = (actor) => assertLocalActor(runtime, actor);
  return {
    assertActor,
    get random() {
      return runtime.state.game.prng;
    },
    get randomWeighted() {
      return runtime.rules.spawning.加权随机选择;
    },
    world: {
      getItemPool: () => runtime.state.world.物品池,
    },
    data: {
      get colorTableLength() {
        return runtime.data.颜色表.length;
      },
    },
    types: {
      getItemAltar: () => runtime.types.物品祭坛,
      getDurabilityAltar: () => runtime.types.耐久祭坛,
      getCapacityAltar: () => runtime.types.背包扩容祭坛,
      getMysteryMerchant: () => runtime.types.神秘商人,
    },
    effects: {
      confirm(actor, message) {
        assertActor(actor);
        return runtime.platform.confirm.call(void 0, message);
      },
      notify(actor, ...args) {
        assertActor(actor);
        return runtime.rules.notifications.显示通知.call(void 0, ...args);
      },
      planCellEffect(actor, ...args) {
        assertActor(actor);
        return runtime.rules.effects.计划显示格子特效.call(void 0, ...args);
      },
      getVictimAtCell(actor, x, y) {
        assertActor(actor);
        return victimAtCell(getLocalActorScope(runtime).actors, x, y);
      },
      damageActor(actor, victim, amount, source) {
        assertActor(actor);
        return runtime.rules.combat.伤害玩家.call(void 0, amount, source, victim);
      },
      spendEnergy(actor, amount) {
        assertActor(actor);
        return runtime.rules.energy.扣除能量.call(void 0, amount);
      },
      destroyItem(actor, id, direct) {
        assertActor(actor);
        return runActorInventoryOperation(runtime, actor, 'destroyItem', id, direct);
      },
      collectItem(actor, item, direct) {
        assertActor(actor);
        return runActorInventoryOperation(runtime, actor, 'collectItem', item, direct);
      },
      getItemName(actor, item) {
        assertActor(actor);
        return item.获取名称.call(item);
      },
      getActiveEquipment(actor) {
        assertActor(actor);
        return getActiveEquipment(actor);
      },
      refreshEquipment(actor) {
        assertActor(actor);
        return runtime.rules.equipment.更新装备显示.call(void 0);
      },
      setInventoryCapacity(actor, value) {
        assertActor(actor);
        actor.inventoryCapacity = value;
        setInventoryCapacityText(runtime.platform.document, actor.inventoryCapacity);
      },
      refreshInventory(actor) {
        assertActor(actor);
        return runtime.rules.inventory.更新背包显示.call(void 0);
      },
      giveReward(actor, item) {
        assertActor(actor);
        const method = item.给予奖励;
        if (typeof method !== 'function') return undefined;
        return Reflect.apply(method, item, [actor]);
      },
      activateAltar(actor, item) {
        assertActor(actor);
        const method = item?.激活;
        if (typeof method !== 'function') return false;
        return Reflect.apply(method, item, [actor]);
      },
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function initializeAltarForRuntime(runtime, item, configuration) {
  return initializeAltar(item, configuration, getPorts(runtime));
}

export function initializeItemAltarStockForRuntime(runtime, item, configuration) {
  return initializeItemAltarStock(item, configuration, getPorts(runtime));
}

export function generateItemAltarStockForRuntime(runtime, item) {
  return generateItemAltarStock(item, getPorts(runtime));
}

export function getLocalAltarInteractionForRuntime(runtime, actor, item) {
  assertLocalActor(runtime, actor);
  const method = item?.尝试互动;
  if (typeof method !== 'function') return method;
  if (targetsFor(runtime).get(item)?.interaction !== method) return method;
  return (...args) => Reflect.apply(method, item, [actor, ...args]);
}

export function getLocalAltarAttackForRuntime(runtime, actor, item) {
  assertLocalActor(runtime, actor);
  const method = item?.当被攻击;
  if (typeof method !== 'function') return method;
  if (targetsFor(runtime).get(item)?.attack !== method) return method;
  return (...args) => Reflect.apply(method, item, [...args, actor]);
}

export function tryInteractAltarForRuntime(runtime, item, actor) {
  if (isWorldActor(runtime, actor)) return beginWorldActorAltar(runtime, actor, item);
  assertLocalActor(runtime, actor);
  const network = requestNetworkAltar(runtime, actor);
  if (network !== null) return network;
  if (
    !runtime.state.network?.联机模式 &&
    runtime.players instanceof ActorDirectory &&
    isNativeAltar(runtime, item)
  )
    return beginWorldActorAltar(runtime, actor, item);
  return tryInteractAltar(actor, item, getPorts(runtime));
}

export function damageAltarForRuntime(runtime, item, actor, damage, source) {
  if (isWorldActor(runtime, actor)) return strikeWorldActorAltar(runtime, actor, item).used;
  assertLocalActor(runtime, actor);
  const network = requestNetworkAltar(runtime, actor);
  if (network !== null) return network;
  if (
    !runtime.state.network?.联机模式 &&
    runtime.players instanceof ActorDirectory &&
    isNativeAltar(runtime, item)
  )
    return strikeWorldActorAltar(runtime, actor, item).used;
  return damageAltar(actor, item, damage, source, getPorts(runtime));
}

export function activateAltarForRuntime(runtime, item, actor) {
  if (isWorldActor(runtime, actor)) {
    if (['火焰净化', '冰霜封印', '爆炸冲击'].includes(item?.自定义数据?.get('激活条件')))
      return activateWorldActorFireAltar(runtime, actor, item);
    return beginWorldActorAltar(runtime, actor, item);
  }
  assertLocalActor(runtime, actor);
  const network = requestNetworkAltar(runtime, actor);
  if (network !== null) return network;
  if (
    !runtime.state.network?.联机模式 &&
    runtime.players instanceof ActorDirectory &&
    isNativeAltar(runtime, item)
  ) {
    if (['火焰净化', '冰霜封印', '爆炸冲击'].includes(item.自定义数据.get('激活条件')))
      return activateWorldActorFireAltar(runtime, actor, item);
    return beginWorldActorAltar(runtime, actor, item);
  }
  return activateAltar(actor, item, getPorts(runtime));
}

export function giveAltarRewardForRuntime(runtime, item, actor) {
  if (isWorldActor(runtime, actor))
    return claimWorldActorAltarReward(runtime, actor, item).rewardReceived === true;
  assertLocalActor(runtime, actor);
  if (runtime.state.network?.联机模式 && runtime.session?.protocol?.enabled) return false;
  if (
    !runtime.state.network?.联机模式 &&
    runtime.players instanceof ActorDirectory &&
    isNativeAltar(runtime, item)
  )
    return claimWorldActorAltarReward(runtime, actor, item).rewardReceived === true;
  return giveAltarReward(actor, item, getPorts(runtime));
}

export { getAltarHint };
