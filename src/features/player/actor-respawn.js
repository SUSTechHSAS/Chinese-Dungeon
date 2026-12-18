import { placeRespawningPlayer } from './actor-respawn-position.js';
import { assertItemOwner } from '../items/ownership.js';

function mayRespawn(actor, { world, effects }) {
  if (world.weather.includes('诡魅')) {
    Reflect.apply(effects.getRefreshEerieRoom(actor), void 0, [
      actor.position.x,
      actor.position.y,
      actor.spawnPosition.x,
      actor.spawnPosition.y,
    ]);
  }
  if (world.phase === '地图编辑器') {
    Reflect.apply(effects.getNotify(actor), void 0, ['不支持在地图编辑器自杀', '错误']);
    return false;
  }
  if (
    world.phase === '地图编辑器' ||
    world.phase === '胜利' ||
    world.phase === '图鉴选择' ||
    world.phase === '图鉴'
  )
    return false;
  return true;
}

function leaveRoomChallenge(actor, { world, effects }) {
  const roomId = world.roomMap[actor.position.y]?.[actor.position.x];
  const room = world.rooms[roomId];
  if (room && room.类型 === '挑战房间' && room.挑战状态?.进行中) {
    Reflect.apply(effects.getFailChallenge(actor), void 0, [room]);
  }
}

function findSurvivalStone({ world, types }) {
  let stone = null;
  let room = null;
  for (const row of world.cells) {
    for (const cell of row) {
      if (cell.关联物品 instanceof types.challengeStone && cell.关联物品.自定义数据.get('已激活')) {
        stone = cell.关联物品;
        const roomId = world.roomMap[cell.y]?.[cell.x];
        if (roomId !== undefined && roomId !== -1) room = world.rooms[roomId];
        break;
      }
    }
    if (stone) break;
  }
  return { stone, room };
}

function leaveSurvivalChallenge(actor, ports) {
  const { world, effects } = ports;
  if (!world.survivalActive) return;
  Reflect.apply(effects.getRestoreChallengeArea(actor), void 0, []);
  world.survivalActive = false;
  const { stone, room } = findSurvivalStone(ports);
  if (stone && room) {
    Reflect.apply(effects.getGrantRewards(actor, stone), stone, [room.survivalWave]);
    stone.自定义数据.set('已激活', false);
  }
  world.rooms.forEach((candidate) => {
    if (candidate && candidate.isSurvivalChallenge) candidate.isSurvivalChallenge = false;
  });
}

/** The native team host runs this prefix for every body before retiring its old epoch. */
export function prepareRespawningActorRecovery(actor, { world, data, effects, recordDeath = true }) {
  if (recordDeath) {
    if (!world.isTutorial && world.floor !== null) {
      actor.lastDeath = { 层数: world.floor, x: actor.position.x, y: actor.position.y };
    }
    actor.deathCount++;
  }
  Reflect.apply(effects.getUpdateVictory(actor), void 0, []);
  actor.attributes.当前生命值 = data.initialHealth;
  actor.attributes.当前能量值 = data.initialEnergy;
  actor.statuses.forEach((status) => {
    Reflect.apply(effects.getRemoveStatus(actor, status), status, []);
  });
  if (actor.activeScrolls.size > 0) {
    actor.activeScrolls.forEach((scroll) => {
      assertItemOwner(actor, scroll);
      actor.activeScrolls.delete(scroll);
      assertItemOwner(actor, scroll);
      const unload = effects.getUnequipScroll(actor, scroll);
      assertItemOwner(actor, scroll);
      Reflect.apply(unload, scroll, []);
      assertItemOwner(actor, scroll);
    });
  }
  actor.attributes.允许移动 = 0;
}

/** Preserve the local sequence, while a native owner may preserve its status-container lineage. */
export function finishRespawningActorRecovery(actor, { effects }, nativeCleanup = false) {
  Reflect.apply(effects.getApplyPermanentBuffs(actor), void 0, []);
  if (nativeCleanup) effects.finishStatusCleanup(actor);
  else actor.statuses = [];
}

function recordDeathAndRestore(actor, { world, data, effects }) {
  prepareRespawningActorRecovery(actor, { world, data, effects });
  finishRespawningActorRecovery(actor, { effects });
}

function refreshRespawnView(actor, effects) {
  Reflect.apply(effects.getUpdateViewport(actor), void 0, []);
  Reflect.apply(effects.getDrawMinimap(actor), void 0, []);
  Reflect.apply(effects.getUpdateLighting(actor), void 0, []);
}

function closeDeathScreen(actor, effects) {
  const overlay = effects.getDeathOverlay(actor);
  if (overlay) Reflect.apply(effects.getRemoveOverlay(actor, overlay), overlay, []);
  effects.setDeathScreenShown(actor, false);
}

function discardInventoryAndRun(actor, { world, effects }) {
  actor.lastDeath = null;
  actor.inventory.clear();
  actor.equipment.clear();
  world.layers.clear();
  actor.visitedRooms.clear();
  actor.position.x = actor.spawnPosition.x;
  actor.position.y = actor.spawnPosition.y;
  world.cells = [];
  world.rooms = [];
  world.timers = [];
  if (world.floor !== null) {
    Reflect.apply(effects.getSwitchFloor(actor), void 0, [
      0,
      true,
      null,
      false,
      () => refreshRespawnView(actor, effects),
    ]);
  } else Reflect.apply(effects.getEnterTutorial(actor), void 0, []);
  Reflect.apply(effects.getRefreshInventory(actor), void 0, []);
  Reflect.apply(effects.getRefreshEquipment(actor), void 0, []);
  Reflect.apply(effects.getUpdateInterface(actor), void 0, []);
  Reflect.apply(effects.getUpdateIndicators(actor), void 0, []);
  closeDeathScreen(actor, effects);
}

export function resetRetainedCooldowns(actor, effects) {
  actor.inventory.forEach((item) => {
    assertItemOwner(actor, item);
    if (item.类型 === '武器' && item.自定义数据.get('冷却剩余') > 0) {
      assertItemOwner(actor, item);
      item.自定义数据.set('冷却剩余', 0);
    }
    assertItemOwner(actor, item);
  });
  Reflect.apply(effects.getRefreshEquipment(actor), void 0, []);
}

/** Actor-owned recovery over an explicit run world; legacy callbacks live only in the local adapter. */
export function respawnPlayer(actor, keepItems, ports) {
  if (!mayRespawn(actor, ports)) return;
  leaveRoomChallenge(actor, ports);
  ports.effects.sendRespawn(actor);
  leaveSurvivalChallenge(actor, ports);
  recordDeathAndRestore(actor, ports);
  if (keepItems) {
    placeRespawningPlayer(actor, ports);
    resetRetainedCooldowns(actor, ports.effects);
  } else {
    discardInventoryAndRun(actor, ports);
    return;
  }
  closeDeathScreen(actor, ports.effects);
  refreshRespawnView(actor, ports.effects);
}
