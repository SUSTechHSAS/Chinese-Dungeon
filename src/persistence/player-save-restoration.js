import { decodeArmorCharges } from '../features/player/armor-charge-data.js';
import {
  restoreCheckpointStatusEffect,
  presentCheckpointStatusEffect,
  restoreActorArmorCharge,
  restoreLegacyActorArmorCharge,
} from '../features/player/actor-status-effect.js';

/**
 * Restore the player segment; the world graph is a later ordered stage. Active pets are restored
 * between the two player stages, because a saved status may name a deployed pet (which is not in
 * the inventory) as its source.
 */
export function restorePlayerSave(ports, saved, isCreative, instances, symbols, restorePets = () => {}) {
  beginPlayerSave(ports, saved, isCreative, instances, symbols);
  restorePets();
  finishPlayerSave(ports, saved, isCreative, instances);
}

/** Profession, statistics, inventory and equipment: everything a pet or status may reference. */
export function beginPlayerSave(ports, saved, isCreative, instances, symbols) {
  ports.actor.lastMoveDirection = ['上', '下', '左', '右'].includes(saved.最后移动方向)
    ? saved.最后移动方向
    : null;
  if (ports.actor.profession) {
    Reflect.apply(ports.effects.getApplyProfession(ports.actor), undefined, [ports.actor.profession, false]);
  }
  if (isCreative) restoreCreativePlayer(ports);
  else {
    restorePlayerStatistics(ports, saved);
    restorePlayerInventory(ports, saved, instances, symbols);
    restorePlayerEquipment(ports, saved, instances);
  }
}

/** Statuses, scrolls and buffs, then the saved current attributes overwrite their effects. */
export function finishPlayerSave(ports, saved, isCreative, instances) {
  let pendingCharges = [];
  if (!isCreative) {
    pendingCharges = restorePlayerStatuses(ports, saved, instances);
    restoreActiveScrolls(ports, saved, instances);
  }
  restorePlayerBuffs(ports, saved);
  if (!isCreative) Object.assign(ports.actor.attributes, saved.玩家?.属性 || {});
  for (const { status, charges, source } of pendingCharges) {
    if (charges !== null) restoreActorArmorCharge(status, charges);
    else restoreLegacyActorArmorCharge(status, source);
  }
}

function restoreCreativePlayer(ports) {
  Object.assign(ports.actor.initialAttributes, ports.game.自定义全局设置.玩家属性);
  Reflect.apply(ports.effects.getSetAttributes(ports.actor), undefined, [
    { ...ports.actor.initialAttributes },
  ]);
  ports.actor.attributes.最大生命值加成 = ports.game.自定义全局设置.初始生命值 - 100;
  ports.actor.initialAttributes.最大生命值加成 = ports.game.自定义全局设置.初始生命值 - 100;
  ports.world.当前天气效果 = ports.game.自定义全局设置.全局天气;
  Reflect.apply(ports.effects.getSetInventoryCapacity(ports.actor), undefined, [
    ports.game.自定义全局设置.初始背包容量,
  ]);
  ports.actor.inventory = new Map();
  ports.actor.equipment = new Map();
  ports.actor.statuses = [];
  ports.actor.activeScrolls = new Set();
}

function restorePlayerStatistics(ports, saved) {
  Reflect.apply(ports.effects.getSetInventoryCapacity(ports.actor), undefined, [
    saved.玩家?.最大背包容量 ?? 12,
  ]);
  ports.world.已击杀怪物数 = saved.游戏统计?.已击杀怪物数 ?? 0;
  Reflect.apply(ports.effects.getSetTotalTurns(ports.actor), undefined, [
    saved.游戏统计?.玩家总移动回合数 ?? 0,
  ]);
  Reflect.apply(ports.effects.getSetTotalDamageTaken(ports.actor), undefined, [
    saved.游戏统计?.玩家总受到伤害 ?? 0,
  ]);
  ports.data.击杀提示.更新({ 内容: `已击杀怪物: ${ports.world.已击杀怪物数}` });
}

function restorePlayerInventory(ports, saved, instances, symbols) {
  ports.actor.inventory = new Map();
  if (saved.玩家?.背包) {
    saved.玩家.背包.forEach((record) => {
      const item = Reflect.apply(ports.effects.getRestoreItem(ports.actor), undefined, [record, symbols]);
      if (item) {
        ports.actor.inventory.set(item.唯一标识, item);
        instances.set(record.唯一标识符串, item);
        Reflect.apply(ports.effects.getAdoptItem(ports.actor), undefined, [item]);
      }
    });
  }
}

function restorePlayerEquipment(ports, saved, instances) {
  ports.actor.equipment = new Map();
  if (saved.玩家?.装备) {
    saved.玩家.装备.forEach((record) => {
      const item = instances.get(record.唯一标识符串);
      if (item) {
        item.已装备 = true;
        item.装备槽位 = record.槽位;
        ports.actor.equipment.set(item.装备槽位, item);
      }
    });
  }
}

function restorePlayerStatuses(ports, saved, instances) {
  const pendingCharges = [];
  ports.actor.statuses = [];
  if (saved.玩家?.状态) {
    saved.玩家.状态.forEach((record) => {
      let source = null;
      if (record.来源标识符串) source = instances.get(record.来源标识符串);
      const charges = decodeArmorCharges(record, (id) => instances.get(id));
      if (charges !== null) {
        const status = restoreCheckpointStatusEffect(
          ports.types.状态效果,
          ports.actor,
          ports.actor,
          record,
          source,
        );
        ports.actor.statuses.push(status);
        pendingCharges.push({ status, charges, source });
        presentCheckpointStatusEffect(status);
        return;
      }
      const status = new ports.types.状态效果(
        record.类型,
        record.颜色,
        record.图标,
        record.持续时间,
        record.剩余回合,
        source,
        ports.actor,
        record.强度,
      );
      if (record.类型 === '充能') pendingCharges.push({ status, charges: null, source });
    });
  }
  return pendingCharges;
}

function restoreActiveScrolls(ports, saved, instances) {
  ports.actor.activeScrolls = new Set();
  if (saved.UI?.激活卷轴列表) {
    saved.UI.激活卷轴列表.forEach((id) => {
      const item = instances.get(id);
      if (item instanceof ports.types.卷轴类) {
        ports.actor.activeScrolls.add(item);
        Reflect.apply(ports.effects.getUseItem(ports.actor, item), item, []);
      }
    });
  }
}

function restorePlayerBuffs(ports, saved) {
  if (saved.永久Buffs) {
    Reflect.apply(ports.effects.getSetPermanentBuffs(ports.actor), undefined, [{ ...saved.永久Buffs }]);
    ports.actor.permanentBuffs.已获得效果 = new Set(saved.永久Buffs.已获得效果 || []);
  } else {
    ports.actor.permanentBuffs = { 已获得效果: new Set() };
  }
  Reflect.apply(ports.effects.getApplyPermanentBuffs(ports.actor), undefined, []);
}
