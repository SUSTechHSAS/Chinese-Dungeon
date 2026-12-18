import { assertItemOwner } from '../items/ownership.js';
import { applyActorArmorCharge } from '../player/actor-status-effect.js';
import {
  armorChargeSource,
  armorChargeStatus,
  removeArmorCharge as removeTrackedArmorCharge,
} from '../player/armor-charge.js';
import { takeArmorBreak, armorReactionValue } from './armor-break.js';

/** Charge identity is the amulet instance, not its class/name or another actor's status. */
export function findArmorCharge(actor, item) {
  assertItemOwner(actor, item);
  return actor.statuses.find(
    (status) => (armorChargeSource(status, item) ?? status.来源 === item) && status.类型 === '充能',
  );
}

/** Runs after ordinary armor settlement, even when that settlement destroys the amulet. */
export function absorbArmorLightning(item, { actor, ports, getStatusType }) {
  const { effects, data } = ports;
  const breaking = takeArmorBreak(item);
  assertItemOwner(actor, item);
  effects.getLog(actor).call(void 0, `${item.名称} 吸收了落雷！`, '成功');
  assertItemOwner(actor, item);
  const existing = findArmorCharge(actor, item);
  // Keep the random draw before testing the previously captured status.
  const random = effects.getRandom(actor).call(void 0);
  assertItemOwner(actor, item);
  if (random < armorReactionValue(item, breaking, '充能概率') && !existing) {
    const duration = armorReactionValue(item, breaking, '充能持续时间');
    const bonus = armorReactionValue(item, breaking, '充能攻击加成值');
    const Status = getStatusType();
    const status = new Status(
      '充能',
      data.effectColors[data.effectNames.充能],
      '⚡',
      duration,
      null,
      item,
      null,
      bonus,
    );
    assertItemOwner(actor, item);
    if (!applyActorArmorCharge(actor, status, item, bonus)) actor.attributes.攻击加成 += bonus;
    effects.getNotify(actor).call(void 0, '你感到了电流的涌动，攻击力提升！', '成功');
  } else {
    const recovered = armorReactionValue(item, breaking, '能量恢复量');
    actor.attributes.当前能量值 = Math.min(
      100,
      actor.attributes.当前能量值 + (recovered / effects.getInitialEnergy(actor)) * 100,
    );
    effects.getNotify(actor).call(void 0, `护符转化雷电，恢复了 ${recovered} 点能量！`, '成功');
    effects.getShowHUD(actor).call(void 0);
  }
  return 0;
}

/** Source expiry subtracts the item's current bonus only while its own status still exists. */
export function removeArmorCharge(item, { actor }) {
  assertItemOwner(actor, item);
  const tracked = armorChargeStatus(actor, item);
  if (tracked && removeTrackedArmorCharge(tracked, actor, item)) return;
  const bonus = item.自定义数据.get('充能攻击加成值');
  if (findArmorCharge(actor, item) && bonus > 0) {
    assertItemOwner(actor, item);
    actor.attributes.攻击加成 -= bonus;
  }
}
