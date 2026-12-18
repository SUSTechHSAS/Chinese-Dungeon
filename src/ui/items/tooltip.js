/** Weapons and armor insert their stats at the same ordered tooltip boundary. */
export function insertEquipmentStats(lines, stats, getName) {
  let index = lines.findIndex((line) => line.startsWith('品质：'));
  if (index === -1) index = lines.findIndex((line) => line.startsWith('类型：'));
  if (index === -1) index = lines.findIndex((line) => line.startsWith(getName()));
  if (index !== -1) lines.splice(index + 1, 0, ...stats);
  else lines.unshift(...stats);
  return lines.filter(Boolean).join('\n');
}

/** Weapon-specific effects follow the description, or precede the enhancement section. */
export function insertWeaponEffects(lines, effects) {
  const description = lines.findIndex((line) => line.startsWith('效果描述：'));
  let index =
    description !== -1 ? description + 1 : lines.findIndex((line) => line.startsWith('--- 强化效果 ---'));
  if (index === -1) index = lines.length;
  lines.splice(index, 0, ...effects);
  return lines.filter(Boolean).join('\n');
}
