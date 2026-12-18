import { assertItemOwner } from '../items/ownership.js';

/** Each delayed shot retains its actor, but re-resolves the current slot, rules and target list. */
export function burstPlayerWeapon(actor, weapon, count, current, effects) {
  assertItemOwner(actor, weapon);
  if (current >= count) return;
  const active = actor.equipment.get(weapon.装备槽位);
  assertItemOwner(actor, active);
  if (!active) return;
  const { 怪物: monsters, 路径: paths } = effects
    .getTargets(actor)
    .call(void 0, active.自定义数据.get('攻击目标数'), active.最终攻击范围);
  assertItemOwner(actor, weapon);
  assertItemOwner(actor, active);
  if (!monsters) return;
  const success = Reflect.apply(effects.getUseWeapon(actor, active), active, [
    monsters,
    paths,
    actor.position,
  ]);
  assertItemOwner(actor, weapon);
  assertItemOwner(actor, active);
  if (success && current < count - 1) {
    assertItemOwner(actor, active);
    active.自定义数据.set('冷却剩余', 0);
    effects.getTimeout(actor).call(
      void 0,
      () => {
        assertItemOwner(actor, weapon);
        assertItemOwner(actor, active);
        if (!effects.getBurst(actor).call(void 0, weapon, count, current + 1)) {
          assertItemOwner(actor, active);
          active.自定义数据.set('冷却剩余', active.最终冷却回合);
        }
      },
      200,
    );
  }
  return success;
}

export function unequipPlayerSlot(actor, slot, effects) {
  const item = actor.equipment.get(slot);
  assertItemOwner(actor, item);
  if (!item) return;
  Reflect.apply(effects.getUnequip(actor, item), item, []);
  assertItemOwner(actor, item);
  effects.getNotify(actor).call(void 0, '已卸下', '成功');
  effects.getRefreshEquipment(actor).call(void 0);
  effects.getRefreshInventory(actor).call(void 0);
  effects.animateSlot(actor, slot);
}
