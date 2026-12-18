/** Actor-owned checkpoint activation for a world-placed save point. */

function assertActor(actor, ports) {
  if (!actor || typeof ports?.assertActor !== 'function')
    throw new TypeError('Checkpoint interaction requires an explicit actor');
  ports.assertActor(actor);
}

export function interactWithCheckpoint(actor, item, ports) {
  assertActor(actor, ports);

  const targetX = item.自定义数据.get('目标X');
  const targetY = item.自定义数据.get('目标Y');
  if (targetX == null || targetY == null || isNaN(targetX) || isNaN(targetY)) {
    actor.spawnPosition.x = item.x;
    actor.spawnPosition.y = item.y;
  } else {
    actor.spawnPosition.x = parseInt(targetX);
    actor.spawnPosition.y = parseInt(targetY);
  }
  actor.checkpoint = true;

  ports.effects.notify(
    actor,
    `重生点已设置在 (${actor.spawnPosition.x}, ${actor.spawnPosition.y})！`,
    '成功',
  );
  ports.effects.planCellEffect(actor, [{ x: actor.spawnPosition.x, y: actor.spawnPosition.y }], '4CAF50');
  return true;
}
