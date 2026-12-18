import {
  createActorStatusType,
  restoreCheckpointStatusEffect,
  restoreLiveActorStatusEffect,
  ActorStatusEffect,
  isActorStatusActive,
  shouldTickActorStatusEffect,
  retireActorStatusEffect,
  detachRetiredActorBodyStatus,
  captureStatusContainer,
  isCurrentStatusContainer,
} from '../features/player/actor-status-effect.js';
import { assertItemOwner } from '../features/items/ownership.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor, itemDomainsFor } from './actor-rules.js';
import { invokeWorldActorMonsterDamage, invokeGuardedMonsterDamage } from './monster-damage-credit.js';
import { ActorDirectory } from '../core/player-directory.js';
import { getWorldFloorEpoch } from './world-floor-lifetime.js';
import { getNativeSeedPlantProjectileLease } from './world-actor-seed-plants.js';

// A launched world effect is not an inventory item. Its credit/lifetime cannot be copied from
// save fields, transferred with a weapon, or revived by restoring the same actor ID.
const sources = new WeakMap();
const runtimes = new WeakMap();
const executionSources = new WeakMap();
const seedStatusBirth = Symbol('native-seed-status-birth');
const nativeStatusPorts = new WeakMap();

export function assertWorldActorProjectileContext(runtime, context) {
  if (runtimes.get(context) !== runtime) throw new TypeError('Projectile context belongs to another runtime');
  context.check();
}

export function getWorldActorProjectileContext(runtime, source) {
  // A launched source always keeps its own shooter, including retired sources.
  const bound = sources.get(runtime)?.get(source);
  if (bound) return bound;
  const execution = executionSources.get(runtime)?.get(source);
  if (!execution) return null;
  execution.check(); // Stale temporary sources must not fall back to the local adapter.
  return execution.context;
}

/** Trusted synchronous origin only; this does not bind a source or restore a saved lifetime. */
export function withWorldActorProjectileSource(runtime, source, context, check, operation) {
  assertWorldActorProjectileContext(runtime, context);
  check();
  if (sources.get(runtime)?.has(source)) return operation();
  let entries = executionSources.get(runtime);
  if (!entries) executionSources.set(runtime, (entries = new WeakMap()));
  if (entries.has(source)) return;
  const execution = { context, check };
  entries.set(source, execution);
  try {
    check();
    const result = operation();
    check();
    return result;
  } finally {
    if (entries.get(source) === execution) entries.delete(source);
  }
}

export function createWorldActorProjectileContext(runtime, actor, lifecycle = {}) {
  return createProjectileContext(runtime, actor, lifecycle);
}

