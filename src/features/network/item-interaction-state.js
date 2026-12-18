/** Receiver-private quotes on the existing openUI envelope, not native execution records. */
export const ITEM_INTERACTION_TYPES = Object.freeze([
  'scroll',
  'shop',
  'reforge',
  'warpGate',
  'wishingWell',
  'cleansingStone',
  'shrine',
  'altar',
  'challengeStone',
]);
export const itemInteractionWireLimits = Object.freeze({
  maxNodes: 65536,
  maxDepth: 8,
  maxBytes: 4 * 1024 * 1024,
});

const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const id = (value) => typeof value === 'string' && value.length > 0 && value.length <= 256;
const label = (value) => typeof value === 'string' && value.length > 0;
const counter = (value) => Number.isSafeInteger(value) && value >= 0;
const positive = (value) => counter(value) && value > 0;
const finite = (value) => Number.isFinite(value) && value >= 0;
const envelope = ['protocol', 'rev', 'ackSeq'];
const keys = (value, allowed) => object(value) && Object.keys(value).every((key) => allowed.includes(key));
const unique = (values) => new Set(values).size === values.length;

/** Check the whole own-data tree before reading fields. No getters, coercion or native aliases. */
function boundedTree(value) {
  let nodes = 0,
    bytes = 0;
  const ancestors = new Set();
  function visit(data, depth) {
    if (++nodes > itemInteractionWireLimits.maxNodes || depth > itemInteractionWireLimits.maxDepth)
      return false;
    if (data === null || typeof data === 'boolean') return true;
    if (typeof data === 'number') return Number.isFinite(data);
    if (typeof data === 'string') {
      bytes += data.length * 2;
      return bytes <= itemInteractionWireLimits.maxBytes;
    }
    if (typeof data !== 'object' || ancestors.has(data)) return false;
    const array = Array.isArray(data),
      prototype = Object.getPrototypeOf(data);
    if (array ? prototype !== Array.prototype : prototype !== Object.prototype && prototype !== null)
      return false;
    if (array && (!counter(data.length) || data.length > itemInteractionWireLimits.maxNodes)) return false;
    ancestors.add(data);
    try {
      let count = 0;
      for (const key of Reflect.ownKeys(data)) {
        if (array && key === 'length') continue;
        const descriptor = Object.getOwnPropertyDescriptor(data, key);
        if (
          typeof key !== 'string' ||
          ['__proto__', 'prototype', 'constructor'].includes(key) ||
          !descriptor ||
          !Object.hasOwn(descriptor, 'value') ||
          !descriptor.enumerable ||
          (array && (!/^(0|[1-9]\d*)$/.test(key) || Number(key) >= data.length))
        )
          return false;
        bytes += key.length * 2;
        if (bytes > itemInteractionWireLimits.maxBytes || !visit(descriptor.value, depth + 1)) return false;
        count++;
      }
      return !array || count === data.length;
    } finally {
      ancestors.delete(data);
    }
  }
  try {
    return visit(value, 0);
  } catch {
    return false;
  }
}

