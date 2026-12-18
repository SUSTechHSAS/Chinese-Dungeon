import { diffCapturedMonsterMotion } from './captured-monster-motion.js';
import { diffCapturedWorldEffects } from './captured-world-effects.js';
import { canDeltaNetworkChallengeState } from './challenge-state.js';

/** Wire trees never retain native objects, accessors, aliases or mutable replay records. */
const wireObjects = new WeakMap();
const wireRoots = new WeakMap();
const wireKeys = new WeakMap();
let nextWireObjectId = 0;

function rangesOverlap(left, right) {
  let a = 0,
    b = 0;
  while (a < left.length && b < right.length) {
    if (left[a][1] < right[b][0]) a++;
    else if (right[b][1] < left[a][0]) b++;
    else return true;
  }
  return false;
}

function mergeRanges(left, right) {
  if (!left.length) return right;
  if (!right.length) return left;
  const result = [];
  let a = 0, b = 0;
  // Both inputs are sorted, disjoint within each certificate and never mutated.
  while (a < left.length || b < right.length) {
    const range = b === right.length || (a < left.length && left[a][0] < right[b][0])
      ? left[a++] : right[b++];
    const previous = result[result.length - 1];
    if (previous && previous[1] >= range[0] - 1)
      result[result.length - 1] = [previous[0], Math.max(previous[1], range[1])];
    else result.push(range);
  }
  return result;
}

/** Read-only evidence; caller flags/frozen wrappers cannot mint or copy this private brand. */
export function readHostWireCertificate(value) {
  return value && typeof value === 'object' ? (wireRoots.get(value) ?? null) : null;
}

export const WIRE_TREE_LIMITS = Object.freeze({ maxNodes: 500000, maxDepth: 64, maxBytes: 16 * 1024 * 1024 });

/** One data-tree validation, including certified roots and bare certified descendants.
 * Domain schemas remain the consumer's responsibility; no foreign object is certified here. */
export function createHostWireValidationScope({
  maxNodes = WIRE_TREE_LIMITS.maxNodes,
  maxDepth = WIRE_TREE_LIMITS.maxDepth,
  maxBytes = WIRE_TREE_LIMITS.maxBytes,
} = {}) {
  const limits = Object.freeze({ maxNodes, maxDepth, maxBytes });
  if (Object.values(limits).some((value) => !Number.isSafeInteger(value) || value < 0))
    throw new RangeError('Invalid host wire validation limits');
  let nodes = 0,
    bytes = 0,
    claimedRanges = [],
    rejected = false;
  const reject = () => {
    rejected = true;
    return false;
  };
  const charge = (amount) => {
    if (rejected || !Number.isSafeInteger(amount) || amount < 0) return reject();
    bytes += amount;
    return Number.isSafeInteger(bytes) && bytes <= limits.maxBytes ? true : reject();
  };
  return Object.freeze({
    charge,
    visit(value, depth) {
      if (rejected || !Number.isSafeInteger(depth) || depth < 0) return reject();
      const certificate = readHostWireCertificate(value);
      nodes += certificate?.nodes ?? 1;
      if (
        !Number.isSafeInteger(nodes) ||
        nodes > limits.maxNodes ||
        depth + (certificate?.depth ?? 0) > limits.maxDepth ||
        (certificate && !charge(certificate.bytes))
      )
        return reject();
      const objectId = value && typeof value === 'object' ? wireObjects.get(value) : null;
      const ranges = certificate?.ranges ?? (objectId ? [[objectId, objectId]] : null);
      if (ranges) {
        if (rangesOverlap(claimedRanges, ranges)) return reject();
        claimedRanges = mergeRanges(claimedRanges, ranges);
      }
      return certificate ? 'certified' : 'plain';
    },
  });
}

