import { getLocalWeaponDomain } from './weapon-domain.js';
import { getLocalItemLifecycleDomain } from './item-lifecycle.js';
import { getLocalPotionDomain } from './potion-context.js';
import { assertItemOwner, bindItemContext, getItemOwner } from '../features/items/ownership.js';
import { getLocalActor } from './actor-directory.js';

const localDomains = new WeakMap();
const potionTypes = [
  '药水类',
  '治疗药水',
  '能量药水',
  '狂暴药水',
  '神龟药水',
  '隐身药水',
  '透视药水',
  '神秘药水',
  '硫酸药水',
  '中毒药水',
  '失明药水',
  '冰冻药水',
  '抗火药水',
];

/** Admit one supported inventory root, never a constructor, ground reward or remote snapshot.
 * Local presentation/target adapters remain local-only. Subclasses require their own audit.
 */
export function adoptLocalInventoryItem(runtime, actor, item) {
  if (!item) return false;
  const isSword =
    Object.hasOwn(runtime.types, '钢制长剑') &&
    Object.getPrototypeOf(item) === runtime.types.钢制长剑.prototype;
  const isPotion = potionTypes.some(
    (name) =>
      Object.hasOwn(runtime.types, name) && Object.getPrototypeOf(item) === runtime.types[name].prototype,
  );
  if (!isSword && !isPotion) return false;
  if (actor !== getLocalActor(runtime)) return false;
  if (
    runtime.state.network?.联机模式 ||
    runtime.state.game.游戏状态 === '地图编辑器' ||
    runtime.state.game.游戏状态 === '编辑器游玩'
  )
    return false;
  assertItemOwner(actor, item);
  if (actor.inventory.get(item.唯一标识) !== item) return false;
  // Execution ownership survives drop/re-pickup. Never replace an existing domain bundle.
  if (getItemOwner(item)) return true;
  if (!localDomains.has(runtime)) {
    localDomains.set(
      runtime,
      Object.freeze({
        weapon: getLocalWeaponDomain(runtime).ports,
        inventory: getLocalItemLifecycleDomain(runtime).ports,
        potion: getLocalPotionDomain(runtime).ports,
      }),
    );
  }
  const domains = localDomains.get(runtime);
  bindItemContext(item, actor, {
    inventory: domains.inventory,
    ...(isSword ? { weapon: domains.weapon } : {}),
    ...(isPotion ? { potion: domains.potion } : {}),
  });
  return true;
}
