import { getLocalMonsterTurnPorts } from '../../application/monster-turns.js';
import { sweepDefeatedMonsters } from './roster.js';
import { activateRoomMonsters } from './activation.js';
import { runMonsterTurns } from './actions.js';
import { updateTrackingHint } from './tracking-hud.js';
/**
 * features/monsters/turns
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'features/monsters/turns';

export function install($game) {
  // Original statement 719, HTML line 48779
  $game.defineFunction('处理怪物回合', function 处理怪物回合() {
    return runMonsterTurn(getLocalMonsterTurnPorts($game));
  });
}

/** The grid guard runs first: an unloaded floor never advances monsters. */
export function runMonsterTurn(ports) {
  if (ports.world.地牢.length !== ports.world.地牢大小) return;
  ports.prepareOwnedProjectiles?.();
  sweepDefeatedMonsters(ports);
  const context = activateRoomMonsters(ports);
  runMonsterTurns(ports, context);
  updateTrackingHint(ports);
}
