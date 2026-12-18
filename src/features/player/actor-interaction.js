import { interactWithTerrain } from './actor-interaction-environment.js';
import { strikeInteractionAltar, attackInteractionTargets } from './actor-interaction-combat.js';

/** Reveal traps without consuming the rest of the interaction or marking it successful. */
export function revealInteractionTraps(actor, world, effects) {
  const traps = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const x = actor.position.x + dx;
      const y = actor.position.y + dy;
      if (x < 0 || x >= world.getSize() || y < 0 || y >= world.getSize()) continue;
      const cell = world.getGrid()[y][x];
      if (
        cell &&
        cell.关联物品 &&
        (cell.关联物品 instanceof effects.getTrapType() ||
          cell.关联物品 instanceof effects.getInvisibleTrapType()) &&
        cell.关联物品.是否为隐藏物品
      )
        traps.push(cell.关联物品);
    }
  }
  if (!traps.length) return;
  if (effects.getSpendEnergy(actor).call(void 0, 5)) {
    traps.forEach((trap) => {
      trap.是否为隐藏物品 = false;
      trap.自定义数据.set('已触发', true);
      trap.自定义数据.set('已发现', true);
      trap.图标 = trap.自定义数据.get('激活后图标');
    });
    effects.getNotify().call(void 0, `你仔细探查后，发现了 ${traps.length} 个陷阱！`, '成功');
  } else {
    effects.getNotify().call(void 0, '能量不足，无法侦测陷阱！(需要 5 能量)', '错误');
  }
}

function clearCollectedCell(cell, effects, illuminate) {
  cell.类型 = null;
  cell.关联物品 = null;
  if (illuminate) effects.getLighting().call(void 0);
  effects.getRender().call(void 0);
}

function tryItemInteraction(actor, item, effects, actorTarget = false) {
  if (item == null) return;
  const interact = effects.getTryInteract(actor, item);
  if (interact == null) return undefined;
  const passPlantActor = !actorTarget && effects.isActorPlantInteractionTarget?.(actor, item) === true;
  const args = actorTarget || passPlantActor ? [actor] : [];
  return Reflect.apply(interact, item, args);
}

function useInteractionItem(actor, item, effects, actorTarget = false) {
  const use = effects.getUseItem ? effects.getUseItem(actor, item) : item?.使用;
  if (use == null) return undefined;
  const args = actorTarget ? [actor] : [];
  return Reflect.apply(use, item, args);
}

/** Current-cell item interaction is independent of collection/NPC success. */
function interactCurrentItem(actor, cell, effects) {
  let interacted = false;
  let actorTarget = false;
  if (cell.关联物品?.类型 === '棋子') {
    cell.关联物品.能否拾起 = true;
    if (effects.getCollect(actor).call(void 0, cell.关联物品)) {
      clearCollectedCell(cell, effects, false);
      interacted = true;
    }
  } else if (effects.getCollect(actor).call(void 0, cell.关联物品)) {
    clearCollectedCell(cell, effects, true);
    interacted = true;
  } else if (
    cell.关联物品?.类型 === 'NPC' &&
    !effects.isConversationOpen(actor) &&
    (!effects.isNpcInteractionAllowed || effects.isNpcInteractionAllowed(actor, cell.关联物品))
  ) {
    const item = cell.关联物品;
    actorTarget = effects.isActorInteractionTarget?.(actor, item) === true;
    if (useInteractionItem(actor, item, effects, actorTarget) !== false) {
      effects.setConversationOpen(actor, true);
      interacted = true;
    }
  }
  if (tryItemInteraction(actor, cell.关联物品, effects, actorTarget)) interacted = true;
  return interacted;
}

/** Terrain can move the actor; the captured cell stays old, but pets read the live position. */
export function interactCurrentCell(actor, cell, world, effects, interacted = false) {
  if (cell.关联物品 && interactCurrentItem(actor, cell, effects)) interacted = true;
  actor.activePets.forEach((pet) => {
    if (!pet || !pet.是否已放置) return;
    if (pet?.x === actor.position.x && pet?.y === actor.position.y && pet.层数 == world.getFloor()) {
      Reflect.apply(effects.getTryInteract(actor, pet), pet, []);
      interacted = true;
    }
  });
  return interacted;
}