function validView(value) {
  if (
    !object(value) ||
    !ITEM_INTERACTION_TYPES.includes(value.type) ||
    !id(value.sessionId) ||
    (value.protocol !== undefined && value.protocol !== 2) ||
    (value.rev !== undefined && !counter(value.rev)) ||
    (value.ackSeq !== undefined && !counter(value.ackSeq))
  )
    return false;
  if (value.closed === true)
    return (
      keys(value, ['type', 'sessionId', 'id', 'closed', ...envelope]) &&
      (value.id === undefined || id(value.id))
    );
  if (!id(value.id) || !label(value.title)) return false;
  if (value.type === 'scroll') {
    return (
      keys(value, [
        'type',
        'kind',
        'sessionId',
        'id',
        'title',
        'choices',
        'selectedChoice',
        'equipment',
        ...envelope,
      ]) &&
      ['enchant', 'master'].includes(value.kind) &&
      Array.isArray(value.choices) &&
      value.choices.length > 0 &&
      value.choices.length <= 3 &&
      value.choices.every(
        (choice, index) => keys(choice, ['index', 'name']) && choice.index === index && label(choice.name),
      ) &&
      (value.selectedChoice == null ||
        (counter(value.selectedChoice) && value.selectedChoice < value.choices.length)) &&
      Array.isArray(value.equipment) &&
      value.equipment.length <= 4096 &&
      value.equipment.every(
        (item) =>
          keys(item, ['id', 'name', 'type']) &&
          id(item.id) &&
          label(item.name) &&
          ['武器', '防御装备'].includes(item.type),
      ) &&
      unique(value.equipment.map((item) => item.id))
    );
  }
  if (
    ['warpGate', 'wishingWell', 'cleansingStone', 'shrine', 'altar', 'challengeStone'].includes(value.type)
  ) {
    const common = ['type', 'sessionId', 'id', 'floor', 'x', 'y', 'title', 'message'];
    if (!Number.isSafeInteger(value.floor) || !counter(value.x) || !counter(value.y) || !label(value.message))
      return false;
    if (value.type === 'challengeStone')
      return (
        keys(value, [...common, 'phase', 'stepRevision', 'wave', ...envelope]) &&
        ['confirm', 'active', 'result'].includes(value.phase) &&
        counter(value.stepRevision) &&
        counter(value.wave)
      );
    if (value.type === 'wishingWell') {
      return (
        keys(value, [...common, 'items', ...envelope]) &&
        Array.isArray(value.items) &&
        value.items.length > 0 &&
        value.items.length <= 4096 &&
        value.items.every(
          (item) =>
            keys(item, ['itemId', 'name', 'icon']) &&
            id(item.itemId) &&
            label(item.name) &&
            typeof item.icon === 'string' &&
            item.icon.length <= 64,
        ) &&
        unique(value.items.map((item) => item.itemId))
      );
    }
    if (value.type === 'altar')
      return (
        keys(value, [...common, 'condition', ...envelope]) &&
        ['献祭生命', '物品献祭', '能量灌注'].includes(value.condition)
      );
    return keys(value, [...common, ...envelope]);
  }
  if (
    !Number.isSafeInteger(value.floor) ||
    !counter(value.balance) ||
    !Array.isArray(value.offers) ||
    value.offers.length > 4096 ||
    !unique(value.offers.map((offer) => offer?.offerId))
  )
    return false;
  const quoted = (offer) =>
    id(offer.offerId) &&
    id(offer.itemId) &&
    label(offer.name) &&
    typeof offer.icon === 'string' &&
    offer.icon.length <= 64 &&
    positive(offer.price);
  if (value.type === 'shop') {
    return (
      keys(value, [
        'type',
        'sessionId',
        'id',
        'kind',
        'floor',
        'x',
        'y',
        'title',
        'balance',
        'remaining',
        'offers',
        ...envelope,
      ]) &&
      ['buy', 'sell'].includes(value.kind) &&
      counter(value.x) &&
      counter(value.y) &&
      counter(value.remaining) &&
      value.offers.every(
        (offer) =>
          keys(offer, ['offerId', 'itemId', 'name', 'icon', 'quantity', 'price']) &&
          quoted(offer) &&
          positive(offer.quantity),
      )
    );
  }
  return (
    keys(value, [
      'type',
      'sessionId',
      'id',
      'title',
      'floor',
      'location',
      'x',
      'y',
      'balance',
      'remaining',
      'maximumUses',
      'offers',
      ...envelope,
    ]) &&
    ['world', 'inventory'].includes(value.location) &&
    (value.location === 'world'
      ? counter(value.x) && counter(value.y)
      : value.x === undefined && value.y === undefined) &&
    positive(value.remaining) &&
    positive(value.maximumUses) &&
    value.remaining <= value.maximumUses &&
    value.offers.every(
      (offer) =>
        keys(offer, ['offerId', 'itemId', 'name', 'icon', 'durability', 'maximum', 'price']) &&
        quoted(offer) &&
        finite(offer.durability) &&
        Number.isFinite(offer.maximum) &&
        offer.maximum > offer.durability,
    ) &&
    unique(value.offers.map((offer) => offer.itemId))
  );
}

/** Labels inherit the bounded DTO budget; opaque IDs keep their existing 256-unit bound. */
export function isItemInteractionView(value) {
  return boundedTree(value) && validView(value);
}

/** The same strict intent is shared by native Host validation and the challenge receipt adapter. */
export function isChallengeStoneConfirmData(value) {
  return (
    boundedTree(value) &&
    keys(value, ['sessionId', 'stepRevision', 'accept']) &&
    Object.keys(value).length === 3 &&
    id(value.sessionId) &&
    counter(value.stepRevision) &&
    typeof value.accept === 'boolean'
  );
}

export function isItemInteractionList(value) {
  return (
    Array.isArray(value) &&
    value.length <= ITEM_INTERACTION_TYPES.length &&
    boundedTree(value) &&
    value.every((view) => validView(view) && view.closed !== true) &&
    unique(value.map((view) => view.type))
  );
}
