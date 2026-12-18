import { checkVictimProtection } from '../../application/protection.js';

/** features/combat/protection: registrations grouped by their actual responsibility. */
export const id = 'features/combat/protection';

export function install($game) {
  // Original statement 760; source retained in content-manifest.json
  // The optional second parameter names the player the protected entity belongs to. Omitted, the
  // rule keeps the original local behaviour; a non-local owner is refused by the adapter.
  $game.defineFunction('检查防化服防护', function 检查防化服防护(实体, 目标玩家 = null) {
    return checkVictimProtection($game, 实体, 目标玩家);
  });
}
