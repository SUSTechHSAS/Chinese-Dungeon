import { assertItemOwner } from '../items/ownership.js';

/**
 * Spend the actor's stored energy units. The legacy model mixes percentages and
 * absolute values, so this operation deliberately performs no unit conversion.
 * Ports resolve rules/settings when used; scroll callbacks may replace actor state.
 */
export function spendEnergy(actor, amount, isScroll, ports) {
  if (ports.getInfiniteEnergy()) return true;
  const maximum = ports.getInitialEnergy();
  if (actor.attributes.当前能量值 === undefined) actor.attributes.当前能量值 = maximum;

  const remaining = actor.attributes.当前能量值 - amount;
  if (remaining < 0) {
    if (actor.activeScrolls.size > 0) {
      actor.activeScrolls.forEach((scroll) => {
        assertItemOwner(actor, scroll);
        actor.activeScrolls.delete(scroll);
        assertItemOwner(actor, scroll);
        const unload = scroll.卸下;
        assertItemOwner(actor, scroll);
        Reflect.apply(unload, scroll, []);
      });
    }
    ports.getRefreshEquipment().call(void 0);
    if (isScroll) ports.getNotify().call(void 0, '能量不足，已自动取消卷轴效果', '信息');
    return false;
  }

  actor.attributes.当前能量值 = remaining;
  return true;
}

/**
 * First resource phase: health recovers now, while energy is accumulated for
 * settlement after the world's turn. Keep the original mixed resource units.
 */
export function prepareTurnResources(actor, ports) {
  const maximumEnergy = ports.getInitialEnergy() || 100;
  const maximumHealth = 100 + (actor.attributes.最大生命值加成 || 0);
  if (actor.attributes.当前能量值 === undefined) actor.attributes.当前能量值 = maximumEnergy;
  if (actor.attributes.当前生命值 === undefined) actor.attributes.当前生命值 = maximumHealth;

  let energyChange = 0;
  if ((actor.attributes.能量自然恢复 || 0) > 0) {
    energyChange += (actor.attributes.能量自然恢复 / maximumEnergy) * 100;
  }
  if ((actor.attributes.生命自然恢复 || 0) > 0) {
    const recoveredPercent = (actor.attributes.生命自然恢复 / maximumHealth) * 100;
    actor.attributes.当前生命值 = Math.min(
      maximumHealth,
      actor.attributes.当前生命值 + (maximumHealth * recoveredPercent) / 100,
    );
  }
  return { maximumEnergy, energyChange };
}

/** Second resource phase: use the captured maximum but read current actor state. */
export function settleTurnEnergy(actor, context, ports) {
  const { maximumEnergy } = context;
  let energyChange = context.energyChange;
  if (actor.attributes.当前能量值 < 70) {
    energyChange += (Math.round(ports.getRandom().call(void 0) * 5) / 5 / maximumEnergy) * 100;
  }
  if (actor.attributes.能量流失 > 0) {
    energyChange -= (actor.attributes.能量流失 / maximumEnergy) * 100;
  }
  if (energyChange !== 0) {
    actor.attributes.当前能量值 = Math.max(0, Math.min(100, actor.attributes.当前能量值 + energyChange));
  }
}
