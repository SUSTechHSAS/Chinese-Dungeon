import { getActiveEquipment } from '../player/equipment-query.js';
import { assertItemOwner } from '../items/ownership.js';

function isWeaponReady(actor, item, effects) {
  if (item.堆叠数量 > 0 && item.自定义数据.get('冷却剩余') == 0) return true;
  effects.getNotify(actor).call(void 0, '武器还未准备好', '错误');
  return false;
}

function findWeaponTargets(actor, item, effects) {
  const query = effects.getTargets(actor);
  const callQuery = query.call;
  const targetCount = item.自定义数据.get('攻击目标数');
  assertItemOwner(actor, item);
  const selectRange = effects.getFinalWeaponAttackRange;
  if (typeof selectRange !== 'function') throw new TypeError('Missing weapon attack-range capability');
  const range = Reflect.apply(selectRange, effects, [actor, item]);
  assertItemOwner(actor, item);
  return Reflect.apply(callQuery, query, [void 0, targetCount, range]);
}

function notifyAttackingPets(actor, monsters, effects) {
  getActiveEquipment(actor)
    .filter((item) => item != null)
    .forEach((item) => {
      assertItemOwner(actor, item);
      if (item instanceof effects.getPetType(actor) && !item.自定义数据.get('休眠中')) {
        Reflect.apply(effects.getPetAttack(actor, item), item, [monsters]);
        assertItemOwner(actor, item);
      }
    });
}

function presentEquippedAttack(actor, effects) {
  effects.playWeaponHit(actor);
  effects.getRefreshEquipment(actor).call(void 0);
  effects.getRender(actor).call(void 0);
}

/** Undefined means the legacy generic-use fallback must still run. */
function tryEquippedWeapon(actor, item, world, effects) {
  if (!isWeaponReady(actor, item, effects)) return false;
  const { 怪物: monsters, 路径: paths } = findWeaponTargets(actor, item, effects);
  assertItemOwner(actor, item);
  if (monsters !== null) {
    const burst = item.自定义数据.get('附魔')?.find((enchantment) => enchantment.种类 === '连发附魔');
    if (burst && burst.等级 > 0) {
      effects.getBurst(actor).call(void 0, item, burst.等级 + 1);
      assertItemOwner(actor, item);
      presentEquippedAttack(actor, effects);
      return true;
    }
    const used = Reflect.apply(effects.getUseItem(actor, item), item, [monsters, paths, actor.position]);
    assertItemOwner(actor, item);
    if (used) {
      notifyAttackingPets(actor, monsters, effects);
      presentEquippedAttack(actor, effects);
      return true;
    }
  } else if (world.weather.includes('诡魅')) {
    effects.getNotify(actor).call(void 0, '太远了...看不清怪物的真实位置了...', '错误');
  } else if (item.自定义数据.get('攻击目标数') > 0) {
    effects.getNotify(actor).call(void 0, '附近没有目标', '错误');
  }
}

/** Backpack attacks intentionally omit the actor-position argument and burst handling. */
function tryInventoryWeapon(actor, item, world, effects) {
  if (!isWeaponReady(actor, item, effects)) return false;
  const { 怪物: monsters, 路径: paths } = findWeaponTargets(actor, item, effects);
  assertItemOwner(actor, item);
  if (monsters !== null) {
    const used = Reflect.apply(effects.getUseItem(actor, item), item, [monsters, paths]);
    assertItemOwner(actor, item);
    if (used) {
      notifyAttackingPets(actor, monsters, effects);
      effects.getRefreshEquipment(actor).call(void 0);
      effects.getRender(actor).call(void 0);
      effects.markInteraction(actor);
      return true;
    }
  } else if (world.weather.includes('诡魅')) {
    effects.getNotify(actor).call(void 0, '太远了...看不清怪物的真实位置了...', '错误');
  } else {
    effects.getNotify(actor).call(void 0, '附近没有目标', '错误');
  }
}

function isItemMuted(actor, item, effects) {
  if (item.自定义数据.get('静默回合') > 0) {
    effects
      .getNotify(actor)
      .call(
        void 0,
        `${Reflect.apply(effects.getItemName(actor, item), item, [])} 被浸湿了，暂时无法使用！(剩余 ${item.自定义数据.get('静默回合')} 回合)`,
        '警告',
      );
    return true;
  }
  return false;
}

function refreshUsedItem(actor, effects) {
  effects.getRefreshInventory(actor).call(void 0);
  effects.getRefreshEquipment(actor).call(void 0);
  effects.getNotify(actor).call(void 0, '已使用物品', '成功');
}

export function useEquippedPlayerItem(actor, slot, world, effects) {
  const item = actor.equipment.get(slot);
  assertItemOwner(actor, item);
  if (!item) return;
  if (item.类型 === '武器') {
    const attacked = tryEquippedWeapon(actor, item, world, effects);
    if (attacked !== undefined) return attacked;
  }
  if (item.类型 === '卷轴') {
    effects.getNotify(actor).call(void 0, '请使用卷轴键使用该物品', '错误');
    return false;
  }
  if (isItemMuted(actor, item, effects)) return false;
  const used = Reflect.apply(effects.getUseItem(actor, item), item, []);
  assertItemOwner(actor, item);
  if (used) {
    if (item.堆叠数量 <= 0) {
      if (item.装备槽位) actor.equipment.delete(item.装备槽位);
      actor.inventory.delete(item.唯一标识);
    }
    refreshUsedItem(actor, effects);
    effects.getRender(actor).call(void 0);
    return true;
  }
  if (item.类型 !== '武器') effects.getNotify(actor).call(void 0, '无法使用该物品', '错误');
  return false;
}

export function useInventoryPlayerItem(actor, id, world, effects) {
  const item = actor.inventory.get(id);
  assertItemOwner(actor, item);
  if (!item) return false;
  if (item.类型 === '武器') {
    const attacked = tryInventoryWeapon(actor, item, world, effects);
    if (attacked !== undefined) return attacked;
  }
  if (item.类型 === '卷轴') {
    effects.getNotify(actor).call(void 0, '请在装备栏中使用该物品', '错误');
    return false;
  }
  if (isItemMuted(actor, item, effects)) return false;
  const used = Reflect.apply(effects.getUseItem(actor, item), item, [world.monsters, [], actor.position]);
  assertItemOwner(actor, item);
  if (used) {
    effects.hideTooltip(actor);
    assertItemOwner(actor, item);
    if (item.堆叠数量 <= 0) {
      if (item.装备槽位) actor.equipment.delete(item.装备槽位);
      actor.inventory.delete(id);
      item.isActive = false;
    }
    refreshUsedItem(actor, effects);
    return true;
  }
  effects.getNotify(actor).call(void 0, '无法使用该物品', '错误');
  return false;
}
