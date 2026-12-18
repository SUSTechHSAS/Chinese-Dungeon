/** Keep fractional wear while discarding floating point noise, including in older saves. */
export function roundDurability(value) {
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value)))
    value = Number(value);
  if (!Number.isFinite(value) || Number.isInteger(value)) return value;
  return Math.round((value + Number.EPSILON * Math.abs(value)) * 100) / 100;
}
