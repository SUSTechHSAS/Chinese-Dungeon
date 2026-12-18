const counter = (value) => Number.isSafeInteger(value) && value >= 1;
const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = (value, length = 256) => typeof value === 'string' && value.length > 0 && value.length <= length;
const fields = (value, allowed) => Object.keys(value).every((key) => allowed.includes(key));

export const MAX_TRADE_ITEMS = 20;
export const MAX_TRADE_ENTRIES = 128;
export const MAX_TRADE_VIEW_BYTES = 65536;
export const TRADE_CLOSE_REASONS = Object.freeze([
  'settled',
  'cancelled',
  'expired',
  'stale',
  'peer-left',
  'peer-down',
  'host-closed',
  'closed',
]);

function item(value, attachment = false) {
  return (
    object(value) &&
    fields(
      value,
      attachment ? ['id', 'name', 'icon', 'count'] : ['id', 'name', 'icon', 'count', 'attachments'],
    ) &&
    text(value.id) &&
    text(value.name) &&
    text(value.icon, 128) &&
    counter(value.count) &&
    (attachment ||
      (Array.isArray(value.attachments) &&
        value.attachments.length <= 16 &&
        value.attachments.every((entry) => item(entry, true))))
  );
}

/** Only selected item summaries and current consent cross the wire, never an executable item graph. */
export function isTradeView(value) {
  if (
    !object(value) ||
    value.type !== 'trade' ||
    !text(value.offerId) ||
    !counter(value.offerRevision) ||
    !text(value.you)
  )
    return false;
  if (value.closed === true)
    return (
      fields(value, ['type', 'offerId', 'offerRevision', 'you', 'closed', 'reason']) &&
      TRADE_CLOSE_REASONS.includes(value.reason)
    );
  if (
    value.closed !== false ||
    !fields(value, ['type', 'offerId', 'offerRevision', 'you', 'closed', 'floor', 'sides']) ||
    !Number.isSafeInteger(value.floor) ||
    value.floor < 0 ||
    !Array.isArray(value.sides) ||
    value.sides.length !== 2
  )
    return false;
  const entries = [];
  for (const side of value.sides) {
    if (
      !object(side) ||
      !fields(side, ['id', 'name', 'items', 'accepted']) ||
      !text(side.id) ||
      !text(side.name) ||
      typeof side.accepted !== 'boolean' ||
      !Array.isArray(side.items) ||
      side.items.length > MAX_TRADE_ITEMS ||
      !side.items.every((entry) => item(entry))
    )
      return false;
    const ids = [];
    for (const entry of side.items) {
      ids.push(entry.id, ...entry.attachments.map((part) => part.id));
      entries.push(entry, ...entry.attachments);
    }
    if (new Set(ids).size !== ids.length) return false;
  }
  return (
    value.sides[0].id !== value.sides[1].id &&
    value.sides.some((side) => side.id === value.you) &&
    entries.length <= MAX_TRADE_ENTRIES &&
    new Set(entries.map((entry) => entry.id)).size === entries.length
  );
}

/** Session validates the stamped envelope first; handlers consume the plain view. */
export function isTradeMessage(value) {
  if (!object(value)) return false;
  const { protocol, rev, ackSeq, ...view } = value;
  if (
    (protocol !== undefined && protocol !== 2) ||
    (rev !== undefined && (!Number.isSafeInteger(rev) || rev < 0)) ||
    (ackSeq !== undefined && (!Number.isSafeInteger(ackSeq) || ackSeq < 0))
  )
    return false;
  return isTradeView(view);
}
