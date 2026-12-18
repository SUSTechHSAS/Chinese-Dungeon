import { getLocalActor } from './actor-directory.js';
import { isWorldActor, messageFor, presentPlayerBodies } from './actor-rules.js';
import { captureMonsterActorTarget } from './monster-target-lifecycle.js';
import { isWorldEnvironmentTarget, worldEnvironmentTargets } from './world-environment-targets.js';

import { selectActorLanding } from './player-landing-selector.js';
import { victimAtCell } from '../features/world/effect-victim.js';

const portsByRuntime = new WeakMap();

function assertLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Ranged trap requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Ranged trap only has capabilities for the runtime local actor');
}

/** Runtime-local bridge for the existing ranged-trap action; no remote movement is implied. */
export function getLocalRangedTrapPorts(runtime, actor) {
  assertLocalActor(runtime, actor);
  if (!portsByRuntime.has(runtime)) {
    const world = {};
    for (const [name, key] of [
      ['visitedRooms', '已访问房间'],
      ['roomMap', '房间地图'],
    ])
      Object.defineProperty(world, name, { get: () => runtime.state.world[key] });

    const assertSelectedActor = (selectedActor) => assertLocalActor(runtime, selectedActor);
    // The shot player may be another player's body (application/world-actors.js).
    const assertVictim = (selectedActor) => {
      if (!isWorldActor(runtime, selectedActor)) assertSelectedActor(selectedActor);
    };
    const effects = {
      getFastLineCheck: (selectedActor) => {
        assertSelectedActor(selectedActor);
        return runtime.rules.pathfinding.快速直线检查;
      },
      getStraightPath: (selectedActor) => {
        assertSelectedActor(selectedActor);
        return runtime.rules.pathfinding.获取直线路径;
      },
      getPlanCellEffects: (selectedActor) => {
        assertSelectedActor(selectedActor);
        return runtime.rules.effects.计划显示格子特效;
      },
      getDamagePlayer: (selectedActor) => {
        assertVictim(selectedActor);
        return runtime.rules.combat.伤害玩家;
      },
      getCheckMovement: (selectedActor) => {
        assertVictim(selectedActor);
        return runtime.rules.movement.检查移动可行性;
      },
      getLanding: (selectedActor) => {
        assertVictim(selectedActor);
        return selectActorLanding(runtime, selectedActor);
      },
      getAddLog: (selectedActor) => {
        assertVictim(selectedActor);
        return messageFor(runtime, selectedActor, runtime.rules.notifications.添加日志);
      },
      getRender: (selectedActor) => {
        assertVictim(selectedActor);
        return runtime.rules.renderer.绘制;
      },
    };

    portsByRuntime.set(runtime, {
      actor: getLocalActor(runtime),
      world,
      effects,
      bodies: (selectedActor) => {
        assertSelectedActor(selectedActor);
        return worldEnvironmentTargets(runtime);
      },
      canTargetActor: (body) => isWorldEnvironmentTarget(runtime, body),
      captureActor: (body) =>
        isWorldActor(runtime, body) ? captureMonsterActorTarget(runtime, body) : () => true,
      playerAt: (x, y, except) =>
        presentPlayerBodies(runtime).some(
          (body) => body !== except && body.position.x === x && body.position.y === y,
        ),
      getVictimAtCell: (selectedActor, x, y) => {
        assertSelectedActor(selectedActor);
        return victimAtCell(worldEnvironmentTargets(runtime), x, y);
      },
    });
  }
  return portsByRuntime.get(runtime);
}
