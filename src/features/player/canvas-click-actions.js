import { isPlayerContext } from './context.js';

function requireActor(actor) {
  if (!isPlayerContext(actor)) throw new TypeError('Canvas click action requires an explicit actor');
}

function capability(ports, name) {
  const operation = ports?.[name];
  if (typeof operation !== 'function') throw new TypeError(`Missing canvas click capability: ${name}`);
  return operation;
}

function projectCanvasClick(actor, clientX, clientY, ports, usePreciseViewport = false) {
  const rect = capability(ports, 'getCanvasRect')(actor);
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  const offsetX = usePreciseViewport
      ? (ports.getPathViewportOffsetX?.(actor) ?? capability(ports, 'getViewportOffsetX')(actor))
      : capability(ports, 'getViewportOffsetX')(actor),
    offsetY = usePreciseViewport
      ? (ports.getPathViewportOffsetY?.(actor) ?? capability(ports, 'getViewportOffsetY')(actor))
      : capability(ports, 'getViewportOffsetY')(actor),
    size = capability(ports, 'getCellSize')(actor);
  const gridX = usePreciseViewport ? Math.floor(offsetX + x / size) : offsetX + Math.floor(x / size);
  const gridY = usePreciseViewport ? Math.floor(offsetY + y / size) : offsetY + Math.floor(y / size);
  return { gridX, gridY };
}

export function placeOfflineCanvasObstacle(actor, clientX, clientY, ports) {
  requireActor(actor);
  if (ports.placeSelectedObstacle?.(actor, clientX, clientY) != null) return;
  const { gridX, gridY } = projectCanvasClick(actor, clientX, clientY, ports);
  if (capability(ports, 'getPositionAvailable')(actor).call(void 0, gridX, gridY)) {
    const obstacle = capability(ports, 'createPlacedObstacle')(actor, {});
    if (capability(ports, 'getPlaceItem')(actor).call(void 0, obstacle, gridX, gridY)) {
      capability(ports, 'getNotification')(actor).call(void 0, '成功放置障碍物！', '成功');
      const source = [...actor.inventory.values()].find((item) =>
        capability(ports, 'isPortableObstacle')(actor, item),
      );
      if (source) {
        source.堆叠数量--;
        if (source.堆叠数量 <= 0)
          capability(ports, 'getDestroyInventoryItem')(actor).call(void 0, source.唯一标识, true);
        capability(ports, 'getRefreshInventory')(actor).call(void 0);
        capability(ports, 'getRefreshEquipment')(actor).call(void 0);
      }
    } else {
      capability(ports, 'getNotification')(actor).call(void 0, '无法在此处放置障碍物！', '错误');
    }
  } else {
    capability(ports, 'getNotification')(actor).call(void 0, '无法在此处放置障碍物！', '错误');
  }
  actor.isPlacingObstacle = false;
}

export function getCanvasClickMovementPath(actor, clientX, clientY, ports) {
  requireActor(actor);
  const { gridX, gridY } = projectCanvasClick(actor, clientX, clientY, ports, true);
  const targetCell = capability(ports, 'getCell')(actor, gridY, gridX);
  const isStair =
    targetCell &&
    (targetCell.类型 === capability(ports, 'getDownStairType')(actor) ||
      targetCell.类型 === capability(ports, 'getUpStairType')(actor));
  const findPath = capability(ports, 'getPathfinder')(actor);
  const origin = ports.getPathStart?.(actor) ?? actor.position;
  const path = findPath.call(
    void 0,
    origin.x,
    origin.y,
    gridX,
    gridY,
    50,
    true,
    false,
    false,
    !isStair,
  );
  const truncatedPath = [];
  for (const node of path) {
    const roomId = capability(ports, 'getRoomId')(actor, node.y, node.x);
    if (roomId == null) break;
    if (roomId !== -1 && !capability(ports, 'isRoomVisited')(actor, roomId)) {
      truncatedPath.push(node);
      break;
    }
    truncatedPath.push(node);
  }
  truncatedPath.shift();
  return truncatedPath;
}
