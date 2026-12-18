import { assertPetItemOwner as assertItemOwner } from './execution-check.js';
import { callPetEffect, callPetEntity, constructPetStatus } from './calls.js';

function rotateFireFrame(pet, skill, length, angle, hit, scope) {
  const {
    actor,
    ports: { world, data, effects },
  } = scope;
  assertItemOwner(actor, pet);
  const cells = new Set();
  for (let j = 1; j <= length; j++) {
    const x = Math.round(pet.x + Math.cos(angle) * j);
    const y = Math.round(pet.y + Math.sin(angle) * j);
    if (x < 0 || x >= world.size || y < 0 || y >= world.size) break;
    cells.add(`${x},${y}`);
  }
  const positions = Array.from(cells).map((key) => {
    const [x, y] = key.split(',').map(Number);
    return { x, y };
  });
  callPetEffect(actor, pet, effects.getCellEffect(actor), [positions, 'FFA500', 5]);
  positions.forEach((position) => {
    const cell = world.dungeon[position.y]?.[position.x];
    const monster = cell?.关联怪物;
    if (monster && !hit.has(monster)) {
      const Status = scope.getStatusType ? scope.getStatusType() : effects.getStatusType(actor);
      constructPetStatus(actor, pet, Status, [
        '火焰',
        data.effectColors[data.effectNames.火焰],
        '火',
        3 + skill.等级,
        null,
        null,
        monster,
        3,
      ]);
      hit.add(monster);
    }
  });
  assertItemOwner(actor, pet);
}

/** Capture one scope and hit set, but preserve live pet coordinates and skill duration each frame. */
export function rotateFireStaff(pet, _targets, scope) {
  const {
    actor,
    ports: { effects },
  } = scope;
  assertItemOwner(actor, pet);
  const skill = pet.自定义数据.get('技能')[0];
  const target = callPetEntity(actor, pet, pet, effects.getFindEnemy(actor, pet), []);
  if (!target) return;
  const path = callPetEffect(actor, pet, effects.getStraightPath(actor), [pet.x, pet.y, target.x, target.y]);
  if (!path || path.length < 2) return;
  const length = 3 + skill.等级;
  const frames = 8,
    delay = 50,
    rotation = 360,
    hit = new Set();
  const vectorX = path[1].x - pet.x,
    vectorY = path[1].y - pet.y;
  const initialAngle = Math.atan2(vectorY, vectorX);
  for (let i = 0; i < frames; i++) {
    callPetEffect(actor, pet, effects.getSchedule(actor), [
      () => {
        // A pet recalled (or killed) mid-spin has no position; v1535 kept spinning around (0, 0),
        // flashing and igniting the map's top-left corner (bugfix audit fire-staff-recalled).
        if (pet.x == null || pet.y == null) return;
        const angle = initialAngle + (i / (frames - 1)) * ((rotation * Math.PI) / 180);
        rotateFireFrame(pet, skill, length, angle, hit, scope);
      },
      i * delay,
    ]);
  }
}

function displaceMonster(pet, monster, x, y, scope) {
  const {
    actor,
    ports: { world, data, effects },
  } = scope;
  const oldX = monster.x,
    oldY = monster.y;
  callPetEntity(actor, pet, monster, effects.getRestoreBackground(actor, monster), []);
  monster.x = x;
  monster.y = y;
  callPetEntity(actor, pet, monster, effects.getSavePosition(actor, monster), [x, y]);
  world.dungeon[y][x].类型 = data.cellTypes.怪物;
  world.dungeon[y][x].关联怪物 = monster;
  callPetEntity(actor, pet, monster, effects.getTerrainEffect(actor, monster), []);
  const animations = world.animations,
    setAnimation = animations.set;
  Reflect.apply(setAnimation, animations, [
    monster,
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
  assertItemOwner(actor, monster);
  assertItemOwner(actor, pet);
}

/** Monster shockwave ties prefer Y, unlike the pet's own damage knockback. */
function shockMonster(pet, monster, skill, scope) {
  const {
    actor,
    ports: { data, effects },
  } = scope;
  assertItemOwner(actor, pet);
  if (
    monster.状态 !== data.monsterStates.活跃 ||
    !callPetEffect(actor, pet, effects.getLineOfSight(actor), [pet.x, pet.y, monster.x, monster.y, 15])
  )
    return;
  assertItemOwner(actor, monster);
  const dx = monster.x - pet.x,
    dy = monster.y - pet.y;
  let directionX = 0,
    directionY = 0;
  if (Math.abs(dx) > Math.abs(dy)) directionX = Math.sign(dx);
  else directionY = Math.sign(dy);
  if (directionX === 0 && directionY === 0) {
    const direction = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ][Math.floor(callPetEffect(actor, pet, effects.getRandom(actor)) * 4)];
    directionX = direction[0];
    directionY = direction[1];
  }
  const { x, y } = callPetEntity(actor, pet, monster, effects.getKnockback(actor, monster), [
    monster.x,
    monster.y,
    directionX,
    directionY,
    1 + skill.等级,
  ]);
  if (x !== monster.x || y !== monster.y) displaceMonster(pet, monster, x, y, scope);
}

export function flameShockwave(pet, _source, scope) {
  const {
    actor,
    ports: { world, effects },
  } = scope;
  assertItemOwner(actor, pet);
  const skill = pet.自定义数据.get('技能')[1];
  if (callPetEffect(actor, pet, effects.getRandom(actor)) > 0.3 + skill.等级 * 0.1) return;
  callPetEffect(actor, pet, effects.getLog(actor), [`${pet.名称} 发动了烈焰震击！`, '成功']);
  callPetEffect(actor, pet, effects.getCellEffect(actor), [[{ x: pet.x, y: pet.y }], 'FF4500', 0]);
  world.monsters.forEach((monster) => shockMonster(pet, monster, skill, scope));
}
