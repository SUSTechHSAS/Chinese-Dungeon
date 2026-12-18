import { readHostWireCertificate } from './host-state-data.js';

const buffers = new WeakMap();
const receipts = new WeakMap();
const empty = Object.freeze([]);
const noEffects = Object.freeze({ grid: empty, explosions: empty });
export const WORLD_EFFECT_LIMITS = Object.freeze({ events: 64, eventCells: 4096, bufferedCells: 8192 });

const sameScope = (left, right) =>
  left && ['world', 'dungeon', 'size', 'floor', 'mode', 'epoch'].every((key) => left[key] === right[key]);

function bufferFor(owner, scope) {
  let buffer = buffers.get(owner);
  if (sameScope(buffer, scope)) return buffer;
  buffer = {
    ...scope,
    token: Object.freeze({}),
    sequence: 0,
    events: [],
    cells: 0,
  };
  buffers.set(owner, buffer);
  return buffer;
}

function capturePoints(points, size, explosion = false) {
  if (!Array.isArray(points) || !Number.isSafeInteger(size) || size <= 0 || size > 512) return empty;
  const captured = [];
  for (const point of points.slice(0, WORLD_EFFECT_LIMITS.eventCells)) {
    if (
      !point ||
      !Number.isSafeInteger(point.x) ||
      !Number.isSafeInteger(point.y) ||
      point.x < 0 ||
      point.y < 0 ||
      point.x >= size ||
      point.y >= size
    )
      continue;
    if (explosion && (!Number.isFinite(point.距离) || point.距离 < 0 || point.距离 > 512)) continue;
    captured.push(Object.freeze({ x: point.x, y: point.y, ...(explosion ? { 距离: point.距离 } : {}) }));
  }
  return Object.freeze(captured);
}

function appendEffect(owner, scope, kind, event, cells) {
  const buffer = bufferFor(owner, scope);
  if (!Number.isSafeInteger(buffer.sequence + 1) || !cells) return;
  buffer.events.push(Object.freeze({ sequence: ++buffer.sequence, kind, event: Object.freeze(event) }));
  buffer.cells += cells;
  while (
    buffer.events.length > WORLD_EFFECT_LIMITS.events ||
    buffer.cells > WORLD_EFFECT_LIMITS.bufferedCells
  ) {
    const removed = buffer.events.shift();
    buffer.cells -= (removed.kind === 'grid' ? removed.event.路径 : removed.event.爆炸点列表).length;
  }
}

/** Copy decorative native paths; never keep actors, items, callbacks, or the engine's arrays. */
export function recordCapturedGridEffect(
  owner,
  scope,
  path,
  color = 'FF0000',
  interval = 100,
  current = () => true,
) {
  const points = capturePoints(path, scope.size);
  if (
    !points.length ||
    typeof color !== 'string' ||
    color.length > 64 ||
    !Number.isFinite(interval) ||
    interval < 0 ||
    interval > 1000 ||
    current() !== true
  )
    return;
  appendEffect(owner, scope, 'grid', { 路径: points, 颜色: color, 间隔: interval }, points.length);
}

export function recordCapturedExplosionEffect(owner, scope, points, radius, current = () => true) {
  if (!Number.isFinite(radius) || radius <= 0 || radius > 512) return;
  const captured = capturePoints(points, scope.size, true);
  if (captured.length && current() === true)
    appendEffect(owner, scope, 'explosion', { 范围: radius, 爆炸点列表: captured }, captured.length);
}

/** Private floor receipts carry only a bounded detached visual journal, not checkpoint data. */
export function beginCapturedWorldEffects(owner, scope, isCurrent = () => true) {
  const buffer = bufferFor(owner, scope);
  const sequence = buffer.sequence;
  const events = Object.freeze(buffer.events.slice());
  let verified = null;
  const current = () =>
    buffers.get(owner) === buffer &&
    sameScope(buffer, scope) &&
    buffer.sequence === sequence &&
    isCurrent() === true;
  return Object.freeze({
    current,
    validate(floor) {
      if (
        !current() ||
        !readHostWireCertificate(floor) ||
        !Object.isFrozen(floor) ||
        receipts.has(floor) ||
        floor.层数 !== buffer.floor ||
        floor.地图数据?.地牢生成方式 !== buffer.mode ||
        floor.地图数据?.序列化地牢格子?.length !== buffer.size
      )
        throw new TypeError('Native visual source changed during projection');
      verified = floor;
    },
    commit(floor) {
      if (verified !== floor) throw new TypeError('Visual receipt requires its validated floor');
      receipts.set(
        floor,
        Object.freeze({ token: buffer.token, sequence, events, certificate: readHostWireCertificate(floor) }),
      );
      verified = null;
    },
  });
}

export function forgetCapturedWorldEffects(owner) {
  buffers.delete(owner);
}

/** Successful incremental publications only. Full snapshots and foreign clones never replay effects. */
export function diffCapturedWorldEffects(previous, next) {
  const before = receipts.get(previous);
  const after = receipts.get(next);
  if (
    !before ||
    !after ||
    before.token !== after.token ||
    after.sequence < before.sequence ||
    before.certificate !== readHostWireCertificate(previous) ||
    after.certificate !== readHostWireCertificate(next)
  )
    return noEffects;
  const events = after.events.filter((event) => event.sequence > before.sequence);
  return {
    grid: events.filter((event) => event.kind === 'grid').map((event) => event.event),
    explosions: events.filter((event) => event.kind === 'explosion').map((event) => event.event),
  };
}
