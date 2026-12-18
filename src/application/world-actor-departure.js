import { clearMonsterTargetsForActor } from './monster-target-lifecycle.js';
import { cancelWorldActorGrapple } from './world-actor-grapple.js';
import { cancelWorldActorSniper } from './world-actor-sniper.js';
import { cancelWorldActorWeaponBurst } from './world-actor-weapons.js';
import { cancelWorldActorPortal } from './item-portal.js';
import { cancelWorldActorTeleportPoint } from './world-teleport-points.js';
import { retireWorldUpgradeActor } from './world-actor-upgrade.js';
import { cancelWorldActorShop } from './world-actor-shop.js';
import { cancelWorldActorRepair } from './world-actor-repair.js';
import { cancelWorldActorWish } from './world-actor-wishing-well.js';
import { cancelWorldActorCleansing } from './world-actor-cleansing-stone.js';
import { cancelWorldActorShrine } from './world-actor-shrine.js';
import { cancelWorldActorAltar } from './world-actor-altars.js';
import { cancelWorldActorDialogue } from './world-actor-dialogue.js';
import { cancelActorObstaclePlacement } from './world-actor-obstacles.js';
import { cancelWorldActorWarpGate } from './world-actor-warp-gate.js';
import { cancelWorldActorPetInteraction } from './world-actor-pet-interactions.js';
import { suspendWorldActorPets } from './world-actor-pets.js';
import { cancelWorldActorScrollInteraction } from './world-actor-scroll-interactions.js';
import { retireWorldSurvivalStoneForActor } from './world-survival-stone.js';
import { departWorldActorRoomChallenge } from './room-challenges.js';
import { cancelWorldActorTrade } from './world-party-trade.js';

/** Run on the original Host FIFO after admitted work. Only input/interaction ownership retires;
 * identity, carried gear, permanent stats and already-placed world effects remain recoverable. */
export function retireWorldActorAbsentInput(runtime, actor, { suspended = false } = {}) {
  clearMonsterTargetsForActor(runtime, actor);
  suspendWorldActorPets(runtime, actor);
  cancelWorldActorGrapple(runtime, actor);
  cancelWorldActorSniper(runtime, actor);
  cancelWorldActorPortal(runtime, actor);
  cancelWorldActorTeleportPoint(runtime, actor);
  // The host gives a suspended holder a bounded opportunity to resume the same offer.
  if (!suspended) retireWorldUpgradeActor(runtime, actor);
  // A suspended connection retains its quote until expiry. The host clears both confirmations.
  if (!suspended) cancelWorldActorTrade(runtime, actor, 'peer-left');
  for (const item of new Set([...actor.inventory.values(), ...actor.equipment.values()]))
    cancelWorldActorWeaponBurst(item);
  for (const cancel of [
    cancelWorldActorShop,
    cancelWorldActorRepair,
    cancelWorldActorWish,
    cancelWorldActorCleansing,
    cancelWorldActorShrine,
    cancelWorldActorAltar,
    cancelActorObstaclePlacement,
    cancelWorldActorWarpGate,
    cancelWorldActorPetInteraction,
    cancelWorldActorScrollInteraction,
  ])
    cancel(runtime, actor);
  // A resumed body may continue its still-valid NPC step. Expiry, actual departure and
  // the regular world/session validity checks still release the cursor and movement lock.
  if (!suspended) cancelWorldActorDialogue(runtime, actor, true);
  // Restore the stone arena before ordinary challenge doors are considered for rescue/exit.
  retireWorldSurvivalStoneForActor(runtime, actor, 'inactive');
  departWorldActorRoomChallenge(runtime, actor);
}
