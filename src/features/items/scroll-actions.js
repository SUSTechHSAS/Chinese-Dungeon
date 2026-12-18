import { getActiveEquipment } from '../player/equipment-query.js';
import { isScrollMuted } from './scroll-lifecycle.js';

export function useCleansingScroll(actor, item, { effects }) {
  // Refusals come before payment: v1535 spent the energy and then refused (bugfix audit
  // refuse-before-paying).
  if (isScrollMuted(actor, item, effects)) return 0;
  if (!Reflect.apply(effects.getConsume(actor, item), item, [])) return false;
  actor.statuses.forEach((status) => Reflect.apply(effects.getRemoveStatus(actor, status), status, []));
  actor.activeScrolls.delete(item);
  effects.getNotify(actor).call(void 0, '卷轴成功发挥作用', '成功');
  effects.getRender(actor).call(void 0);
  return true;
}

export function useRevealingScroll(actor, item, { effects, check, checkItem }) {
  if (item.自定义数据.get('耐久') <= 0) {
    effects
      .getNotify(actor)
      .call(void 0, `${Reflect.apply(effects.getName(actor, item), item, [])} 的魔力已经耗尽！`, '错误');
    return false;
  }
  if (isScrollMuted(actor, item, effects)) return 0;
  let energy = Math.max(Math.min(actor.attributes.当前能量值, 100), 0);
  let revealed = 0;
  const candidates = [];
  getActiveEquipment(actor)
    .filter((entry) => entry != null)
    .forEach((entry) => {
      checkItem?.(entry);
      if (entry instanceof effects.getScrollType(actor) && !entry.自定义数据.get('已解锁'))
        candidates.push(entry);
      check?.();
    });
  if (candidates.length === 0) {
    effects.getNotify(actor).call(void 0, '没有可解密的卷轴。', '信息');
    return false;
  }
  candidates.forEach((entry) => {
    if (energy >= 30) {
      checkItem?.(entry);
      energy -= 30;
      entry.自定义数据.set('已解锁', true);
      revealed++;
    }
  });
  if (revealed > 0) {
    effects
      .getSpendEnergy(actor)
      .call(void 0, Math.max(Math.min(actor.attributes.当前能量值, 100), 0) - energy);
    const durability = item.自定义数据.get('耐久') - 1;
    check?.();
    item.自定义数据.set('耐久', durability);
    effects.getNotify(actor).call(void 0, `解密了 ${revealed} 个神秘卷轴！`, '成功');
    if (durability <= 0) {
      effects
        .getNotify(actor)
        .call(
          void 0,
          `${Reflect.apply(effects.getName(actor, item), item, [])} 的魔力耗尽，化为了灰烬。`,
          '警告',
        );
      effects.getDestroy(actor).call(void 0, item.唯一标识, true);
    }
  } else {
    effects.getNotify(actor).call(void 0, '能量不足，无法解密卷轴。', '错误');
    return false;
  }
  actor.activeScrolls.delete(item);
  effects.getRefreshEquipment(actor).call(void 0);
  effects.getRefreshInventory(actor).call(void 0);
  return true;
}

export function useAnnihilationScroll(actor, item, { effects }) {
  // Refusals come before payment: v1535 spent the energy and then refused (bugfix audit
  // refuse-before-paying).
  if (isScrollMuted(actor, item, effects)) return 0;
  if (!Reflect.apply(effects.getConsume(actor, item), item, [])) return false;
  const candidates = getActiveEquipment(actor).filter((entry) => entry != null);
  candidates.forEach((entry) => {
    effects.animateAnnihilation(actor, entry);
    Reflect.apply(effects.getUnequip(actor, entry), entry, []);
    effects.getDestroy(actor).call(void 0, entry.唯一标识, true);
  });
  effects.getDestroy(actor).call(void 0, item.唯一标识, true);
  effects.getRefreshInventory(actor).call(void 0);
  effects.getRefreshEquipment(actor).call(void 0);
  effects.getNotify(actor).call(void 0, `湮灭了${candidates.length} 件装备`, '错误');
  return true;
}

export function useSolarScroll(actor, item, { world, effects, check }) {
  // Refusals come before payment: v1535 spent the energy and then refused (bugfix audit
  // refuse-before-paying).
  if (isScrollMuted(actor, item, effects)) return 0;
  const roomId = world.roomMap[actor.position.y][actor.position.x];
  if (roomId === -1) {
    effects.getNotify(actor).call(void 0, '只能在房间内使用！', '错误');
    return false;
  }
  const room = world.rooms.find((entry) => entry.id === roomId);
  if (!room) return false;
  if (!room.太阳卷轴使用记录) {
    check?.();
    room.太阳卷轴使用记录 = 0;
  }
  const maximumUses = item.强化 ? 3 : 1;
  if (room.太阳卷轴使用记录 >= maximumUses) {
    effects.getNotify(actor).call(void 0, '这个房间的阳光能量已耗尽。', '信息');
    return false;
  }
  const monsters = world.monsters.filter((entry) => entry.房间ID === roomId && entry.当前生命值 > 0);
  if (monsters.length === 0) {
    effects.getNotify(actor).call(void 0, '房间内没有敌人。', '信息');
    return false;
  }
  if (!Reflect.apply(effects.getConsume(actor, item), item, [])) return false;
  let recovered = 0;
  const damage = 30 + (item.强化 ? 20 : 0);
  const recovery = 5 + (item.强化 ? 3 : 0);
  monsters.forEach((monster) => {
    Reflect.apply(effects.getDamageMonster(actor, monster), monster, [damage, '太阳光辉']);
    effects.getCellEffect(actor).call(void 0, [{ x: monster.x, y: monster.y }], 'FFD700', 0);
    recovered += recovery;
  });
  const maximumHealth = 100 + (actor.attributes.最大生命值加成 || 0);
  // 当前生命值 is absolute HP (伤害玩家 subtracts points and caps healing at 100 + bonus); v1535 read
  // it here as a percentage, so with a max-HP bonus heals were scaled wrong and capped at 100
  // (bugfix audit health-absolute-heals).
  const health = actor.attributes.当前生命值;
  const nextHealth = Math.min(maximumHealth, health + recovered);
  check?.();
  if (nextHealth > health) actor.attributes.当前生命值 = nextHealth;
  effects.getNotify(actor).call(void 0, `阳光普照！造成大量伤害并恢复了 ${recovered} 点生命！`, '成功');
  room.太阳卷轴使用记录++;
  actor.activeScrolls.delete(item);
  return true;
}
