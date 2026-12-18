import { isScrollMuted } from './scroll-lifecycle.js';

export function countActiveScrolls(actor, Type, label, { effects, check, checkItem }, getMultiplier) {
  let count = 0;
  if (typeof actor.activeScrolls !== 'undefined' && actor.activeScrolls instanceof Set) {
    actor.activeScrolls.forEach((scroll) => {
      checkItem?.(scroll);
      if (scroll instanceof Type) count++;
    });
  } else {
    effects.warn(`${label}：无法访问或类型错误的 当前激活卷轴列表，无法计算加成。`);
    return 0;
  }
  const result = getMultiplier ? count * getMultiplier() : count;
  check?.();
  return result;
}

export function useBonusScroll(actor, item, attribute, getBonus, { effects, check, noteBonus }) {
  if (isScrollMuted(actor, item, effects)) return 0;
  const method = getBonus();
  check?.();
  const bonus = Reflect.apply(method, item, []);
  check?.();
  const attributes = actor.attributes,
    value = actor.initialAttributes[attribute] + bonus;
  check?.();
  noteBonus?.(attribute, bonus);
  attributes[attribute] = value;
  return true;
}

export function unloadBonusScroll(actor, item, attribute, getBonus, { check } = {}) {
  const method = getBonus();
  check?.();
  const bonus = Reflect.apply(method, item, []);
  check?.();
  const updated = actor.initialAttributes[attribute] + bonus;
  const attributes = actor.attributes,
    value = Math.max(actor.initialAttributes[attribute], updated);
  check?.();
  attributes[attribute] = value;
  return true;
}
