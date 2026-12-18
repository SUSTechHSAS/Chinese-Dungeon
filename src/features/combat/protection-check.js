import { getActiveEquipment } from '../player/equipment-query.js';

/**
 * features/combat/protection-check
 * Hazmat-suit protection for one explicit owner.
 *
 * `entity` is the thing being protected. The owner's own body is the object the actor context
 * exposes as `position`; the legacy code passed the global `玩家` object, which is the same
 * object for the local actor. Anything else that reaches the pet branch is a pet, whose suit
 * lives in its own equipment map and is spent there — that half never consults the owner.
 *
 * The player-body half is what had to become actor-scoped: it reads the *owner's* active
 * equipment page. Before this change the rule always read the local player's page, so a
 * second player's body could spend the local player's suit (or, with the pet branch, spend
 * a foreign pet's suit without any owner check).
 */

/** The suit covering `entity`, or null when the entity is neither the body nor a pet. */
function findSuit(actor, entity, ports) {
  const Suit = ports.getProtectionType();
  if (entity === actor.position) {
    return getActiveEquipment(actor).find((item) => item instanceof Suit) ?? null;
  }
  if (!(entity instanceof ports.getPetType())) return null;
  const equipment = entity.自定义数据.get('装备') || {};
  return Object.values(equipment).find((item) => item instanceof Suit) ?? null;
}

function breakPetSuit(actor, pet, suit, ports) {
  const slots = pet.自定义数据.get('装备');
  for (const slot in slots) {
    if (slots[slot] === suit) {
      slots[slot] = null;
      Reflect.apply(ports.getRefreshPet(actor, pet), pet, []);
      break;
    }
  }
  ports.getLog(actor).call(void 0, `${pet.名称} 的防化服损坏了！`, '警告');
}

/**
 * True when the hit is absorbed. A suit that reaches zero durability breaks first and then
 * stops protecting, so that hit lands. An indestructible suit absorbs without losing
 * durability. Entities that are neither the owner's body nor a pet are never protected,
 * which is the original null-suit path.
 */
export function checkProtection(actor, entity, ports) {
  const suit = findSuit(actor, entity, ports);
  if (!suit) return false;
  if (suit.自定义数据.get('不可破坏')) return true;

  const durability = suit.自定义数据.get('耐久') - 1;
  suit.自定义数据.set('耐久', durability);
  if (durability <= 0) {
    if (entity === actor.position) {
      ports.getDestroyItem(actor).call(void 0, suit.唯一标识, true);
      ports.getNotify(actor).call(void 0, '防化服不堪重负损坏了！', '错误');
    } else {
      breakPetSuit(actor, entity, suit, ports);
    }
    return false;
  }
  if (entity === actor.position) ports.getRefreshEquipment(actor).call(void 0);
  return true;
}