function createProjectileContext(runtime, actor, lifecycle, captured = null) {
  const directory = runtime.players;
  const local =
    lifecycle.localDomains != null &&
    directory instanceof ActorDirectory &&
    directory.has(actor.id) &&
    directory.local === actor;
  const domains = local ? lifecycle.localDomains : itemDomainsFor(runtime, actor);
  if (!domains?.weapon) throw new TypeError('Projectile requires a registered world actor');
  const weapon = domains.weapon;
  const dungeon = captured ? captured.dungeon : runtime.state.world.地牢;
  const statuses = captured ? captured.statuses : runtime.state.world.怪物状态表;
  const floorEpoch = getWorldFloorEpoch(runtime);
  let records = sources.get(runtime);
  if (!records) sources.set(runtime, (records = new WeakMap()));
  const current = () =>
    (!lifecycle.current || lifecycle.current()) &&
    (local
      ? runtime.players === directory &&
        directory.has(actor.id) &&
        directory.local === actor &&
        lifecycle.localDomains === domains
      : isWorldActor(runtime, actor) && itemDomainsFor(runtime, actor) === domains) &&
    domains.weapon === weapon &&
    runtime.state.world.地牢 === dungeon &&
    getWorldFloorEpoch(runtime) === floorEpoch &&
    runtime.state.world.怪物状态表 === statuses;
  const check = () => {
    if (!current()) throw new TypeError('Projectile actor or world lifetime changed');
  };
  const damage = (target, method, args) =>
    local
      ? invokeGuardedMonsterDamage(runtime, target, method, args, check)
      : invokeWorldActorMonsterDamage(runtime, actor, target, method, args, check);
  const context = {
    actor,
    dungeon,
    statuses,
    domains,
    current,
    check,
    active(source) {
      return current() && (!lifecycle.active || lifecycle.active(context, source));
    },
    bind(source) {
      check();
      if (records.has(source)) return source;
      const execution = executionSources.get(runtime)?.get(source);
      if (execution) {
        execution.check();
        if (execution.context !== context)
          throw new TypeError('Source already has a synchronous projectile origin');
        return source; // A temporary environmental origin must never become a persistent binding.
      }
      assertItemOwner(actor, source);
      // An already-launched bomb retains its own shooter when another explosion reaches it.
      if (!records.has(source)) {
        records.set(source, context);
        lifecycle.bind?.(context, source);
      }
      return source;
    },
    createFire(configuration) {
      check();
      return context.bind(new runtime.types.火焰物品(configuration));
    },
    damage(target, amount, source, ...rest) {
      check();
      const method = target.受伤;
      check();
      return damage(target, method, [amount, source, ...rest]);
    },
    createStatusType(recipient = actor, ports = domains.weapon.status, birth = null) {
      // Only the source-manager-validated inert creator below holds this private key.
      // The resulting type's constructor and normal callbacks still require the live epoch.
      if (birth !== seedStatusBirth) check();
      const playerStatuses = recipient.statuses;
      const statusContainer = captureStatusContainer(playerStatuses);
      const petStatuses = recipient.petStatuses;
      const attributes = recipient.attributes,
        position = recipient.position,
        inventory = recipient.inventory;
      const recipientIdentity = () =>
        (recipient === getLocalActor(runtime) || isWorldActor(runtime, recipient)) &&
        isCurrentStatusContainer(statusContainer, playerStatuses, recipient.statuses) &&
        recipient.petStatuses === petStatuses &&
        recipient.attributes === attributes &&
        recipient.position === position &&
        recipient.inventory === inventory;
      const recipientCurrent = () => current() && recipientIdentity();
      // Native capability getters are deliberately non-enumerable; object spread would drop
      // pet/monster constructors and turn the next status attachment into an instanceof error.
      const types = Object.create(ports.types);
      Object.defineProperty(types, 'fireItem', {
        value: function (configuration) {
          return context.createFire(configuration);
        },
      });
      const statusPorts = {
        ...ports,
        ...(lifecycle.shouldTickStatus
          ? {
              shouldTickEntity: (entity) =>
                lifecycle.shouldTickStatus(context) && ports.shouldTickEntity?.(entity) !== false,
            }
          : {}),
        world: { ...ports.world, dungeon, monsterStatuses: statuses },
        types,
        effects: {
          ...ports.effects,
          getEntityDamage(selected, target) {
            const damage = ports.effects.getEntityDamage(selected, target);
            return (amount, source, ...rest) => {
              if (!recipientCurrent()) return;
              if (target instanceof runtime.types.宠物)
                return Reflect.apply(damage, target, [amount, source, ...rest]);
              if (dungeon[target.y]?.[target.x]?.关联怪物 !== target) return;
              return local
                ? invokeGuardedMonsterDamage(runtime, target, damage, [amount, source, ...rest], check)
                : invokeWorldActorMonsterDamage(
                    runtime,
                    actor,
                    target,
                    damage,
                    [amount, source, ...rest],
                    check,
                  );
            };
          },
        },
      };
      if (ports.monsterMovement)
        statusPorts.monsterMovement = {
          ...ports.monsterMovement,
          effects: {
            ...ports.monsterMovement.effects,
            getDamage(selected, target, status) {
              const damage = ports.monsterMovement.effects.getDamage(selected, target, status);
              return (amount, source, ...rest) => {
                if (!recipientCurrent() || dungeon[target.y]?.[target.x]?.关联怪物 !== target) return;
                return local
                  ? invokeGuardedMonsterDamage(runtime, target, damage, [amount, source, ...rest], check)
                  : invokeWorldActorMonsterDamage(
                      runtime,
                      actor,
                      target,
                      damage,
                      [amount, source, ...rest],
                      check,
                    );
              };
            },
          },
        };
      const Status = createActorStatusType(recipient, statusPorts);
      const Type = class extends Status {
        static restoreLive(target, record) {
          check();
          if (!recipientCurrent()) throw new TypeError('Status recipient lifetime changed');
          return restoreLiveActorStatusEffect(this, recipient, target, record, statusPorts);
        }
        constructor(
          type,
          color,
          icon,
          duration,
          remaining = null,
          source = null,
          target = null,
          strength = 1,
        ) {
          check();
          const Part = runtime.types.巨人部位;
          const receiver =
            typeof Part === 'function' && target instanceof Part && target.主体 ? target.主体 : target;
          const entityStatusMap = receiver ? (receiver instanceof types.pet ? petStatuses : statuses) : null;
          super(type, color, icon, duration, remaining, source, receiver, strength);
          if (!shouldTickActorStatusEffect(this)) return;
          if (!isActorStatusActive(this)) retireActorStatusEffect(this);
          else
            lifecycle.status?.(context, this, () => {
              try {
                if (shouldTickActorStatusEffect(this) && recipientIdentity() && isActorStatusActive(this))
                  Reflect.apply(ActorStatusEffect.prototype.移除状态, this, []);
              } finally {
                try {
                  // Forced teardown also detaches a suspended effect, but never replays
                  // its source. Touch only the exact captured entry or current native body.
                  if (entityStatusMap?.get(receiver) === this) entityStatusMap.delete(receiver);
                  else if (!receiver && recipientIdentity()) detachRetiredActorBodyStatus(recipient, this);
                } finally {
                  retireActorStatusEffect(this);
                }
              }
            });
        }
        更新状态() {
          if (shouldTickActorStatusEffect(this) && recipientCurrent() && isActorStatusActive(this))
            return super.更新状态();
        }
        移除状态() {
          if (shouldTickActorStatusEffect(this) && recipientCurrent() && isActorStatusActive(this)) {
            const result = super.移除状态();
            retireActorStatusEffect(this);
            return result;
          }
        }
      };
      nativeStatusPorts.set(Type, statusPorts);
      return Type;
    },
  };
  runtimes.set(context, runtime);
  return Object.freeze(context);
}

