/**
 * Upgrade an existing equipment enchantment list in place.
 * This is not fusion's max-level deduplication or fusedBuffs' numeric addition:
 * every lower duplicate is replaced, but any equal/higher duplicate rejects payment.
 * Keep live reads around payment, which may itself change equipment or scroll state.
 */
export function applyEnchantment(
  scroll,
  equipment,
  kind,
  allowedTypes,
  notifyInsufficientEnergy,
  operations,
) {
  const check = operations?.check ?? (() => {});
  check();
  if (equipment.自定义数据.get('附魔')) {
    if (
      !equipment.自定义数据
        .get('附魔')
        .some((effect) => effect.种类 === kind && effect.等级 >= scroll.品质) &&
      allowedTypes.includes(equipment.类型)
    ) {
      check();
      const paid = operations ? operations.consume() : scroll.消耗能量();
      check();
      if (!paid) {
        notifyInsufficientEnergy();
        check();
        return false;
      }
      let upgraded = false;
      equipment.自定义数据.get('附魔').forEach((effect, index, effects) => {
        check();
        if (effect.种类 === kind && effect.等级 < scroll.品质) {
          check();
          effects[index] = checkedRecord({ 种类: kind, 等级: scroll.品质 }, check);
          upgraded = true;
        }
      });
      check();
      if (!upgraded)
        equipment.自定义数据.get('附魔').push(checkedRecord({ 种类: kind, 等级: scroll.品质 }, check));
      check();
      return true;
    }
  }
  check();
  return false;
}
// Check after RHS getters, while retaining the already-selected assignment/call target.
function checkedRecord(record, check) {
  check();
  return record;
}
