import { getLocalActor } from './actor-directory.js';
import { getWorldFloorEpoch } from './world-floor-lifetime.js';
import { runtimeDateNow } from './runtime-clock.js';
import { getActiveEquipment } from '../features/player/equipment-query.js';
import {
  PLAYER_MOVEMENT_MS,
  createMovementAnimation,
  sampleMovementAnimation,
} from '../features/rendering/movement-animation.js';
import { applyLocalMonsterMovementEvents, applyLocalPetMovementEvents } from './world-update-entities.js';
import { carryMonsterHitAnimation } from '../ui/monster-hit-animation.js';
import { captureSelfPetMotion, presentSelfPetMotion } from '../features/network/self-pet-motion.js';
import { installNetworkMovementFeedback } from './network-movement-feedback.js';
import { reconcileNativeMoveView } from './network-local-movement.js';

function normalMovementLimit(runtime, actor) {
  const statuses = actor.statuses ?? [];
  const slow = statuses.some((status) => status.类型 === '缓慢');
  let steps = slow ? 1 : actor.attributes.移动步数;
  if (!Number.isFinite(steps) || steps <= 0) steps = 1;
  const environments = runtime.data.环境类型;
  const environment = runtime.state.world.地牢?.[actor.position.y]?.[actor.position.x]?.环境;
  if (!slow) {
    const equipment = getActiveEquipment(actor);
    const Shoes = runtime.types.水鞋;
    if (environments?.水 !== undefined && environment === environments.水 && typeof Shoes === 'function') {
      const shoes = equipment.find((item) => item instanceof Shoes);
      if (shoes) steps += shoes.强化 ? 2 : 1;
    }
    const Horse = runtime.types.马;
    if (typeof Horse === 'function')
      for (const item of equipment) if (item instanceof Horse && !item.自定义数据.get('休眠中')) steps++;
  }
  if (!statuses.some((status) => status.类型 === '冻结' || status.类型 === '牵制')) {
    if (environments?.冰 !== undefined && environment === environments.冰) steps++;
    else if (environments?.血冰 !== undefined && environment === environments.血冰) steps += 2;
  }
  // This is a bounded display allowance, not movement feasibility or an optimistic rules replay.
  return Math.max(6, Math.min(512, Math.ceil(steps)));
}

/** Read old display state only after decoding/validation; registration waits until commit succeeds. */
export function captureNetworkMovementPresentation(
  runtime,
  actor,
  { nextWorld, previousMonsterKeys, nextMonsterKeys } = {},
) {
  installNetworkMovementFeedback(runtime);
  const state = runtime.state;
  const world = state.world;
  const animations = world.怪物动画状态 ?? new WeakMap();
  const monsters = world.所有怪物 ?? [];
  const carry = [];
  const hitCarry = [];
  if (previousMonsterKeys && nextMonsterKeys && nextWorld) {
    for (let index = 0; index < monsters.length; index++) {
      const old = monsters[index];
      const entity = nextWorld.所有怪物?.[index];
      const animation = animations.get(old);
      if (
        !entity ||
        entity === old ||
        typeof previousMonsterKeys[index] !== 'string' ||
        typeof nextMonsterKeys[index] !== 'string' ||
        previousMonsterKeys[index] !== nextMonsterKeys[index] ||
        entity.x !== old.x ||
        entity.y !== old.y
      )
        continue;
      if (old.受击动画 === true) hitCarry.push({ previous: old, entity });
      if (!animation?.正在动画 || animation.目标逻辑X !== old.x || animation.目标逻辑Y !== old.y) continue;
      // An unchanged render record may keep its already-proven visual trajectory.
      // This never pairs identities, creates a move event or participates in combat feedback.
      carry.push({ entity, animation, x: entity.x, y: entity.y });
    }
  }
  return {
    state,
    world,
    actor,
    directory: runtime.players,
    types: runtime.types,
    data: runtime.data,
    floor: world.当前层数,
    mode: world.地牢生成方式,
    epoch: getWorldFloorEpoch(runtime),
    position: { x: actor.position.x, y: actor.position.y },
    damageTaken: actor.totalDamageTaken,
    playerAnimation: actor.playerAnimation,
    movementLimit: normalMovementLimit(runtime, actor),
    animations,
    monsters,
    pets: actor.activePets,
    petMotion: captureSelfPetMotion(actor, world, runtime.types),
    carry,
    hitCarry,
  };
}

