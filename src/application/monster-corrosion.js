import { getLocalMonsterTargetingScope } from './monster-targeting.js';
import { resolveMonsterSkillTarget } from '../features/monsters/skill-target.js';
import { checkVictimProtection } from './protection.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor, messageFor, statusTypeFor } from './actor-rules.js';
import { captureMonsterActorPresence, captureMonsterActorTarget } from './monster-target-lifecycle.js';
import { isPlayerOwnedPetPresent } from './world-actor-presence.js';

const localPorts = new WeakMap();

/** Local compatibility assembly for corrosion's post-hit player and pet effects. */
export function getLocalMonsterCorrosionPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const actor = getLocalActor(runtime);
    const assertLocalActor = (selectedActor) => {
      if (selectedActor !== actor) throw new TypeError('Corrosion status owner is not local');
    };
    // The corroded player may be another player's body (application/world-actors.js): the status
    // is its own and the message is not shown on this screen.
    const other = (selectedActor) => isWorldActor(runtime, selectedActor);
    const world = {};
    Object.defineProperty(world, 'monsterStatuses', {
      get: () => runtime.state.world.怪物状态表,
    });
    const types = {};
    Object.defineProperty(types, 'pet', { get: () => runtime.types.宠物 });
    const effects = {
      getProtection: (selectedActor, victim) => checkVictimProtection(runtime, victim, selectedActor),
      getStatusType: (selectedActor) => {
        if (other(selectedActor)) return statusTypeFor(runtime, selectedActor);
        assertLocalActor(selectedActor);
        return runtime.types.状态效果;
      },
      getLog: (selectedActor) => {
        if (other(selectedActor)) return messageFor(runtime, selectedActor, null);
        assertLocalActor(selectedActor);
        return runtime.rules.notifications.添加日志;
      },
    };
    const targetingScope = getLocalMonsterTargetingScope(runtime);
    localPorts.set(runtime, {
      actor,
      world,
      types,
      effects,
      targeting: {
        captureActor: (owner) => captureMonsterActorTarget(runtime, owner),
        capturePet: (owner, pet) => {
          const current = captureMonsterActorPresence(runtime, owner);
          return () =>
            current() &&
            isPlayerOwnedPetPresent(runtime, owner, pet) &&
            pet.自定义数据.get('当前生命值') > 0 &&
            !pet.自定义数据.get('休眠中');
        },
        resolve: (selectedActor, monster) => {
          assertLocalActor(selectedActor);
          return resolveMonsterSkillTarget(targetingScope, monster);
        },
      },
    });
  }
  return localPorts.get(runtime);
}
