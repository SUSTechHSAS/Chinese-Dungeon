/** Flatten the live world item-pool categories without applying NPC-specific filters. */
export function flattenItemPool(itemPool) {
  return Object.values(itemPool).flat();
}
