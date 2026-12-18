import { cloneHostData } from './host-state-data.js';

const unsafeKeys = new Set(['__proto__', 'prototype', 'constructor']);

/** Compare new native codec data without invoking getters or keeping a live source reference. */
function matchesCapturedValue(source, previous, depth = 0, ancestors = new Set()) {
  if (Object.is(source, previous)) return true;
  if (
    source === null ||
    previous === null ||
    typeof source !== 'object' ||
    typeof previous !== 'object' ||
    depth > 64 ||
    ancestors.has(source)
  )
    return false;
  const array = Array.isArray(source);
  if (array !== Array.isArray(previous)) return false;
  const prototype = Object.getPrototypeOf(source);
  if (!array && prototype !== Object.prototype && prototype !== null) return false;
  const keys = Reflect.ownKeys(source);
  if (array && (!Number.isSafeInteger(source.length) || source.length !== previous.length)) return false;
  const previousKeys = Object.keys(previous);
  let count = 0;
  ancestors.add(source);
  try {
    for (const key of keys) {
      if (array && key === 'length') continue;
      if (typeof key !== 'string' || unsafeKeys.has(key)) return false;
      const descriptor = Object.getOwnPropertyDescriptor(source, key);
      if (!descriptor || !Object.hasOwn(descriptor, 'value') || !descriptor.enumerable) return false;
      if (array && (!/^(0|[1-9]\d*)$/.test(key) || Number(key) >= source.length)) return false;
      if (!array && descriptor.value === undefined) continue;
      count++;
      if (
        !Object.hasOwn(previous, key) ||
        !matchesCapturedValue(descriptor.value, previous[key], depth + 1, ancestors)
      )
        return false;
    }
    return count === previousKeys.length && (!array || count === source.length);
  } finally {
    ancestors.delete(source);
  }
}

/**
 * One private, commit-only cache for a runtime's current floor. Native codecs still read every
 * source each capture; only equal, independently validated immutable wire records are reused.
 * Coordinates have separate entries, including otherwise identical empty cells, so a published
 * tree never acquires aliases between cells, ground/timer items or metadata fields.
 */
export function createCapturedFloorSharing() {
  let committed = null;
  return function begin(scope) {
    const previous =
      committed &&
      committed.world === scope.world &&
      committed.dungeon === scope.dungeon &&
      committed.size === scope.size &&
      committed.floor === scope.floor &&
      committed.mode === scope.mode
        ? committed
        : null;
    // A replaced world/floor has no reusable source lifetime, even if its first capture fails.
    // Do not keep the previous run's native world alive merely for this optional wire cache.
    if (!previous) committed = null;
    const items = new WeakMap(),
      cells = [],
      fields = new Map();
    let cellIndex = 0;
    const retain = (value, old, reuseCertifiedSubtrees = false) =>
      old !== undefined && matchesCapturedValue(value, old)
        ? old
        : cloneHostData(value, { omitUndefined: true, reuseCertifiedSubtrees });
    return {
      item(source, record) {
        const next = retain(record, previous?.items.get(source), true);
        items.set(source, next);
        return next;
      },
      unchangedCell(source, matches) {
        const old = previous?.cells[cellIndex];
        if (!old || old.source !== source || !matches(source, old.value)) return undefined;
        cells[cellIndex++] = old;
        return old.value;
      },
      cell(source, record) {
        const index = cellIndex++,
          old = previous?.cells[index],
          empty = record !== null && typeof record === 'object' &&
            Object.getPrototypeOf(record) === Object.prototype && Reflect.ownKeys(record).length === 0;
        if (record === null || record === undefined) return record;
        const value = old?.source === source && old.empty && empty
          ? old.value
          : retain(record, old?.source === source ? old.value : undefined);
        cells[index] = old?.source === source && old.value === value ? old : { source, value, empty };
        return value;
      },
      floor(data) {
        const result = {};
        for (const [key, value] of Object.entries(data)) {
          if (value === undefined) continue;
          let next;
          if (key === '序列化地牢格子' || key === '房间地图') {
            const oldRows = previous?.fields.get(key);
            const rows = value.map((row, y) => {
              const oldRow = oldRows?.[y];
              if (
                oldRow &&
                row.length === oldRow.length &&
                row.every((entry, index) => Object.is(entry, oldRow[index]))
              )
                return oldRow;
              return retain(row, oldRow, key === '序列化地牢格子');
            });
            next =
              oldRows && rows.length === oldRows.length && rows.every((row, y) => row === oldRows[y])
                ? oldRows
                : cloneHostData(rows, { reuseCertifiedSubtrees: true });
          } else if (key === '序列化怪物列表') {
            const oldRecords = previous?.fields.get(key);
            const records = value.map((record, index) => retain(record, oldRecords?.[index]));
            next =
              oldRecords && records.length === oldRecords.length &&
              records.every((record, index) => record === oldRecords[index])
                ? oldRecords
                : cloneHostData(records, { reuseCertifiedSubtrees: true });
          } else {
            // Separate codec roots deliberately copy embedded items: the same native item can
            // be both a ground item and timer, but the wire schema requires an alias-free tree.
            next = retain(value, previous?.fields.get(key));
          }
          fields.set(key, next);
          result[key] = next;
        }
        return cloneHostData(result, { reuseCertifiedSubtrees: true });
      },
      commit() {
        committed = { ...scope, items, cells, fields };
      },
    };
  };
}
