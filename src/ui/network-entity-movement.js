import { createMovementAnimation } from '../features/rendering/movement-animation.js';

const point = (value) => Number.isFinite(value?.x) && Number.isFinite(value?.y);

function setMovementAnimation(world, entity, event, now, duration, previous) {
  if (!point(event?.起点) || !point(event?.终点)) return;
  const distance = Math.max(Math.abs(event.起点.x - event.终点.x), Math.abs(event.起点.y - event.终点.y));
  const ordinary = Number.isFinite(entity.基础移动距离) ? entity.基础移动距离 : 1;
  if (distance > Math.max(6, Math.min(512, ordinary))) {
    world.怪物动画状态.set(entity, { 正在动画: false });
    return;
  }
  world.怪物动画状态.set(
    entity,
    createMovementAnimation(event.起点, event.终点, now, { duration, previous }),
  );
}

export function applyMonsterMovementEvents(ports, events, previous = {}) {
  const now = ports.now();
  const duration = ports.getMovementDuration?.() ?? 100;
  events.forEach((event) => {
    if (!point(event?.终点)) return;
    const monster = ports.world.所有怪物.find(
      (entry) => entry.x === event.终点.x && entry.y === event.终点.y,
    );
    if (!monster) return;
    // The origin comes from a published movement event, never a guessed network identity.
    const old = previous.monsters?.find((entry) => entry.x === event.起点?.x && entry.y === event.起点?.y);
    const animation = (previous.animations ?? ports.world.怪物动画状态).get(old ?? monster);
    setMovementAnimation(ports.world, monster, event, now, duration, animation);
  });
}

export function applyPetMovementEvents(actor, ports, events, previous = {}) {
  const now = ports.now();
  const duration = ports.getMovementDuration?.() ?? 100;
  events.forEach((event) => {
    const pet = actor.activePets[event.索引];
    if (!pet) return;
    const old =
      previous.pets?.find(
        (entry) =>
          entry === pet ||
          (entry?.唯一标识 != null &&
            pet.唯一标识 != null &&
            String(entry.唯一标识) === String(pet.唯一标识)),
      ) ?? pet;
    const animation = (previous.animations ?? ports.world.怪物动画状态).get(old);
    setMovementAnimation(ports.world, pet, event, now, duration, animation);
  });
}
