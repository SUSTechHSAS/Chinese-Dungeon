import { checkProtection } from '../features/combat/protection-check.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor, protectionFor } from './actor-rules.js';

/**
 * application/protection
 * The local composition of the hazmat-suit check.
 *
 * The suit lookup is actor-scoped (`features/combat/protection-check.js`), but the capabilities
 * it needs — destroying a broken suit, refreshing the equipment panel, updating a pet's
 * management window — are all local UI/inventory callbacks. Cross-player hits are refused for
 * the same reason damage settlement is: charging a second player's suit and then destroying the
 * item through the local panel is worse than declining.
 */

const localPorts = new WeakMap();

function protectionPorts(runtime) {
  if (!localPorts.has(runtime)) {
    localPorts.set(runtime, {
      getProtectionType: () => runtime.types.防化服,
      getPetType: () => runtime.types.宠物,
      getDestroyItem: () => runtime.rules.inventory.处理销毁物品,
      getNotify: () => runtime.rules.notifications.显示通知,
      getLog: () => runtime.rules.notifications.添加日志,
      getRefreshEquipment: () => runtime.rules.equipment.更新装备显示,
      getRefreshPet: (_actor, pet) => pet.更新宠物管理窗口,
    });
  }
  return localPorts.get(runtime);
}

/**
 * True when the victim's suit absorbs the hit. An omitted owner keeps the original local
 * behaviour; an explicit non-local owner is refused and warns instead of silently spending
 * the local player's suit.
 */
export function checkVictimProtection(runtime, entity, owner = null) {
  const local = getLocalActor(runtime);
  if (owner && owner !== local) {
    // Another player's body in this world checks (and wears out) its own suit.
    if (isWorldActor(runtime, owner)) return protectionFor(runtime, owner)(entity);
    runtime.platform?.console?.warn?.(
      `检查防化服防护：拒绝把防护结算给非本地玩家 ${String(owner.id)}（需要按 actor 装配的能力）`,
    );
    return false;
  }
  return checkProtection(local, entity, protectionPorts(runtime));
}
