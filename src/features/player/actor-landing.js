import { applyLandingEnvironment } from './actor-landing-environment.js';

function interactWithNearbyNpc(actor, { world, types, effects }) {
  if (effects.isDialogueOpen(actor)) return;
  for (const [dx, dy] of [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
  ]) {
    const x = actor.position.x + dx;
    const y = actor.position.y + dy;
    const cell = world.dungeon[y]?.[x];
    if (cell?.关联物品 instanceof types.npc && cell.关联物品.自定义数据.get('强制对话')) {
      const npc = cell.关联物品;
      Reflect.apply(effects.getNpcInteraction(actor, npc), npc, []);
      break;
    }
  }
}

function leaveChallenge(actor, oldRoomId, x, y, { world, effects }) {
  if (oldRoomId === -1) return;
  const room = world.rooms.find((candidate) => candidate.id == oldRoomId);
  if (
    room &&
    room.类型 === '挑战房间' &&
    room.挑战状态 &&
    room.挑战状态.进行中 &&
    world.roomMap[y][x] !== oldRoomId
  ) {
    effects.getFailChallenge(actor).call(void 0, room);
  }
}

function revealHiddenItem(actor, cell, { types, effects }) {
  if (cell.关联物品 instanceof types.sign && cell.关联物品.自定义数据.get('隐藏')) {
    const sign = cell.关联物品;
    sign.自定义数据.set('隐藏', false);
    Reflect.apply(effects.getShowSign(actor, sign), sign, []);
  }
  if (cell.关联物品?.自定义数据?.get('隐藏')) {
    const item = cell.关联物品;
    Reflect.apply(effects.getUseItem(actor, item), item, []);
    cell.关联物品.自定义数据.set('隐藏', false);
    effects.getNotify(actor).call(void 0, `你踩到了一个隐藏的 ${cell.关联物品.名称}！`, '警告');
  }
}

function leaveTutorial(actor, { world, effects }) {
  world.isTutorial = false;
  world.monsters.forEach((monster) => {
    Reflect.apply(effects.getMonsterHealthBar(actor, monster), monster, [true]);
    if (world.dungeon[monster.y] && world.dungeon[monster.y][monster.x]) {
      world.dungeon[monster.y][monster.x].关联怪物 = null;
    }
  });
  world.monsters = [];
  effects.hideTutorialSkip(actor);
  effects.getResetPlayer(actor).call(void 0);
  effects.getSwitchFloor(actor).call(void 0, 0);
}

function collectOrUseLandingItem(actor, cell, ports) {
  const { world, data, types, effects } = ports;
  if (cell.关联物品 && cell.类型 === data.cellTypes.物品 && !cell.关联物品.是否被丢弃) {
    if (effects.getCollectItem(actor).call(void 0, cell.关联物品)) {
      cell.类型 = null;
      cell.关联物品 = null;
    }
  } else if ([data.cellTypes.楼梯下楼, data.cellTypes.楼梯上楼].includes(cell.类型)) {
    if (world.isTutorial && cell.类型 === data.cellTypes.楼梯下楼) {
      leaveTutorial(actor, ports);
      return true;
    } else if (effects.getUseItem(actor, cell.关联物品)) {
      const item = cell.关联物品;
      Reflect.apply(effects.getUseItem(actor, item), item, []);
      return true;
    } else {
      const floor = cell.类型 === data.cellTypes.楼梯下楼 ? world.floor + 1 : world.floor - 1;
      effects.getSwitchFloor(actor).call(void 0, floor, false, null, true);
    }
  } else if (cell.关联物品 instanceof types.portal) {
    const item = cell.关联物品;
    const getUsePortal = effects.getUsePortal;
    const usePortal = getUsePortal ? getUsePortal(actor, item) : effects.getUseItem(actor, item);
    if (Reflect.apply(usePortal, item, [])) return true;
  }
  return false;
}

function visitLandingRoom(actor, oldX, oldY, x, y, { world, data, effects }) {
  const roomId = world.roomMap[y][x];
  effects.getOneWayRoom(actor).call(void 0, oldX, oldY, x, y);
  if (roomId !== -1 && !actor.visitedRooms.has(roomId)) {
    effects.stopAutoMove(actor);
    actor.visitedRooms.add(roomId);
    actor.attributes.当前能量值 = Math.min(
      100,
      actor.attributes.当前能量值 + (1.5 / data.initialEnergy) * 100,
    );
    const room = world.rooms.find((candidate) => candidate.id == roomId);
    if (room && room.类型 === '挑战房间' && room.挑战状态 && !room.挑战状态.进行中 && !room.挑战状态.已完成) {
      effects.getStartChallenge(actor).call(void 0, room);
    }
    if (world.isTutorial) effects.enterTutorialRoom(actor, roomId);
  }
  effects.getUpdateVision(actor).call(void 0);
  if (world.generator === 'default') effects.getEnterSpecialRoom(actor).call(void 0, x, y);
}

/**
 * Ordered actor landing phases. Effects select actor-specific callbacks; legacy
 * item methods are not assumed safe for a different actor or multiplayer room.
 */
export function landPlayer(actor, oldX, oldY, x, y, ports) {
  const cell = ports.world.dungeon[y]?.[x];
  if (!cell) return false;
  const oldRoomId = ports.world.roomMap[oldY][oldX];
  applyLandingEnvironment(actor, cell, ports);
  interactWithNearbyNpc(actor, ports);
  leaveChallenge(actor, oldRoomId, x, y, ports);
  revealHiddenItem(actor, cell, ports);
  if (collectOrUseLandingItem(actor, cell, ports)) return true;
  visitLandingRoom(actor, oldX, oldY, x, y, ports);
  return false;
}
