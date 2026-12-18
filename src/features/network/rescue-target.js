/** Includes diagonal neighbours and, when walking may overlap, the player's own cell. */
export function isAdjacentRescuePosition(from, to, allowSameCell = false) {
  if (
    !Number.isSafeInteger(from?.x) ||
    !Number.isSafeInteger(from?.y) ||
    !Number.isSafeInteger(to?.x) ||
    !Number.isSafeInteger(to?.y)
  )
    return false;
  const distance = Math.max(Math.abs(from.x - to.x), Math.abs(from.y - to.y));
  return distance === 1 || (allowSameCell && distance === 0);
}

/** Cardinal contact first, then stable actor ID; no inventory serialization or floor allocation. */
export function selectAdjacentRescueTarget(
  position,
  candidates,
  {
    exceptId = null,
    allowSameCell = false,
    eligible = (candidate) => candidate.倒地 === true,
    getPosition = (candidate) => candidate,
    canReach = () => true,
  } = {},
) {
  let selected = null,
    selectedDistance = Infinity;
  for (const candidate of candidates ?? []) {
    if (!candidate || typeof candidate.id !== 'string' || candidate.id === exceptId || !eligible(candidate))
      continue;
    const target = getPosition(candidate);
    if (!isAdjacentRescuePosition(position, target, allowSameCell) || !canReach(candidate, target)) continue;
    const distance = Math.abs(position.x - target.x) + Math.abs(position.y - target.y);
    if (distance < selectedDistance || (distance === selectedDistance && candidate.id < selected.id)) {
      selected = candidate;
      selectedDistance = distance;
    }
  }
  return selected;
}
