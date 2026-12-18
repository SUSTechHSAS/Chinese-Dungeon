import { getLocalActorScope, getLocalActor } from './actor-directory.js';

import { victimAtCell } from '../features/world/effect-victim.js';
import { detonateSmokeNetwork } from '../features/world/smoke-detonation.js';
import { playerBodies } from './actor-rules.js';
import { isWorldWeaponTarget } from './world-actor-targeting.js';
import { assertWorldActorProjectileContext } from './world-actor-projectiles.js';

const portsByRuntime = new WeakMap();

function assertLocalActor(runtime, actor) {
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Smoke detonation requires this runtime local actor');
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) {
    const actor = getLocalActor(runtime);
    const ports = {
      world: {
        get dungeon() {
          return runtime.state.world.地牢;
        },
        get dungeonSize() {
          return runtime.state.world.地牢大小;
        },
      },
      types: {
        get smoke() {
          return runtime.types.烟雾;
        },
        get smokeBomb() {
          return runtime.types.烟雾弹;
        },
        get bomb() {
          return runtime.types.炸弹;
        },
      },
      effects: {
        assertActor(selectedActor) {
          assertLocalActor(runtime, selectedActor);
        },
        getVictimAtCell(selectedActor, x, y) {
          assertLocalActor(runtime, selectedActor);
          return victimAtCell(getLocalActorScope(runtime).actors, x, y);
        },
        damagePlayer(selectedActor, victim, damage, source) {
          assertLocalActor(runtime, selectedActor);
          return runtime.rules.combat.伤害玩家.call(void 0, damage, source, victim);
        },
        get planCellEffect() {
          return runtime.rules.effects.计划显示格子特效;
        },
        get notify() {
          return runtime.rules.notifications.显示通知;
        },
        playSound(name) {
          return runtime.data.音效管理器.播放音效(name);
        },
      },
    };
    portsByRuntime.set(runtime, ports);
  }
  return portsByRuntime.get(runtime);
}

/** Keep this world rule on the current runtime and admit only its local initiator. */
export function detonateSmokeNetworkForRuntime(runtime, startingSmoke, actor) {
  if (!startingSmoke) return;
  assertLocalActor(runtime, actor);
  return detonateSmokeNetwork(actor, startingSmoke, getPorts(runtime));
}

/** Bomb-triggered smoke retains its actual initiator, including secondary monster credit. */
export function detonateSmokeNetworkForProjectile(runtime, startingSmoke, projectile) {
  assertWorldActorProjectileContext(runtime, projectile);
  const local = getPorts(runtime);
  return detonateSmokeNetwork(projectile.actor, startingSmoke, {
    world: local.world,
    types: local.types,
    effects: {
      assertActor(actor) {
        projectile.check();
        if (actor !== projectile.actor) throw new TypeError('Smoke detonation requires its projectile actor');
      },
      getVictimsAtCell: (x, y) =>
        playerBodies(runtime).filter((body) => body.position.x === x && body.position.y === y),
      damagePlayer(_actor, victim, amount, source) {
        projectile.check();
        return runtime.rules.combat.伤害玩家.call(void 0, amount, source, victim);
      },
      damageMonster(monster, amount, source) {
        if (isWorldWeaponTarget(runtime, monster)) return projectile.damage(monster, amount, source);
      },
      planCellEffect: (...args) => runtime.rules.effects.计划显示格子特效.call(void 0, ...args),
      notify() {},
      playSound() {},
    },
  });
}
