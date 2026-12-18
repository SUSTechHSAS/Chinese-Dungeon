const customStair = /^Symbol\(自制楼梯_(\d+)_(\d+)_(\d+)_(\d+)\)$/;
export function customMapStairIdentity(kind, floor, x, y) {
  return `Symbol(自制楼梯_${kind}_${floor}_${x}_${y})`;
}
export function isNamedStairPlaceholderIdentity(id) {
  return (
    id === 'Symbol(楼梯_上楼)' ||
    id === 'Symbol(楼梯_下楼)' ||
    (typeof id === 'string' && customStair.test(id))
  );
}

/** Identity classification only: callers must still prove the original per-cell native source. */
export function classifyStairPlaceholderIdentity(
  id,
  kind,
  floor,
  generationMode,
  upstairs = 7,
  downstairs = 6,
) {
  if (typeof id !== 'string' || typeof kind !== 'number' || (kind !== upstairs && kind !== downstairs))
    return null;
  // Numeric placeholders retain their historical identity on every floor and generation mode.
  if (id === `Symbol(楼梯_${kind})`) return 'numeric';
  const custom = customStair.exec(id);
  if (
    custom &&
    Number(custom[1]) === kind &&
    Number(custom[2]) === floor &&
    Number.isSafeInteger(floor) &&
    floor >= 0 &&
    Number(custom[3]) < 512 &&
    Number(custom[4]) < 512 &&
    id === customMapStairIdentity(kind, floor, Number(custom[3]), Number(custom[4]))
  )
    return 'custom';
  if (generationMode === 'cave') {
    if (kind === downstairs && id === 'Symbol(楼梯_下楼)') return 'cave';
    if (kind === upstairs && typeof floor === 'number' && floor > 0 && id === 'Symbol(楼梯_上楼)')
      return 'cave';
    return null;
  }
  // The original fifth-floor minotaur exit predates an explicit maze mode marker.
  if (floor === 5 && kind === downstairs && id === 'Symbol(楼梯_下楼)') return 'maze';
  return null;
}
