/** Merge enchantment records for equipment fusion; this is not Buff accumulation. */
export function mergeEnchantments(first, second) {
  const merged = new Map();

  function addOrUpdate(enchant) {
    const existing = merged.get(enchant.种类);
    if (existing) {
      if (enchant.等级 > existing.等级) merged.set(enchant.种类, { ...enchant });
    } else merged.set(enchant.种类, { ...enchant });
  }

  (first || []).forEach(addOrUpdate);
  (second || []).forEach(addOrUpdate);
  return Array.from(merged.values());
}
