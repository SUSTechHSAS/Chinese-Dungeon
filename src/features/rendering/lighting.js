import { getActiveEquipment } from '../player/equipment-query.js';
import { getDungeonCanvasRect } from '../../ui/rendering/canvas-rect.js';
import { addSharedPlayerLight } from './player-light.js';

export function getPlayerVisionRange(actor, ports) {
  if (!actor) throw new TypeError('Player vision requires an explicit actor');
  if (actor.statuses.some((status) => status.类型 === '失明')) return 0;
  const view = ports.getViewPosition?.(actor);
  const 玩家房间ID = ports.world.房间地图[view?.y ?? actor.position.y]?.[view?.x ?? actor.position.x];
  const 玩家所在房间 =
    玩家房间ID !== undefined && 玩家房间ID !== -1 ? ports.world.房间列表[玩家房间ID] : null;
  if (玩家所在房间?.类型 === '黑暗房间') return 1;
  const 画布Rect = getDungeonCanvasRect(ports.platform.document);
  if (!ports.world.当前天气效果.includes('深夜'))
    return Math.floor(画布Rect.width / ports.game.单元格大小 / 2);

  let 基础视野 = 3;
  let 视野加成 = actor.attributes.视野加成 || 0;
  getActiveEquipment(actor, ports.getViewEquipmentPage?.(actor))
    .filter((item) => item != null)
    .forEach((物品) => {
      if (物品 instanceof ports.types.火把) {
        视野加成 += 物品.自定义数据.get('视野加成') || 0;
      }
    });
  return 基础视野 + 视野加成;
}

export function isPositionIlluminated(actor, targetX, targetY, ports) {
  const view = ports.getViewPosition?.(actor);
  const playerRoomId = ports.world.房间地图[view?.y ?? actor.position.y]?.[view?.x ?? actor.position.x];
  const playerRoom =
    playerRoomId !== undefined && playerRoomId !== -1 ? ports.world.房间列表[playerRoomId] : null;

  if (actor.statuses.some((status) => status.类型 === '失明')) return false;

  const targetRoomId = ports.world.房间地图[targetY]?.[targetX];
  if (targetRoomId !== -1) {
    const targetRoom = ports.world.房间列表[targetRoomId];
    if (targetRoom && targetRoom.类型 === '黑暗房间' && playerRoomId !== targetRoomId) return false;
  }

  if (!ports.world.当前天气效果.includes('深夜') && (!playerRoom || playerRoom.类型 !== '黑暗房间')) {
    return true;
  }
  ports.ensureIlluminationMap?.();
  return ports.game.光源地图.has(`${targetX},${targetY}`);
}

export function rebuildIlluminationMap(actor, ports) {
  const lightMap = ports.game.光源地图;
  lightMap.clear();
  const playerVision = ports.localIsObserver ? 0 : ports.rules.lighting.获取玩家视野范围.call(void 0, actor);
  const dungeon = ports.world.地牢;
  const size = ports.world.地牢大小;
  if (!Number.isSafeInteger(size) || size <= 0 || !Array.isArray(dungeon)) return;

  const height = Math.min(size, dungeon.length);
  let scanSize = height;
  for (let y = 0; y < height; y++) {
    const row = dungeon[y];
    if (Array.isArray(row)) scanSize = Math.max(scanSize, Math.min(size, row.length));
  }
  const validCell = (x, y) =>
    Number.isSafeInteger(x) &&
    Number.isSafeInteger(y) &&
    x >= 0 &&
    y >= 0 &&
    x < size &&
    y < height &&
    Array.isArray(dungeon[y]) &&
    x < dungeon[y].length &&
    dungeon[y][x] != null &&
    typeof dungeon[y][x] === 'object';
  const addLight = (x, y, radius) => {
    if (!validCell(x, y) || !Number.isFinite(radius) || radius <= 0) return;
    // Clip traversal to actual grid bounds, never the native radius or its LOS limit.
    addSharedPlayerLight(
      lightMap,
      scanSize,
      [{ x, y, radius }],
      (fromX, fromY, targetX, targetY, limit) =>
        validCell(targetX, targetY) &&
        ports.rules.pathfinding.检查视线.call(void 0, fromX, fromY, targetX, targetY, limit),
    );
  };
  const checkAndAddLight = (lightSource) => {
    const data = lightSource?.自定义数据;
    if (typeof data?.has !== 'function' || typeof data?.get !== 'function' || !data.has('光照范围')) return;
    addLight(lightSource.x, lightSource.y, data.get('光照范围'));
  };

  if (!ports.localIsObserver) {
    const view = ports.getViewPosition?.(actor);
    addLight(view?.x ?? actor.position?.x, view?.y ?? actor.position?.y, playerVision);
  }

  ports.world.所有计时器.forEach((timer) => {
    if (ports.getTimerLightSource) timer = ports.getTimerLightSource(timer);
    checkAndAddLight(timer);
  });
  const sharedLights = ports.getSharedPlayerLights?.();
  if (Array.isArray(sharedLights))
    for (const source of sharedLights) if (source != null) addLight(source.x, source.y, source.radius);
  for (let y = 0; y < height; y++) {
    const row = dungeon[y];
    if (!Array.isArray(row)) continue;
    for (let x = 0; x < Math.min(size, row.length); x++) {
      checkAndAddLight(row[x]?.关联物品);
    }
  }

  ports.world.所有怪物.forEach((monster) => {
    if (monster && ports.world.怪物状态表.get(monster)?.类型 === '火焰') {
      addLight(monster.x, monster.y, 2);
    }
  });
}
