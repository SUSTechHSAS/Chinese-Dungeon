import { callItemWorkflowEffect, callItemWorkflowMethod } from './workflow-scope.js';
import { assertItemOwner } from './ownership.js';
export { refundConfiguredItemEnergy as refundConfiguredScrollEnergy } from './item-energy.js';

/** These scrolls retain an equipped on/off state, unlike one-shot actions or target dialogs. */
export const PASSIVE_SCROLL_NAMES = Object.freeze(['神秘卷轴', '时间卷轴', '迅捷卷轴', '贪婪卷轴']);

export function getScrollFinalEnergyCost(scroll) {
  return Math.max(scroll.自定义数据.get('能量消耗') - (scroll.强化 ? 2 : 0), 0);
}

export function consumeScrollEnergy(actor, item, { world, effects }) {
  if (world.weather.includes('诡魅')) {
    actor.activeScrolls.delete(item);
    if (Reflect.apply(effects.getUnload(actor, item), item, []))
      effects.getNotify(actor).call(void 0, '不论如何念咒，卷轴依然无法启用...', '信息', true);
    return false;
  }
  return effects.getSpendEnergy(actor).call(void 0, item.最终能量消耗, true);
}

export function isScrollMuted(actor, item, effects) {
  if (item.自定义数据.get('静默回合') > 0) {
    effects
      .getNotify(actor)
      .call(
        void 0,
        `${Reflect.apply(effects.getName(actor, item), item, [])} 被浸湿了，暂时无法使用！(剩余 ${item.自定义数据.get('静默回合')} 回合)`,
        '警告',
      );
    return true;
  }
  return false;
}

/** The long offline mute message is shared; request-only items may have a distinct short message. */
export function isWorkflowScrollMuted(scope) {
  scope.check();
  const muted = isScrollMuted(scope.actor, scope.item, {
    getName: () =>
      function () {
        return callItemWorkflowMethod(scope, scope.item, '获取名称');
      },
    getNotify: () => {
      const notify = scope.ports.effects.getNotify(scope.actor);
      scope.check();
      return (...args) => callItemWorkflowEffect(scope, notify, args);
    },
  });
  scope.check();
  return muted;
}

export function usePassiveScroll(actor, item, { effects }) {
  return isScrollMuted(actor, item, effects) ? 0 : true;
}

export function removeActiveScroll(actor, item) {
  if (actor.activeScrolls.has(item)) actor.activeScrolls.delete(item);
}

export function destroyScrollItem(actor, item, destroyBase) {
  assertItemOwner(actor, item);
  removeActiveScroll(actor, item);
  assertItemOwner(actor, item);
  const result = Reflect.apply(destroyBase, item, []);
  assertItemOwner(actor, item);
  return result;
}

export function unequipScrollItem(actor, item, ports, unequipBase) {
  assertItemOwner(actor, item);
  const equipped = item.已装备;
  assertItemOwner(actor, item);
  if (!equipped) return false;
  unloadEquippedScroll(actor, item, ports);
  assertItemOwner(actor, item);
  const result = Reflect.apply(unequipBase, item, []);
  assertItemOwner(actor, item);
  return result;
}

export function unloadEquippedScroll(actor, item, { effects }) {
  if (actor.activeScrolls.has(item)) {
    actor.activeScrolls.delete(item);
    Reflect.apply(effects.getUnload(actor, item), item, []);
  }
}
