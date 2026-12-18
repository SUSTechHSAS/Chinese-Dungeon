export function moveEditorActor(actor, dx, dy, ports) {
  ports.moveCamera(actor, dx, dy);
  const x = actor.position.x + dx;
  const y = actor.position.y + dy;
  if (ports.isOutsideBounds(actor, x, y)) return;

  const setAnimation = ports.captureAnimationSetter(actor);
  setAnimation({
    正在动画: true,
    旧逻辑X: actor.position.x,
    旧逻辑Y: actor.position.y,
    目标逻辑X: x,
    目标逻辑Y: y,
    视觉X: actor.position.x,
    视觉Y: actor.position.y,
    动画开始时间: ports.now(),
  });
  actor.position.x = x;
  actor.position.y = y;
  ports.drawMinimap();
  ports.updateViewport();
}

export function settleActorMovement(actor, movement, travel, ports) {
  const setAnimation = ports.captureAnimationSetter(actor);
  setAnimation({
    正在动画: true,
    旧逻辑X: travel.oldX,
    旧逻辑Y: travel.oldY,
    目标逻辑X: actor.position.x,
    目标逻辑Y: actor.position.y,
    视觉X: travel.oldX,
    视觉Y: travel.oldY,
    动画开始时间: ports.now(),
  });

  const setDistanceMap = ports.captureDistanceMapSetter(actor);
  const generateDistanceMap = ports.getDistanceMapGenerator();
  setDistanceMap(generateDistanceMap.call(void 0, actor.position.x, actor.position.y));
  if (ports.isDefaultDungeon()) {
    const enterSpecialRoom = ports.getSpecialRoomEntry();
    enterSpecialRoom.call(void 0, actor.position.x, actor.position.y);
  }
  if (!ports.isCameraTransitioning() && (movement.frozen || movement.constrained || travel.moved > 0)) {
    const processTurn = ports.getTurnProcessor();
    processTurn.call(void 0);
  }
}
