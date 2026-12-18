/** Compare enumerable object structure while leaving recursive dispatch to the caller. */
export function deepCompareValues(a, b, ports) {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;

  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) return false;

  for (const key of aKeys) {
    if (!b.hasOwnProperty(key)) return false;
    const compare = ports.getRecursiveCompare();
    if (!compare.call(void 0, a[key], b[key])) return false;
  }
  return true;
}