export function cloneHostData(
  value,
  {
    maxNodes = 500000,
    maxDepth = 64,
    maxBytes = 16 * 1024 * 1024,
    omitUndefined = false,
    reuseCertifiedSubtrees = false,
  } = {},
) {
  if (typeof reuseCertifiedSubtrees !== 'boolean') throw new TypeError('Invalid host wire reuse option');
  // Only this codec can mint a receipt. Object.freeze(), a caller flag, or a copied
  // wrapper never grants reuse; the original complete validation still owns bounds.
  const previous = value && typeof value === 'object' ? wireRoots.get(value) : null;
  if (previous) {
    if (previous.nodes > maxNodes || previous.depth > maxDepth)
      throw new RangeError('Host wire tree limit exceeded');
    if (previous.bytes > maxBytes) throw new RangeError('Host wire byte limit exceeded');
    return value;
  }
  const ancestors = new Set();
  const allocatedRanges = [];
  let claimedRanges = [];
  let nodes = 0,
    bytes = 0,
    deepest = 0;
  const charge = (amount) => {
    bytes += amount;
    if (bytes > maxBytes) throw new RangeError('Host wire byte limit exceeded');
  };
  function copy(source, depth) {
    deepest = Math.max(deepest, depth);
    if (++nodes > maxNodes || depth > maxDepth) throw new RangeError('Host wire tree limit exceeded');
    const certified =
      reuseCertifiedSubtrees && source && typeof source === 'object' ? wireRoots.get(source) : null;
    // A certified list can contain a certified item also held by another list.
    // Preserve tree/no-alias semantics without walking a whole shared grid: an
    // overlapping receipt falls back to normal cloning at the exact overlap.
    if (certified && !rangesOverlap(claimedRanges, certified.ranges)) {
      nodes += certified.nodes - 1;
      deepest = Math.max(deepest, depth + certified.depth);
      if (nodes > maxNodes || depth + certified.depth > maxDepth)
        throw new RangeError('Host wire tree limit exceeded');
      charge(certified.bytes);
      claimedRanges = mergeRanges(claimedRanges, certified.ranges);
      return source;
    }
    if (source === null || typeof source === 'boolean') return source;
    if (typeof source === 'number') {
      if (!Number.isFinite(source)) throw new TypeError('Non-finite host wire number');
      return source;
    }
    if (typeof source === 'string') {
      charge(source.length * 2);
      return source;
    }
    if (typeof source !== 'object' || ancestors.has(source))
      throw new TypeError('Unsupported or circular host wire value');
    const array = Array.isArray(source),
      prototype = Object.getPrototypeOf(source);
    if (!array && prototype !== Object.prototype && prototype !== null)
      throw new TypeError('Native objects cannot enter host wire data');
    const descriptors = Object.getOwnPropertyDescriptors(source);
    const keys = Reflect.ownKeys(descriptors);
    if (keys.some((key) => typeof key !== 'string')) throw new TypeError('Symbol host wire key');
    if (array && (!Number.isSafeInteger(source.length) || source.length > maxNodes))
      throw new RangeError('Host wire array limit exceeded');
    const result = array ? new Array(source.length) : {};
    ancestors.add(source);
    try {
      for (const key of keys) {
        if (array && key === 'length') continue;
        const descriptor = descriptors[key];
        if (
          !Object.hasOwn(descriptor, 'value') ||
          !descriptor.enumerable ||
          ['__proto__', 'prototype', 'constructor'].includes(key)
        )
          throw new TypeError('Unsafe host wire property');
        if (array && (!/^(0|[1-9]\d*)$/.test(key) || Number(key) >= source.length))
          throw new TypeError('Non-index host wire array property');
        if (descriptor.value === undefined && omitUndefined && !array) continue;
        charge(key.length * 2);
        result[key] = copy(descriptor.value, depth + 1);
      }
      if (array && keys.length !== source.length + 1) throw new TypeError('Sparse host wire array');
      Object.freeze(result);
      if (!Number.isSafeInteger(++nextWireObjectId)) throw new RangeError('Host wire identity exhausted');
      const previousRange = allocatedRanges.at(-1);
      if (previousRange?.[1] === nextWireObjectId - 1) previousRange[1] = nextWireObjectId;
      else allocatedRanges.push([nextWireObjectId, nextWireObjectId]);
      wireObjects.set(result, nextWireObjectId);
      return result;
    } finally {
      ancestors.delete(source);
    }
  }
  const result = copy(value, 0);
  if (result && typeof result === 'object')
    wireRoots.set(
      result,
      Object.freeze({
        nodes,
        bytes,
        depth: deepest,
        ranges: Object.freeze(
          mergeRanges(claimedRanges, allocatedRanges).map((range) => Object.freeze(range)),
        ),
      }),
    );
  return result;
}

export const hostStateKey = (value) => {
  if (!value || typeof value !== 'object' || !wireObjects.has(value)) return JSON.stringify(value);
  const previous = wireKeys.get(value);
  if (previous !== undefined) return previous;
  const key = JSON.stringify(value);
  wireKeys.set(value, key);
  return key;
};
const wireEncoder = new TextEncoder();
const wireSizes = new WeakMap();
export function hostWireBytes(value) {
  const immutable = wireObjects.has(value);
  if (immutable && wireSizes.has(value)) return wireSizes.get(value);
  const bytes = wireEncoder.encode(hostStateKey(value)).byteLength;
  if (immutable) wireSizes.set(value, bytes);
  return bytes;
}

/** Charge the exact UTF-8 JSON size of a host packet. Certified envelopes cannot
 * contain omitted values or getters. The public world and roster are shared by recipients. */