/** Visual-only post-commit integration; no position, collision, inventory or turn is replayed. */
export function presentNetworkMovement(runtime, prepared, message) {
  const before = prepared.movementView;
  if (
    !before ||
    runtime.disposed ||
    runtime.state !== before.state ||
    runtime.state.world !== before.world ||
    runtime.players !== before.directory ||
    getLocalActor(runtime) !== before.actor
  )
    return;
  const actor = before.actor;
  const world = runtime.state.world;
  if (
    !prepared.full &&
    runtime.state.game?.isAutoMoving &&
    runtime.state.game.游戏设置?.自动移动可打断 &&
    Number.isFinite(before.damageTaken) &&
    actor.totalDamageTaken > before.damageTaken
  )
    runtime.rules.automove.停止自动移动.call(void 0);
  const sameFloor =
    world.当前层数 === before.floor &&
    world.地牢生成方式 === before.mode &&
    getWorldFloorEpoch(runtime) === before.epoch &&
    runtime.types === before.types &&
    runtime.data === before.data;
  if ((prepared.full && !prepared.continuous) || !sameFloor) {
    reconcileNativeMoveView(runtime, prepared, before, message.ackSeq, true);
    actor.playerAnimation = { 正在动画: false };
    if (!prepared.full) world.怪物动画状态 = new WeakMap();
    return;
  }
  const now = runtimeDateNow(runtime);
  // Native input bypasses the local movement lifecycle that normally releases a skill's camera lock.
  if (
    prepared.positionChanged &&
    !prepared.self.downed &&
    !prepared.self.ending?.active &&
    runtime.state.render
  )
    runtime.state.render.相机锁定 = false;
  if (
    prepared.self.downed ||
    prepared.downedChanged ||
    prepared.endingChanged ||
    prepared.self.ending?.active ||
    prepared.warpCompleted
  ) {
    reconcileNativeMoveView(runtime, prepared, before, message.ackSeq, true);
    actor.playerAnimation = { 正在动画: false };
  } else if (!reconcileNativeMoveView(runtime, prepared, before, message.ackSeq, false) && prepared.positionChanged) {
    const target = actor.position;
    const dx = target.x - before.position.x;
    const dy = target.y - before.position.y;
    const distance = Math.max(Math.abs(dx), Math.abs(dy));
    const straight = dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy);
    actor.playerAnimation =
      straight && distance > 0 && distance <= before.movementLimit
        ? createMovementAnimation(before.position, target, now, {
            previous: before.playerAnimation,
            duration: PLAYER_MOVEMENT_MS,
          })
        : { 正在动画: false };
  }
  const duration = runtime.data.怪物移动动画时长 ?? 100;
  for (const { previous, entity } of before.hitCarry ?? [])
    if (world.所有怪物.includes(entity)) carryMonsterHitAnimation(previous, entity);
  if (before.carry.length) {
    const current = new Set(world.所有怪物);
    for (const { entity, animation, x, y } of before.carry) {
      if (!current.has(entity) || entity.x !== x || entity.y !== y) continue;
      const sample = sampleMovementAnimation(animation, now, duration);
      if (!sample) continue;
      world.怪物动画状态.set(entity, {
        ...animation,
        正在动画: !sample.complete,
        视觉X: sample.x,
        视觉Y: sample.y,
      });
    }
  }
  presentSelfPetMotion(actor, world, runtime.types, before.petMotion, now, duration);
  const previous = { monsters: before.monsters, pets: before.pets, animations: before.animations };
  if (message.world?.怪物移动事件)
    applyLocalMonsterMovementEvents(runtime, message.world.怪物移动事件, previous);
  if (message.world?.宠物移动事件) applyLocalPetMovementEvents(runtime, message.world.宠物移动事件, previous);
}
