import { cloneHostData } from '../features/network/host-state-data.js';

const limits = Object.freeze({ maxNodes: 65536, maxDepth: 8, maxBytes: 4 * 1024 * 1024 });
const counter = (value) => Number.isSafeInteger(value) && value >= 0;
const text = (value) => typeof value === 'string' && value.length > 0 && value.length <= 256;
const shape = (value, keys) =>
  value !== null &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  Object.keys(value).length === keys.length &&
  keys.every((key) => Object.hasOwn(value, key));
const check = (value, message) => {
  if (!value)
    throw Object.assign(new TypeError('Host checkpoint: pet management ' + message), {
      code: 'CHECKPOINT_PET_MANAGEMENT_DATA',
    });
};

/** Inert authority identities only. Native pets, frames, locks and providers are resolved later. */
export function readPetManagementCheckpoint(saved) {
  let data;
  try {
    data = cloneHostData(saved, limits);
  } catch {
    check(false, 'is not a bounded plain-data tree');
  }
  check(
    shape(data, ['version', 'birth', 'sequence', 'records']) &&
      data.version === 1 &&
      typeof data.birth === 'string' &&
      /^[0-9a-f]{32}$/.test(data.birth) &&
      counter(data.sequence) &&
      Array.isArray(data.records) &&
      data.records.length <= 4096,
    'allocator or session table is invalid',
  );
  const actors = new Set(),
    pets = new Set(),
    numbers = new Set();
  for (const record of data.records) {
    check(
      shape(record, ['actorId', 'petId', 'number', 'sessionId', 'floor', 'source', 'open', 'locked']) &&
        text(record.actorId) &&
        record.actorId.trim().length > 0 &&
        text(record.petId) &&
        counter(record.number) &&
        record.number > 0 &&
        record.number <= data.sequence &&
        text(record.sessionId) &&
        record.sessionId === `pet:${data.birth}:${record.number.toString(36)}` &&
        Number.isSafeInteger(record.floor) &&
        ['carried', 'deployed'].includes(record.source) &&
        record.open === true &&
        record.locked === true &&
        !actors.has(record.actorId) &&
        !pets.has(record.petId) &&
        !numbers.has(record.number),
      'open session identity or lock is invalid',
    );
    actors.add(record.actorId);
    pets.add(record.petId);
    numbers.add(record.number);
  }
  return data;
}