export function hostPacketBytes({ event, data }) {
  if ((event !== 'stateUpdate' && event !== 'stateSnapshot') || !wireRoots.has(data) || Array.isArray(data))
    return hostWireBytes({ event, data });
  let bytes = '{"event":,"data":{}}'.length + hostWireBytes(event);
  let comma = 0;
  for (const key of Object.keys(data)) {
    bytes += comma + hostWireBytes(key) + 1 + hostWireBytes(data[key]);
    comma = 1;
  }
  return bytes;
}

/** Real metadata changes need a snapshot; same-room challenge waves are ordinary world updates. */
export function diffHostFloor(previous, next) {
  if (!previous || previous.层数 !== next.层数) return { full: true, world: null };
  const before = previous.地图数据,
    after = next.地图数据;
  const grid = after.序列化地牢格子,
    oldGrid = before.序列化地牢格子;
  if (grid.length !== oldGrid.length) return { full: true, world: null };
  const challengeChanged = hostStateKey(before.挑战状态列表) !== hostStateKey(after.挑战状态列表);
  if (challengeChanged && !canDeltaNetworkChallengeState(before, after, grid.length))
    return { full: true, world: null };
  const dynamic = new Set([
    '序列化地牢格子',
    '序列化地上物品',
    '序列化怪物列表',
    '序列化物品列表',
    '计时怪物引用',
    '挑战状态列表',
  ]);
  const beforeKeys = Object.keys(before).filter((key) => !dynamic.has(key)),
    afterKeys = Object.keys(after).filter((key) => !dynamic.has(key));
  if (
    beforeKeys.length !== afterKeys.length ||
    beforeKeys.some(
      (key) => !Object.hasOwn(after, key) || hostStateKey(before[key]) !== hostStateKey(after[key]),
    )
  )
    return { full: true, world: null };
  const dirty = [];
  const groundUnchanged = hostStateKey(before.序列化地上物品) === hostStateKey(after.序列化地上物品);
  if (grid !== oldGrid || !groundUnchanged) {
    const items = new Map(after.序列化地上物品.map((item) => [item.唯一标识符串, item]));
    const oldItems = new Map(before.序列化地上物品.map((item) => [item.唯一标识符串, item]));
    for (let y = 0; y < grid.length; y++) {
      if (grid[y].length !== oldGrid[y].length) return { full: true, world: null };
      // Shared rows are exact immutable native wire results. Item data can change
      // without changing a cell, so never skip a row when the ground graph changed.
      if (grid[y] === oldGrid[y] && groundUnchanged) continue;
      for (let x = 0; x < grid[y].length; x++) {
        const cell = grid[y][x],
          oldCell = oldGrid[y][x];
        if (cell === oldCell && (groundUnchanged || !cell?.关联物品标识)) continue;
        const item = items.get(cell?.关联物品标识),
          oldItem = oldItems.get(oldCell?.关联物品标识);
        if (hostStateKey(cell) === hostStateKey(oldCell) && hostStateKey(item) === hostStateKey(oldItem))
          continue;
        // The incremental codec resolves monsters from its complete indexed list, not embedded cells.
        if (!cell) return { full: true, world: null };
        const record = { ...cell };
        delete record.关联怪物索引;
        dirty.push({ x, y, 单元格: record, ...(item ? { 物品: item } : {}) });
      }
    }
  }
  const monsterMoves = diffCapturedMonsterMotion(previous, next);
  const effects = diffCapturedWorldEffects(previous, next);
  const changed =
    challengeChanged ||
    dirty.length ||
    monsterMoves.length ||
    effects.grid.length ||
    effects.explosions.length ||
    hostStateKey(before.序列化怪物列表) !== hostStateKey(after.序列化怪物列表) ||
    hostStateKey(before.序列化物品列表) !== hostStateKey(after.序列化物品列表) ||
    hostStateKey(before.计时怪物引用 ?? []) !== hostStateKey(after.计时怪物引用 ?? []) ||
    hostStateKey(previous.开关) !== hostStateKey(next.开关);
  return {
    full: false,
    world: changed
      ? {
          脏单元格: dirty,
          活跃怪物: after.序列化怪物列表,
          计时器物品: after.序列化物品列表,
          ...(before.计时怪物引用 || after.计时怪物引用 ? { 计时怪物引用: after.计时怪物引用 ?? [] } : {}),
          开关: next.开关,
          ...(challengeChanged ? { 挑战状态列表: after.挑战状态列表 } : {}),
          ...(monsterMoves.length ? { 怪物移动事件: monsterMoves } : {}),
          ...(effects.grid.length ? { 格子特效事件: effects.grid } : {}),
          ...(effects.explosions.length ? { 爆炸特效事件: effects.explosions } : {}),
        }
      : null,
  };
}
