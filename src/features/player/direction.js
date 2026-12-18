/**
 * Translate a cardinal delta into the legacy Chinese direction label.
 *
 * This is deliberately a pure rule: callers decide whether a delta belongs to
 * a player, a monster, or a world projection.  The precedence matches the
 * original helper (x is considered before y).
 */
export function getDirectionChinese(dx, dy) {
  if (dx === 1) return '东';
  if (dx === -1) return '西';
  if (dy === 1) return '南';
  if (dy === -1) return '北';
  return '原地';
}
