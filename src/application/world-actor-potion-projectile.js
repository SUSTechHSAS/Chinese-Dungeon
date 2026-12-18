import { bindItemContext } from '../features/items/ownership.js';
import { isPlayerContext } from '../features/player/context.js';
import { resolvePotionContext } from './potion-context.js';
import { playerBodies } from './actor-rules.js';
import { assertWorldActorProjectileContext } from './world-actor-projectiles.js';

const payloads = new WeakMap();

/** A potion cloud can affect several players. Each target's status/source uses that player's
 * own domain, while hostile monster damage retains the shooter and the projectile's floor.
 */
export function applyWorldActorProjectilePotion(runtime, projectile, potion, entity, strength, duration) {
  assertWorldActorProjectileContext(runtime, projectile);
  const recipient = isPlayerContext(entity)
    ? entity
    : (playerBodies(runtime).find((body) => body.activePets.includes(entity)) ?? projectile.actor);
  let recipients = payloads.get(potion);
  if (!recipients) payloads.set(potion, (recipients = new WeakMap()));
  let payload = recipients.get(recipient);
  if (!payload) {
    payload = new potion.constructor({});
    payload.自定义数据.set('效果类型', potion.自定义数据.get('效果类型'));
    const base = resolvePotionContext(runtime, payload, recipient);
    const world = Object.create(base.ports.world);
    Object.defineProperties(world, {
      dungeon: { get: () => (projectile.check(), projectile.dungeon) },
      monsterStatuses: { get: () => (projectile.check(), projectile.statuses) },
      monsters: {
        get: () => (projectile.check(), runtime.state.world.所有怪物),
        set: (value) => {
          projectile.check();
          runtime.state.world.所有怪物 = value;
        },
      },
    });
    const Status = projectile.createStatusType(recipient, base.ports.status);
    const ports = {
      ...base.ports,
      world,
      getOwnedStatusType: () => {
        projectile.check();
        return Status;
      },
      effects: {
        ...base.ports.effects,
        getEntityDamage(_actor, target) {
          const method = target.受伤;
          return (amount, source, ...rest) => {
            projectile.check();
            if (target instanceof runtime.types.宠物)
              return Reflect.apply(method, target, [amount, source, ...rest]);
            return projectile.damage(target, amount, source, ...rest);
          };
        },
      },
    };
    bindItemContext(payload, recipient, { potion: ports });
    recipients.set(recipient, payload);
  }
  const target = entity === recipient ? recipient.position : entity;
  const apply = payload.对实体生效;
  projectile.check();
  return Reflect.apply(apply, payload, [target, strength, duration, recipient]);
}
