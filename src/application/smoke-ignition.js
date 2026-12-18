import { getLocalActorScope, getLocalActor } from './actor-directory.js';
import { isWorldActor, itemDomainsFor, playerBodies, statusTypeFor } from './actor-rules.js';
import { isWorldWeaponTarget } from './world-actor-targeting.js';
import { getLocalStatusEffectPorts } from './player-status-effect.js';
import { assertWorldActorProjectileContext } from './world-actor-projectiles.js';
import { victimAtCell } from '../features/world/effect-victim.js';
import { igniteSmokeNetwork } from '../features/world/smoke-ignition.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  const world = {};
  Object.defineProperties(world, {
    dungeon: { get: () => runtime.state.world.地牢 },
    dungeonSize: { get: () => runtime.state.world.地牢大小 },
  });

  const types = {};
  for (const [name, key] of [
    ['smoke', '烟雾'],
    ['smokeBomb', '烟雾弹'],
    ['statusEffect', '状态效果'],
  ]) {
    Object.defineProperty(types, name, { get: () => runtime.types[key] });
  }
  types.createFireItem = (configuration) => new runtime.types.火焰物品(configuration);

  const data = {};
  Object.defineProperties(data, {
    effectColors: { get: () => runtime.data.效果颜色编号映射 },
    effectNames: { get: () => runtime.data.效果名称编号映射 },
  });

  const effects = {
    placeFire(fire, x, y) {
      return runtime.rules.placement.放置物品到单元格.call(void 0, fire, x, y);
    },
    getVictimAtCell(x, y) {
      return victimAtCell(getLocalActorScope(runtime).actors, x, y);
    },
    // Another player's body standing in the smoke burns itself (application/world-actors.js).
    createPlayerStatusEffectForActor(actor) {
      if (actor !== getLocalActor(runtime) && !isWorldActor(runtime, actor))
        throw new TypeError('Smoke ignition status requires this runtime local actor');
      const StatusEffect = statusTypeFor(runtime, actor);
      return (type, color, icon, duration, remainingTurns = null, source = null, strength = 1) =>
        new StatusEffect(type, color, icon, duration, remainingTurns, source, actor, strength);
    },
    damagePlayer(victim, damage, source) {
      return runtime.rules.combat.伤害玩家.call(void 0, damage, source, victim);
    },
    notify(...args) {
      return runtime.rules.notifications.显示通知.call(void 0, ...args);
    },
    planCellEffect(...args) {
      return runtime.rules.effects.计划显示格子特效.call(void 0, ...args);
    },
  };

  const ports = { world, types, data, effects };
  Object.defineProperty(world, 'removeSmoke', {
    value(smoke) {
      return Reflect.apply(smoke.移除自身, smoke, []);
    },
  });
  return ports;
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function igniteSmokeNetworkForRuntime(runtime, startingSmoke) {
  if (!startingSmoke) return;
  return igniteSmokeNetwork(startingSmoke, getPorts(runtime));
}

export function igniteSmokeNetworkForProjectile(runtime, startingSmoke, projectile) {
  assertWorldActorProjectileContext(runtime, projectile);
  const base = getPorts(runtime);
  const types = Object.create(base.types);
  Object.defineProperties(types, {
    statusEffect: { value: projectile.createStatusType() },
    createFireItem: { value: (config) => projectile.createFire(config) },
  });
  return igniteSmokeNetwork(startingSmoke, {
    ...base,
    types,
    effects: {
      ...base.effects,
      notify() {},
      canDamageMonster: (monster) => isWorldWeaponTarget(runtime, monster),
      damageMonster: (monster, amount, source) => projectile.damage(monster, amount, source),
      getVictimsAtCell: (x, y) =>
        playerBodies(runtime).filter((body) => body.position.x === x && body.position.y === y),
      createPlayerStatusEffectForActor(actor) {
        const ports = itemDomainsFor(runtime, actor)?.weapon.status ?? getLocalStatusEffectPorts(runtime);
        const Status = projectile.createStatusType(actor, ports);
        return (type, color, icon, duration, remaining = null, source = null, strength = 1) =>
          new Status(type, color, icon, duration, remaining, source, actor, strength);
      },
    },
  });
}
