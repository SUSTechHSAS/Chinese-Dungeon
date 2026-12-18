/** Refund the raw configured cost (not strengthened cost), preserving the selected assignment target. */
export function refundConfiguredItemEnergy(actor, item, settings, check = () => {}) {
  check();
  assignRefund(actor.attributes, () =>
    checkedRefund(
      Math.min(
        100,
        actor.attributes.当前能量值 + (item.自定义数据.get('能量消耗') / settings.initialEnergy) * 100,
      ),
      check,
    ),
  );
}

// These assignments came from class methods; keep them strict in the browser IIFE too.
function assignRefund(attributes, calculate) {
  'use strict';
  attributes.当前能量值 = calculate();
}

function checkedRefund(value, check) {
  check();
  return value;
}
