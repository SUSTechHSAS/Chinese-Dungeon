import { getItemOwner } from '../items/ownership.js';
import { createMovementAnimation, sampleMovementAnimation } from '../rendering/movement-animation.js';

function movementLimit(pet, types) {
  const Foot = types.飞毛腿饰品;
  const equipment = pet.自定义数据 instanceof Map ? pet.自定义数据.get('装备') : null;
  const feet =
    typeof Foot === 'function'
      ? Object.values(equipment ?? {}).filter((item) => item instanceof Foot).length
      : 0;
  // Allow bunched published steps without replaying pet navigation or equipment effects.
  return Math.max(6, Math.min(512, 1 + feet));
}

function readPets(actor, world, types) {
  const records = [],
    byId = new Map();
  const Pet = types.宠物;
  if (typeof Pet !== 'function') return { records, byId };
  for (const pet of actor.activePets) {
    if (!(pet instanceof Pet)) continue;
    const owner = getItemOwner(pet);
    if (owner && owner !== actor) continue;
    const uid = typeof pet.唯一标识 === 'symbol' ? String(pet.唯一标识) : null;
    const id = uid !== null && uid.length <= 256 ? uid : null;
    const health = pet.自定义数据 instanceof Map ? pet.自定义数据.get('当前生命值') : null;
    const record = {
      pet,
      id,
      type: Object.getPrototypeOf(pet),
      x: pet.x,
      y: pet.y,
      floor: pet.层数,
      usable:
        id !== null &&
        pet.是否已放置 === true &&
        pet.层数 === world.当前层数 &&
        Number.isFinite(health) &&
        health > 0 &&
        Number.isSafeInteger(pet.x) &&
        Number.isSafeInteger(pet.y) &&
        pet.x >= 0 &&
        pet.y >= 0 &&
        pet.x < world.地牢大小 &&
        pet.y < world.地牢大小 &&
        Boolean(world.地牢?.[pet.y]?.[pet.x]),
      limit: movementLimit(pet, types),
    };
    records.push(record);
    // Validated private graphs are unique; never pair an ambiguous retained legacy entry.
    if (id !== null) byId.set(id, byId.has(id) ? null : record);
  }
  return { records, byId };
}

/** Read only this client's existing private UID graph; no new identity or executable pet state. */
export function captureSelfPetMotion(actor, world, types) {
  const result = readPets(actor, world, types);
  for (const record of result.records) record.animation = world.怪物动画状态?.get(record.pet);
  return { ...result, floor: world.当前层数, size: world.地牢大小 };
}

/** Called only after the application has admitted the same actor/floor/epoch/type lifetime. */
export function presentSelfPetMotion(actor, world, types, before, now, duration) {
  if (!before) return;
  const next = readPets(actor, world, types),
    animations = world.怪物动画状态;
  const sameFloor = before.floor === world.当前层数 && before.size === world.地牢大小;
  for (const current of next.records) {
    const old = before.byId.get(current.id);
    if (
      !sameFloor ||
      !old?.usable ||
      !current.usable ||
      next.byId.get(current.id) !== current ||
      old.type !== current.type ||
      old.floor !== current.floor
    ) {
      animations.delete(current.pet);
      continue;
    }
    const distance = Math.max(Math.abs(current.x - old.x), Math.abs(current.y - old.y));
    if (distance > Math.max(old.limit, current.limit)) {
      animations.delete(current.pet);
      continue;
    }
    if (distance > 0) {
      animations.set(
        current.pet,
        createMovementAnimation(old, current, now, { previous: old.animation, duration }),
      );
      continue;
    }
    const animation = old.animation;
    const sample =
      animation?.目标逻辑X === old.x && animation?.目标逻辑Y === old.y
        ? sampleMovementAnimation(animation, now, duration)
        : null;
    if (!sample) {
      animations.delete(current.pet);
      continue;
    }
    // A private-graph rebuild changes the native object, not the trajectory's remaining clock.
    animations.set(current.pet, {
      ...animation,
      正在动画: !sample.complete,
      视觉X: sample.x,
      视觉Y: sample.y,
    });
  }
}
