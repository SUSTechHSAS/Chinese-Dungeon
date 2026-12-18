import { assertPetItemOwner as assertItemOwner } from './execution-check.js';
import { callPetEffect } from './calls.js';

/** Pet ties prefer X; coincident positions still query placement and can land at the same cell. */
export function knockBackDamagedPet(pet, source, { actor, ports: { world, effects } }) {
  assertItemOwner(actor, pet);
  const dx = pet.x - source.x,
    dy = pet.y - source.y;
  let directionX = 0,
    directionY = 0;
  if (Math.abs(dx) > Math.abs(dy)) {
    directionX =
      Math.sign(dx) || (dy === 0 ? (callPetEffect(actor, pet, effects.getRandom(actor)) < 0.5 ? 1 : -1) : 0);
  } else if (Math.abs(dy) > Math.abs(dx)) {
    directionY =
      Math.sign(dy) || (dx === 0 ? (callPetEffect(actor, pet, effects.getRandom(actor)) < 0.5 ? 1 : -1) : 0);
  } else if (dx !== 0) directionX = Math.sign(dx);
  else if (dy !== 0) directionY = Math.sign(dy);
  const x = pet.x + directionX,
    y = pet.y + directionY;
  if (
    callPetEffect(actor, pet, effects.getPositionAvailable(actor), [x, y, false, false]) &&
    callPetEffect(actor, pet, effects.getCanMove(actor), [pet.x, pet.y, x, y])
  ) {
    const oldX = pet.x,
      oldY = pet.y;
    pet.x = x;
    pet.y = y;
    callPetEffect(actor, pet, effects.getLanding(actor), [pet, oldX, oldY, pet.x, pet.y]);
    const animations = world.animations;
    const setAnimation = animations.set;
    Reflect.apply(setAnimation, animations, [
      pet,
      {
        旧逻辑X: oldX,
        旧逻辑Y: oldY,
        目标逻辑X: x,
        目标逻辑Y: y,
        视觉X: oldX,
        视觉Y: oldY,
        动画开始时间: callPetEffect(actor, pet, effects.getNow(actor)),
        正在动画: true,
      },
    ]);
    assertItemOwner(actor, pet);
    callPetEffect(actor, pet, effects.getLog(actor), [`${pet.名称} 被击退了！`, '警告']);
  }
}