/** A permanent native seed plant alone may replace its old floor-bound launch context.
 * The opaque proof is minted, checked and immediately closed by that plant's own manager;
 * ordinary projectiles cannot choose a dungeon, change epochs or overwrite a binding.
 */
export function renewNativeSeedPlantProjectileContext(runtime, actor, plant, proof) {
  const lease = getNativeSeedPlantProjectileLease(runtime, actor, plant, proof, 'context');
  let entries = sources.get(runtime);
  if (!entries) sources.set(runtime, (entries = new WeakMap()));
  if ((entries.get(plant) ?? null) !== lease.previous)
    throw new TypeError('Seed plant projectile generation changed');
  const context = createProjectileContext(runtime, actor, lease.lifecycle, lease);
  getNativeSeedPlantProjectileLease(runtime, actor, plant, proof, 'context');
  entries.set(plant, context);
  return context;
}

/** Birth/renewal is data hydration, not a new slow effect or an executable status DTO. */
export function restoreNativeSeedPlantProjectileStatus(
  runtime,
  actor,
  plant,
  context,
  proof,
  target,
  record,
  previous = null,
) {
  const lease = getNativeSeedPlantProjectileLease(runtime, actor, plant, proof, 'status', {
    context,
    target,
    record,
    previous,
  });
  if (sources.get(runtime)?.get(plant) !== context)
    throw new TypeError('Seed status requires its source generation');
  const Type = context.createStatusType(
    actor,
    lease.lifecycle.localDomains?.weapon.status ?? context.domains.weapon.status,
    seedStatusBirth,
  );
  getNativeSeedPlantProjectileLease(runtime, actor, plant, proof, 'status', {
    context,
    target,
    record,
    previous,
  });
  return previous
    ? restoreLiveActorStatusEffect(Type, actor, target, previous, nativeStatusPorts.get(Type))
    : restoreCheckpointStatusEffect(Type, actor, target, record, null);
}
