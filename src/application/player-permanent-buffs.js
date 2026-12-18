import { applyPermanentBuffs } from '../features/player/actor-attributes.js';
import { getLocalActor } from './actor-directory.js';
import { updateHudBonuses } from './hud-bonuses.js';

export const id = 'application/player-permanent-buffs';

export function applyCurrentLocalPermanentBuffs(runtime) {
  const result = applyPermanentBuffs(getLocalActor(runtime));
  updateHudBonuses(runtime);
  return result;
}
