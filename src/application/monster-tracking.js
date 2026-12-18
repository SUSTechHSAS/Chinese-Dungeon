import { runtimeDateNow } from './runtime-clock.js';

import { trackMonster } from '../features/monsters/tracking-movement.js';
import { getLocalActor } from './actor-directory.js';
import { getLocalMonsterTargetingScope } from './monster-targeting.js';
import { isMonsterActorTargetable, nearestTargetableMonsterActor } from './monster-target-lifecycle.js';
import { shouldTickWorldSurvivalSource, shouldTickWorldSurvivalMonster } from './world-survival-stone.js';

const localPorts = new WeakMap();

function getPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const world = {};
    Object.defineProperties(world, {
      size: { get: () => runtime.state.world.地牢大小 },
      dungeon: { get: () => runtime.state.world.地牢 },
      animations: { get: () => runtime.state.world.怪物动画状态 },
    });
    localPorts.set(runtime, {
      world,
      data: {
        get cellTypes() {
          return runtime.data.单元格类型;
        },
      },
      types: {
        get redBlueSwitch() {
          return runtime.types.红蓝开关;
        },
        get greenPurpleSwitch() {
          return runtime.types.绿紫开关;
        },
      },
      effects: {
        now: () => runtimeDateNow(runtime),
      },
    });
  }
  return localPorts.get(runtime);
}

function requireLocalActor(runtime, actor) {
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Monster tracking requires this runtime local actor');
  return getPorts(runtime);
}

/** Compatibility assembly for the current runtime; no remote actor/provider is registered. */
export function trackLocalMonster(runtime, actor, monster) {
  const ports = requireLocalActor(runtime, actor);
  if (shouldTickWorldSurvivalMonster(runtime, monster) === false) return false;
  const body = nearestTargetableMonsterActor(runtime, monster.x, monster.y);
  return body ? trackMonster(body, monster, ports) : false;
}

/** A shared pulse tracks its selected target without substituting the runtime local player. */
export function trackPulseMonsterTarget(runtime, monster, target) {
  if (
    shouldTickWorldSurvivalMonster(runtime, monster) === false ||
    shouldTickWorldSurvivalSource(runtime, target) === false
  )
    return false;
  const owner = getLocalMonsterTargetingScope(runtime).actors.find(
    (body) => body.position === target || body.activePets.includes(target) || body.summons.includes(target),
  );
  if (owner && !isMonsterActorTargetable(runtime, owner)) return false;
  return trackMonster({ position: target }, monster, getPorts(runtime));
}
