import { getLocalActor } from './actor-directory.js';
import { prepareWorldTrackingWind, runWorldTrackingWindTurn } from './world-actor-tracking-wind.js';
import { prepareSkeletonMinions, runSkeletonMinionTurn } from './world-actor-minions.js';
import { shouldTickWorldSurvivalMonster } from './world-survival-stone.js';
import { runLocalFrightenedMonsterTurn } from './monster-movement-turn.js';

const localPorts = new WeakMap();

/** Turn capabilities resolve lazily; the movement and line checks stay world rules. */
function turnEffects(runtime) {
  return {
    getCheckMovement: () => runtime.rules.movement.检查移动可行性,
    getFastLineCheck: () => runtime.rules.pathfinding.快速直线检查,
    getRandom: () => runtime.state.game.prng,
  };
}

/**
 * Local compatibility assembly for the monster turn. The actor carries the position, statuses and
 * tracking counter; equipment queries go through the shared actor helper.
 */
export function getLocalMonsterTurnPorts(runtime) {
  if (!localPorts.has(runtime))
    localPorts.set(runtime, {
      actor: getLocalActor(runtime),
      get headless() {
        return runtime.headless === true;
      },
      get localIsObserver() {
        return runtime.players?.localIsObserver === true;
      },
      prepareOwnedProjectiles: () => {
        prepareWorldTrackingWind(runtime);
        prepareSkeletonMinions(runtime);
      },
      runIndependentMonster: (monster) =>
        runWorldTrackingWindTurn(runtime, monster) || runSkeletonMinionTurn(runtime, monster),
      runFrightenedMonster: (monster) =>
        runLocalFrightenedMonsterTurn(runtime, getLocalActor(runtime), monster),
      shouldTickMonster: (monster) => shouldTickWorldSurvivalMonster(runtime, monster),
      // Every player body in the world (the directory; one local actor in single player).
      get actors() {
        return runtime.players ? runtime.players.list() : [getLocalActor(runtime)];
      },
      effects: turnEffects(runtime),
      get world() {
        return runtime.state.world;
      },
      get data() {
        return runtime.data;
      },
      get types() {
        return runtime.types;
      },
    });
  return localPorts.get(runtime);
}
