import { CLEANSING_PRICE_SOURCE } from '../items/cleansing-permanent-buffs.js';
import { UPGRADE_HISTORY } from './bonus-summary.js';

/** Return the actual fresh literal assigned by the native rebuild, not a getter-selected alias. */
export function rebuildActorAttributes(actor) {
  const attributes = { ...actor.initialAttributes };
  actor.attributes = attributes;
  Object.keys(actor.permanentBuffs).forEach((key) => {
    if (key !== '已获得效果' && key !== CLEANSING_PRICE_SOURCE && key !== UPGRADE_HISTORY) {
      if (typeof actor.attributes[key] === 'number' && typeof actor.permanentBuffs[key] === 'number') {
        actor.attributes[key] = (actor.attributes[key] || 0) + actor.permanentBuffs[key];
      } else {
        actor.attributes[key] = actor.permanentBuffs[key];
      }
    }
  });
  actor.attributes.已获得神龛效果 = Array.from(actor.permanentBuffs.已获得效果);
  return attributes;
}

/** Keep the legacy undefined result and native getter/write order. */
export function applyPermanentBuffs(actor) {
  rebuildActorAttributes(actor);
}
