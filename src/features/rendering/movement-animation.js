export const PLAYER_MOVEMENT_MS = 120;

const point = (value) => Number.isFinite(value?.x) && Number.isFinite(value?.y);

/** Contextual input executes after queued steps, so select it from their displayed destination. */
export function movementInputPosition(actor) {
  const animation = actor.playerAnimation;
  return animation?.等待移动确认
    ? { x: animation.目标逻辑X, y: animation.目标逻辑Y }
    : actor.position;
}

function pathPosition(path, fraction) {
  const travelled = path.length * fraction;
  const segment = path.segments.find(({ end }) => end >= travelled) ?? path.segments.at(-1);
  const remaining = (segment.end - travelled) / segment.distance;
  return {
    x: segment.to.x + (segment.from.x - segment.to.x) * remaining,
    y: segment.to.y + (segment.from.y - segment.to.y) * remaining,
  };
}

function movementFraction(animation, now, duration) {
  return Number.isFinite(now) &&
    Number.isFinite(animation.动画开始时间) &&
    Number.isFinite(duration) &&
    duration > 0
    ? Math.max(0, Math.min(1, (now - animation.动画开始时间) / duration))
    : 1;
}

/** Sample presentation only. The entity's authoritative position is never read or changed. */
export function sampleMovementAnimation(animation, now, duration) {
  if (!animation?.正在动画) return null;
  const from = { x: animation.旧逻辑X, y: animation.旧逻辑Y };
  const target = { x: animation.目标逻辑X, y: animation.目标逻辑Y };
  if (!point(from) || !point(target)) return null;
  const progress = movementFraction(animation, now, duration);
  if (animation.分段路径) return { ...pathPosition(animation.分段路径, progress), complete: progress >= 1 };
  return {
    x: from.x + (target.x - from.x) * progress,
    y: from.y + (target.y - from.y) * progress,
    complete: progress >= 1,
  };
}

/** If a quick turn arrives mid-glide, finish the visible path to its actual junction. */
function extendPath(start, from, target, previous, now, duration) {
  const oldPath = previous.分段路径;
  const progress = movementFraction(previous, now, previous.持续时间 ?? duration);
  // Movement already travelled stays retired. Keep only the vertices still ahead.
  const points = oldPath
    ? oldPath.segments.filter(({ end }) => end > oldPath.length * progress).map(({ to }) => to)
    : [from];
  points.push(target);
  if (points.length === 2) {
    const ax = from.x - start.x,
      ay = from.y - start.y;
    const bx = target.x - from.x,
      by = target.y - from.y;
    // On a straight line, an intentional reversal leaves from the currently shown point.
    // Finishing the old step first would carry the sprite away from the new direction.
    if (Math.abs(ax * by - ay * bx) < 0.0001) return null;
  }
  let origin = start;
  let length = 0;
  const segments = [];
  for (const to of points) {
    const distance = Math.hypot(to.x - origin.x, to.y - origin.y);
    if (!distance) continue;
    length += distance;
    segments.push({ from: origin, to, distance, end: length });
    origin = to;
  }
  return segments.length > 1 ? { length, segments } : null;
}

/** A newly confirmed target continues from the old target's current displayed position. */
export function createMovementAnimation(
  from,
  target,
  now,
  { previous = null, duration = PLAYER_MOVEMENT_MS, followCorners = false } = {},
) {
  if (!point(from) || !point(target)) throw new TypeError('Movement animation requires finite points');
  const sample =
    previous?.目标逻辑X === from.x && previous?.目标逻辑Y === from.y
      ? sampleMovementAnimation(previous, now, previous.持续时间 ?? duration)
      : null;
  const start = sample ?? from;
  const path =
    followCorners && sample && !sample.complete
      ? extendPath(start, from, target, previous, now, duration)
      : null;
  const active =
    Number.isFinite(now) &&
    Number.isFinite(duration) &&
    duration > 0 &&
    (path || start.x !== target.x || start.y !== target.y);
  return {
    正在动画: Boolean(active),
    旧逻辑X: start.x,
    旧逻辑Y: start.y,
    目标逻辑X: target.x,
    目标逻辑Y: target.y,
    视觉X: active ? start.x : target.x,
    视觉Y: active ? start.y : target.y,
    动画开始时间: now,
    ...(path ? { 分段路径: path } : {}),
  };
}
