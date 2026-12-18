/**
 * features/bestiary/partition
 * The exhibit-room layout vocabulary shared by partition selection and floor generation.
 * Both statements describe the same five-cell rooms on the same stride; keeping one copy
 * prevents the selector from promising a capacity the generator does not step by.
 */
export const bestiaryRoomSize = 5;
export const bestiaryRoomSpacing = -1;
export const bestiaryRoomStride = bestiaryRoomSize + bestiaryRoomSpacing;
export const bestiaryCorridorWidth = 3;
export const bestiaryCorridorStart = 5;

/** Entries past the end of the catalog produce empty partitions instead of an error. */
export function bestiaryPartitionRange(partitionIndex, entriesPerPartition, totalEntries) {
  const start = partitionIndex * entriesPerPartition;
  return { start, end: Math.min(start + entriesPerPartition, totalEntries) };
}

/** Selection and generation both size the catalog in partitions of this many entries. */
export function bestiaryPartitionCount(totalEntries, entriesPerPartition) {
  return Math.ceil(totalEntries / entriesPerPartition);
}

/** Selection derives the per-partition capacity from the map width before generating anything. */
export function planBestiaryPartitions(totalEntries, dungeonSize) {
  const usableWidth = dungeonSize - 10;
  const roomsPerSide = Math.floor(usableWidth / bestiaryRoomStride);
  const entriesPerPartition = Math.max(1, roomsPerSide);
  return { entriesPerPartition, partitionCount: bestiaryPartitionCount(totalEntries, entriesPerPartition) };
}
