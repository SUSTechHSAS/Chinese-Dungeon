/** Monster and pet animation maps share positioning, but not visibility or health policies. */
export function animatedDungeonPosition(ports, entity) {
  const animation = ports.world.怪物动画状态.get(entity);
  let x = entity.x;
  let y = entity.y;
  const active = animation?.正在动画;
  if (active) {
    x = animation.视觉X !== undefined ? animation.视觉X : entity.x;
    y = animation.视觉Y !== undefined ? animation.视觉Y : entity.y;
  }
  return [x, y];
}

function orientDungeonIcon(ports, direction, toss) {
  if (direction === (toss ? 'W' : 'E')) ports.ctx.scale(-1, 1);
  else if (direction === 'N') ports.ctx.rotate(((toss ? -1 : 1) * Math.PI) / 2);
  else if (direction === 'S') ports.ctx.rotate(((toss ? 1 : -1) * Math.PI) / 2);
}

/** Patrol captures direction before options; centipedes read it after options. */
export function drawDirectionalDungeonIcon(ports, key, x, y, size, readDirection, captureFirst) {
  ports.ctx.save();
  ports.ctx.translate(x, y);
  const direction = captureFirst ? readDirection() : undefined;
  const toss = ports.options.emoji风格 == 'toss-face' && ports.options.emojiCDN是否可用;
  orientDungeonIcon(ports, captureFirst ? direction : readDirection(), toss);
  Reflect.apply(ports.effects.getDrawIcon(ports.actor), undefined, [
    ports.ctx,
    key,
    0,
    0,
    size,
    ports.ctx.fillStyle,
  ]);
  ports.ctx.restore();
}

export function drawDungeonStatus(ports, status, x, y) {
  ports.ctx.fillStyle = status.颜色 || '#FFFFFF';
  ports.ctx.font = `${ports.cellSize * 0.5}px Arial`;
  const iconX = x + ports.cellSize * 0.3;
  const iconY = y - ports.cellSize * 0.3;
  ports.ctx.fillText(status.图标 || '?', iconX, iconY);
}
