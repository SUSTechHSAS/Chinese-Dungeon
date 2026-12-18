export const COMPACT_MONSTERS_CAPABILITY = 'compact-monsters-v1';

/** Null means the record at this index in the preceding committed revision. */
export function resolveCompactMonsterSlots(slots, previous) {
  if (!slots.includes(null)) return slots;
  return slots.map((record, index) => {
    if (record !== null) return record;
    const retained = previous?.[index];
    if (!retained) throw new TypeError('Missing previous monster record for world delta');
    return retained;
  });
}