/** Adjacent pickups continue scanning; NPC/explicit interaction stops, including after earlier pickups. */
function interactAdjacentItem(actor, cell, effects) {
  if (cell.关联物品?.类型 === '棋子') {
    cell.关联物品.能否拾起 = true;
    cell.关联物品.isActive = false;
    if (effects.getCollect(actor).call(void 0, cell.关联物品)) {
      clearCollectedCell(cell, effects, false);
      return { interacted: true, stop: false };
    }
  } else if (effects.getCollect(actor).call(void 0, cell.关联物品)) {
    clearCollectedCell(cell, effects, true);
    return { interacted: true, stop: false };
  } else if (
    cell.关联物品?.类型 === 'NPC' &&
    !effects.isConversationOpen(actor) &&
    (!effects.isNpcInteractionAllowed || effects.isNpcInteractionAllowed(actor, cell.关联物品))
  ) {
    const item = cell.关联物品;
    const actorTarget = effects.isActorInteractionTarget?.(actor, item) === true;
    if (useInteractionItem(actor, item, effects, actorTarget) !== false) {
      effects.setConversationOpen(actor, true);
      return { interacted: true, stop: true };
    }
  } else if (tryItemInteraction(actor, cell.关联物品, effects)) {
    return { interacted: true, stop: true };
  }
  return { interacted: false, stop: false };
}

function unlockInteractionRoom(actor, cell, world, effects, interacted) {
  const door = world.getDoors().get(cell.标识);
  const key = [...actor.inventory.values()].find((item) =>
    Reflect.apply(effects.getCanInteract(actor, item), item, [door]),
  );
  if (key) {
    world
      .getRooms()
      .find((room) => room.id === door.房间ID)
      ?.门?.forEach((item) => {
        const roomDoor = world.getDoors().get(world.getGrid()[item.y][item.x].标识);
        // Last door's result wins, even if an earlier pickup/unlock succeeded.
        interacted = Reflect.apply(effects.getUnlockDoor(actor, roomDoor), roomDoor, [actor.inventory]);
        if (interacted) {
          world.getGrid()[item.y][item.x].背景类型 = effects.getDoorType();
          if (world.getGrid()[item.y][item.x].配对单元格位置) {
            const pair = world.getGrid()[item.y][item.x].配对单元格位置;
            world.getGrid()[pair.y][pair.x].背景类型 = effects.getDoorType();
          }
        }
      });
    effects.getRender().call(void 0);
  }
  if (interacted) {
    effects.getEmit(actor).call(void 0, '玩家解锁门', { x: door.所在位置.x, y: door.所在位置.y });
    effects.getDestroy(actor).call(void 0, key.唯一标识, true);
    effects.getNotify().call(void 0, '解锁成功！', '成功');
  }
  return interacted;
}

export function interactAdjacentCells(actor, world, effects) {
  let interacted = false;
  const directions = [
    { dx: 0, dy: -1 },
    { dx: 1, dy: 0 },
    { dx: 0, dy: 1 },
    { dx: -1, dy: 0 },
  ];
  for (const { dx, dy } of directions) {
    const x = actor.position.x + dx;
    const y = actor.position.y + dy;
    if (x < 0 || x >= world.getSize() || y < 0 || y >= world.getSize()) continue;
    const cell = world.getGrid()[y][x];
    if (strikeInteractionAltar(actor, cell, effects)) {
      interacted = true;
      break;
    }
    if (cell.背景类型 === effects.getLockedDoorType()) {
      interacted = effects.unlockRoom
        ? effects.unlockRoom(actor, cell) === true || interacted
        : unlockInteractionRoom(actor, cell, world, effects, interacted);
      if (interacted) break;
    } else if (effects.getLineCheck(actor).call(void 0, actor.position.x, actor.position.y, x, y, 1)) {
      if (cell.关联物品) {
        const result = interactAdjacentItem(actor, cell, effects);
        if (result.interacted) interacted = true;
        if (result.stop) break;
      }
    }
  }
  return interacted;
}

function emitInteraction(actor, effects, name) {
  effects.getEmit(actor).call(void 0, name, { x: actor.position.x, y: actor.position.y });
}

/** Domain orchestration only: transport, editor controls and local UI guards belong to the adapter. */
export function interactActor(actor, world, effects) {
  revealInteractionTraps(actor, world, effects.search);
  const cell = world.getGrid()[actor.position.y][actor.position.x];
  let interacted = interactWithTerrain(actor, cell, world, effects.terrain);
  interacted = interactCurrentCell(actor, cell, world, effects.current, interacted);
  if (interacted) {
    emitInteraction(actor, effects.completion, '玩家互动成功');
    return;
  }
  interacted = interactAdjacentCells(actor, world, effects.adjacent);
  if (interacted) {
    effects.completion.getRefreshEquipment().call(void 0);
    emitInteraction(actor, effects.completion, '玩家互动成功');
    return;
  }
  interacted = effects.combat.attack
    ? effects.combat.attack(actor) === true
    : attackInteractionTargets(actor, effects.combat);
  if (interacted) emitInteraction(actor, effects.completion, '玩家互动成功');
  emitInteraction(actor, effects.completion, '玩家互动');
  if (!interacted) effects.completion.getNotify().call(void 0, '周围没有可互动物体了...', '信息');
  effects.completion.getRefreshEquipment().call(void 0);
  effects.completion.getRender().call(void 0);
}
