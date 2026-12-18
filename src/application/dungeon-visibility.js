import { getLocalActor } from './actor-directory.js';
import { isPositionIlluminatedForLocalPlayer } from './lighting.js';
import { hasViewedRoom } from '../rendering/cell-visibility.js';

/** Deferred world layers must use the same fog gates as the cell under them. */
export function isLocalDungeonCellVisible(runtime, x, y) {
  const world = runtime.state.world;
  // Standalone UI previews do not carry a world; their viewport remains authoritative.
  if (!world?.地牢) return true;
  if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y) || !world.地牢[y]?.[x]) return false;
  const mode = runtime.state.game.游戏状态;
  if (mode === '地图编辑器') return true;
  const actor = getLocalActor(runtime);
  const terminal = runtime.state.game.命令行模式开启;
  const roomId = world.房间地图[y]?.[x];
  const indexedRoom = world.房间列表[roomId];
  const room =
    roomId === -1
      ? null
      : indexedRoom?.id == roomId
        ? indexedRoom
        : world.房间列表.find((entry) => entry?.id == roomId);
  const unvisited = roomId !== -1 && !hasViewedRoom(actor, roomId);
  if (
    unvisited &&
    ((terminal && mode === '编辑器游玩' && room) || (!actor.attributes?.透视 && (terminal || mode !== '图鉴')))
  )
    return false;
  if (
    world.地牢生成方式 === 'cave' &&
    !actor.attributes?.透视 &&
    (terminal ? !actor.revealedCells.has(`${x},${y}`) : !world.地牢[y][x].已揭示)
  )
    return false;
  if (
    world.当前天气效果?.includes('深夜') ||
    room?.类型 === '黑暗房间' ||
    actor.statuses?.some((status) => status.类型 === '失明')
  )
    return isPositionIlluminatedForLocalPlayer(runtime, x, y);
  return true;
}
