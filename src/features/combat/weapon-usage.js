import { assertItemOwner } from '../items/ownership.js';
import { roundDurability } from '../items/durability.js';

/** Standard weapon settlement; specialized costs and timing stay with their weapons. */
export function settleWeaponUse(weapon, getDestroy, getNotify, actor, options = {}) {
  const checkOwner = () => {
    if (actor !== undefined) assertItemOwner(actor, weapon);
    options.check?.();
  };
  const checkedValue = (value) => {
    checkOwner();
    return value;
  };
  checkOwner();
  weapon.自定义数据.set(
    '耐久',
    checkedValue(roundDurability(
      weapon.自定义数据.get('耐久') -
        (options.durabilityCost ?? options.getDurabilityCost?.() ?? weapon.耐久消耗),
    )),
  );
  checkOwner();
  if (weapon.自定义数据.get('耐久') <= 0) {
    // Resolve callbacks before evaluating item getters, matching the original call expressions.
    const destroy = getDestroy();
    checkOwner();
    const id = weapon.唯一标识;
    checkOwner();
    Reflect.apply(destroy, void 0, [id, true]);
    checkOwner();
    if (getNotify) {
      const notify = getNotify();
      checkOwner();
      const message = `${weapon.名称} 已损坏！`;
      checkOwner();
      Reflect.apply(notify, void 0, [message, '警告']);
      checkOwner();
    }
  }
  checkOwner();
  weapon.自定义数据.set(
    '冷却剩余',
    checkedValue(options.getCooldown ? options.getCooldown() : weapon.最终冷却回合),
  );
  checkOwner();
}
