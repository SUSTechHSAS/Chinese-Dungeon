export function formatMysteryPotionTooltip(getBaseTooltip) {
  return getBaseTooltip()
    .split('\n')
    .filter((line) => !line.includes('效果类型:') && !line.includes('强度:'))
    .join('\n');
}
