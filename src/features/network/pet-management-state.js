/** Compact views reference the already committed private item graph, never native authority. */
export const PET_MANAGEMENT_CAPABILITY = 'pet-management-v2';
export const petManagementWireLimits = Object.freeze({ maxNodes: 2048, maxDepth: 8, maxBytes: 262144 });
export const petManagementReceiptLimits = Object.freeze({ maxNodes: 32, maxDepth: 4, maxBytes: 4096 });

const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const id = (value) => typeof value === 'string' && value.length > 0 && value.length <= 256;
const number = (value) => Number.isFinite(value) && value >= 0;
const keys = (value, allowed) =>
  object(value) &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null) &&
  Reflect.ownKeys(value).every((key) => {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    return (
      typeof key === 'string' &&
      allowed.includes(key) &&
      descriptor &&
      Object.hasOwn(descriptor, 'value') &&
      descriptor.enumerable
    );
  });

export function isPetManagementReceipt(value) {
  return (
    keys(value, ['type', 'viewVersion', 'sessionId', 'id', 'closed']) &&
    value.type === 'pet' &&
    value.viewVersion === 2 &&
    id(value.sessionId) &&
    id(value.id) &&
    (value.closed === undefined || value.closed === true)
  );
}

/** The original recipient has fixed capacities. A legacy Host must refuse an unrepresentable
 * management session BEFORE acquiring its movement lock, rather than silently dropping the UI.
 */
export function isLegacyPetManagementView(value) {
  const slot = (entry) => typeof entry === 'string' && /^(武器|防具|饰品[1-9][0-9]?)$/.test(entry);
  return (
    keys(value, [
      'type',
      'sessionId',
      'id',
      'title',
      'deployed',
      'dormant',
      'health',
      'maximumHealth',
      'level',
      'experience',
      'requiredExperience',
      'upgradeGold',
      'slots',
      'equipment',
      'skills',
    ]) &&
    value.type === 'pet' &&
    id(value.sessionId) &&
    id(value.id) &&
    id(value.title) &&
    typeof value.deployed === 'boolean' &&
    typeof value.dormant === 'boolean' &&
    ['health', 'maximumHealth', 'level', 'experience', 'requiredExperience', 'upgradeGold'].every((key) =>
      number(value[key]),
    ) &&
    Array.isArray(value.slots) &&
    value.slots.length <= 32 &&
    value.slots.every(
      (entry) =>
        keys(entry, ['slot', 'id', 'name']) &&
        slot(entry.slot) &&
        (entry.id === null ? entry.name === null : id(entry.id) && id(entry.name)),
    ) &&
    new Set(value.slots.map((entry) => entry.slot)).size === value.slots.length &&
    Array.isArray(value.equipment) &&
    value.equipment.length <= 64 &&
    value.equipment.every(
      (entry) =>
        keys(entry, ['id', 'name', 'type']) &&
        id(entry.id) &&
        id(entry.name) &&
        ['武器', '防具', '饰品'].includes(entry.type),
    ) &&
    Array.isArray(value.skills) &&
    value.skills.length <= 32 &&
    value.skills.every((entry) => keys(entry, ['name', 'level']) && id(entry.name) && number(entry.level))
  );
}

/** Validate raw server envelopes without invoking accessor properties or admitting extra fields. */
export function isPetManagementMessage(value) {
  if (!object(value)) return false;
  const data = Object.create(null);
  for (const key of Reflect.ownKeys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !Object.hasOwn(descriptor, 'value') || !descriptor.enumerable) return false;
    if (key === 'protocol') {
      if (descriptor.value !== 2) return false;
    } else if (key === 'rev' || key === 'ackSeq') {
      if (!Number.isSafeInteger(descriptor.value) || descriptor.value < 0) return false;
    } else Object.defineProperty(data, key, descriptor);
  }
  if (data.viewVersion !== undefined) return isPetManagementReceipt(data);
  if (data.closed === true)
    return (
      keys(data, ['type', 'sessionId', 'id', 'closed']) &&
      data.type === 'pet' &&
      id(data.sessionId) &&
      id(data.id)
    );
  return isLegacyPetManagementView(data);
}
