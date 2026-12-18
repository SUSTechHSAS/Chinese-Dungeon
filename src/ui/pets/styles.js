/** Presentation-only tokens for the pet management view. */
export const petManagementStyles = Object.freeze({
  fadeTransform: 'translate(-50%, -50%) scale(0.9)',
  fadeOpacity: 0,
  buttonRow: Object.freeze({ display: 'flex', gap: '10px' }),
  statusTextStyle: 'text-align: center; margin-top: 10px;',
  progressWidth(value, maximum, cap = Infinity) {
    const ratio = maximum === 0 ? 0 : (value / maximum) * 100;
    return `${Math.min(cap, Math.max(0, ratio))}%`;
  },
  accessoryColumns(count) {
    return `repeat(${count}, 1fr)`;
  },
});

export function applyPetManagementStyle(element, styles) {
  Object.assign(element.style, styles);
  return element;
}
