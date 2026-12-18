import { createWorldActorProjectileContext } from './world-actor-projectiles.js';

/** Status damage and the fire it creates outlive the weapon, but not its caster or world.
 * Both status ticks and native movement-time burning/poisoning retain the same damage credit.
 */
export function createWorldActorWeaponStatusType(runtime, actor, ports) {
  return createWorldActorProjectileContext(runtime, actor).createStatusType(actor, ports);
}
