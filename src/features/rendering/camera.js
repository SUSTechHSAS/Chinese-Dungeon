function requireActor(actor, ports) {
  if (!actor || typeof ports.assertActor !== 'function')
    throw new TypeError('Camera update requires an explicit actor');
  ports.assertActor(actor);
}

/** A new authoritative scene has no old viewport to collide from. Ordinary scrolling stays separate. */
export function rebaseViewport(actor, ports) {
  requireActor(actor, ports);
  const point = ports.getActorPosition(actor),
    size = ports.getDungeonSize(),
    viewSize = ports.getViewSize();
  if (
    !point ||
    !Number.isSafeInteger(size) ||
    size <= 0 ||
    !Number.isFinite(viewSize) ||
    viewSize <= 0 ||
    !Number.isSafeInteger(point.x) ||
    !Number.isSafeInteger(point.y) ||
    point.x < 0 ||
    point.y < 0 ||
    point.x >= size ||
    point.y >= size
  )
    return false;
  const limit = Math.max(0, size - viewSize),
    half = Math.floor(viewSize / 2),
    x = Math.max(0, Math.min(point.x - half, limit)),
    y = Math.max(0, Math.min(point.y - half, limit));
  ports.setCameraLocked(false);
  ports.setCameraTargetX(x);
  ports.setCameraTargetY(y);
  ports.setCameraX(x);
  ports.setCameraY(y);
  ports.setViewportOffsetX(Math.floor(x));
  ports.setViewportOffsetY(Math.floor(y));
  return { x, y };
}

export function updateViewport(
  actor,
  ports,
  directUpdate = false,
  x = ports.getActorPosition(actor).x,
  y = ports.getActorPosition(actor).y,
) {
  requireActor(actor, ports);
  const viewOffset = Math.floor(ports.getViewSize() / 2);
  const targetX = x - viewOffset;
  const targetY = y - viewOffset;

  const checkViewportCollision = (probeX, probeY) => {
    for (let viewY = 0; viewY < ports.getViewSize(); viewY++) {
      for (let viewX = 0; viewX < ports.getViewSize(); viewX++) {
        const worldX = probeX + viewX;
        const worldY = probeY + viewY;

        if (worldX < 0 || worldX >= ports.getDungeonSize() || worldY < 0 || worldY >= ports.getDungeonSize())
          continue;

        const cell = ports.getCell(worldY, worldX);
        if (cell?.关联物品?.阻碍视野 && ports.getGameState() !== '地图编辑器') return false;
      }
    }
    return true;
  };

  let finalTargetX = ports.getCameraX();
  let finalTargetY = ports.getCameraY();

  const probeX = Math.max(0, Math.min(targetX, ports.getDungeonSize() - ports.getViewSize()));
  if (checkViewportCollision(Math.floor(probeX), Math.floor(ports.getCameraY()))) {
    finalTargetX = probeX;
  } else {
    finalTargetX = Math.floor(ports.getCameraX());
  }

  const probeY = Math.max(0, Math.min(targetY, ports.getDungeonSize() - ports.getViewSize()));
  if (checkViewportCollision(Math.floor(finalTargetX), Math.floor(probeY))) {
    finalTargetY = probeY;
  } else {
    finalTargetY = Math.floor(ports.getCameraY());
  }

  if (ports.getCameraTargetX() !== finalTargetX || ports.getCameraTargetY() !== finalTargetY) {
    ports.setCameraLocked(true);
    ports.setCameraTargetX(finalTargetX);
    ports.setCameraTargetY(finalTargetY);
    if (directUpdate) {
      ports.setViewportOffsetX(Math.floor(finalTargetX));
      ports.setViewportOffsetY(Math.floor(finalTargetY));
      ports.setCameraX(finalTargetX);
      ports.setCameraY(finalTargetY);
    }
  }
  ports.draw();
}
