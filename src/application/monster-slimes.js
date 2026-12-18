import { createLocalStatusEffectType } from './player-status-effect.js';
import {
  attackBigSlime,
  attackSmallSlime,
  damageBigSlime,
  splitBigSlime,
} from '../features/monsters/slimes.js';
import { getLocalActor } from './actor-directory.js';
import { hasOtherPlayers, isWorldActor, playerBodies, playerHitBy, statusTypeFor } from './actor-rules.js';
import { captureMonsterActorTarget } from './monster-target-lifecycle.js';
import { isWorldEnvironmentTarget } from './world-environment-targets.js';

const localPorts = new WeakMap();

/** Local compatibility assembly for the separate slime attack and split rules. */
export function getLocalMonsterSlimePorts(runtime) {
  if (!localPorts.has(runtime)) {
    const actor = getLocalActor(runtime);
    const world = {};
    Object.defineProperty(world, 'monsterStatuses', {
      get: () => runtime.state.world.怪物状态表,
      set: (value) => {
        runtime.state.world.怪物状态表 = value;
      },
    });
    const data = {};
    Object.defineProperty(data, 'activeMonsterState', {
      get: () => runtime.data.怪物状态.活跃,
    });
    Object.defineProperty(data, 'slowIcon', {
      get: () => runtime.state.render.图标映射.缓慢,
    });
    const types = {};
    Object.defineProperty(types, 'bigSlime', { get: () => runtime.types.大史莱姆怪物 });
    Object.defineProperty(types, 'smallSlime', { get: () => runtime.types.小史莱姆怪物 });
    const owner = (selectedActor) => {
      if (selectedActor !== actor) throw new TypeError('Slime actor does not match runtime');
    };
    // The slowed player may be another player's body (application/world-actors.js).
    const target = {
      captureVictim: (selectedActor, monster) => {
        owner(selectedActor);
        if (!hasOtherPlayers(runtime) && runtime.players?.localIsObserver !== true) return null;
        const target = monster.目标;
        const bodies = playerBodies(runtime).filter((body) => isWorldEnvironmentTarget(runtime, body));
        const victim =
          target &&
          (bodies.find((body) => body.position.x === target.x && body.position.y === target.y) ??
            bodies.find((body) => body.activePets.includes(target) || body.summons.includes(target)));
        // Ordinary local attacks retain their original post-hit reads. A native attack must
        // retain its actual victim before death clears the target; it cannot fall back to observer.
        if (!isWorldActor(runtime, victim) && runtime.players?.localIsObserver !== true) return null;
        return {
          actor: victim,
          current: victim ? captureMonsterActorTarget(runtime, victim) : () => false,
        };
      },
      victim: (selectedActor, monster) => {
        owner(selectedActor);
        return playerHitBy(runtime, monster, selectedActor);
      },
    };
    const effects = {
      getStatusType: (selectedActor) => {
        if (isWorldActor(runtime, selectedActor)) return statusTypeFor(runtime, selectedActor);
        owner(selectedActor);
        return createLocalStatusEffectType(runtime);
      },
      getPositionAvailable: (selectedActor) => {
        owner(selectedActor);
        return runtime.rules.placement.位置是否可用;
      },
      getAdjacentMove: (selectedActor) => {
        owner(selectedActor);
        return runtime.rules.portals.快速检查相邻移动;
      },
      getPlaceMonster: (selectedActor) => {
        owner(selectedActor);
        return runtime.rules.placement.放置怪物到单元格;
      },
      getRandom: (selectedActor) => {
        owner(selectedActor);
        return runtime.state.game.prng;
      },
      getAddLog: (selectedActor) => {
        owner(selectedActor);
        return runtime.rules.notifications.添加日志;
      },
    };
    localPorts.set(runtime, { actor, world, data, types, effects, target });
  }
  return localPorts.get(runtime);
}

export { attackBigSlime, attackSmallSlime, damageBigSlime, splitBigSlime };
