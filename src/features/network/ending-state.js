const confirmFields = Object.freeze(['id', 'revision', 'accept']);
const viewFields = Object.freeze([
  'type',
  'version',
  'id',
  'revision',
  'kind',
  'floor',
  'active',
  'canContinue',
  'consent',
  'remaining',
  'participants',
  'statistics',
  'rating',
  'voucher',
  'continuedFloor',
]);
const defeatViewFields = Object.freeze([...viewFields, 'reason']);
const statisticsFields = Object.freeze([
  'elapsedSeconds',
  'kills',
  'turns',
  'gold',
  'damageTaken',
  'deathCount',
  'floor',
]);
const ratingFields = Object.freeze(['grade', 'title', 'colorClass', 'comment']);
const participantFields = Object.freeze(['id', 'accepted', 'available']);
const counter = (value) => Number.isSafeInteger(value) && value >= 0;
const floor = (value) => counter(value) && value <= 256;
const text = (value, limit) => typeof value === 'string' && value.length <= limit;
const id = (value) => text(value, 256) && value.length > 0;

export const MAX_ENDING_VIEW_BYTES = 65536;
export const ENDING_DEFEAT_CAPABILITY = 'ending-defeat-v1';

function fields(value, expected) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return false;
  const keys = Reflect.ownKeys(value);
  return (
    keys.length === expected.length &&
    keys.every((key) => expected.includes(key)) &&
    expected.every((key) => {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      return descriptor && Object.hasOwn(descriptor, 'value') && descriptor.enumerable;
    })
  );
}

function participants(value) {
  if (
    !Array.isArray(value) ||
    Object.getPrototypeOf(value) !== Array.prototype ||
    value.length > 64 ||
    Reflect.ownKeys(value).length !== value.length + 1
  )
    return false;
  const seen = new Set();
  for (let index = 0; index < value.length; index++) {
    const descriptor = Object.getOwnPropertyDescriptor(value, String(index)),
      entry = descriptor?.value;
    if (
      !descriptor?.enumerable ||
      !Object.hasOwn(descriptor, 'value') ||
      !fields(entry, participantFields) ||
      !id(entry.id) ||
      typeof entry.accepted !== 'boolean' ||
      typeof entry.available !== 'boolean' ||
      seen.has(entry.id)
    )
      return false;
    seen.add(entry.id);
  }
  return true;
}

function rating(value) {
  return (
    fields(value, ratingFields) &&
    text(value.grade, 64) &&
    text(value.title, 1024) &&
    text(value.colorClass, 256) &&
    text(value.comment, 8192)
  );
}

/** The client submits an exact receipt revision; no floor, reward or statistics are accepted. */
export function isEndingConfirmData(value) {
  try {
    return (
      fields(value, confirmFields) &&
      id(value.id) &&
      counter(value.revision) &&
      typeof value.accept === 'boolean'
    );
  } catch {
    return false;
  }
}

/** A private, frozen host result. Null/absence is handled by the enclosing self-state schema. */
export function isEndingView(value) {
  try {
    const defeat = fields(value, defeatViewFields);
    if (
      (!defeat && !fields(value, viewFields)) ||
      value.type !== 'ending' ||
      (defeat
        ? value.version !== 2 || value.kind !== 'hardcoreDefeat'
        : value.version !== 1 || !['trophy', 'flag'].includes(value.kind)) ||
      !id(value.id) ||
      !counter(value.revision) ||
      !floor(value.floor) ||
      typeof value.active !== 'boolean' ||
      typeof value.canContinue !== 'boolean' ||
      typeof value.consent !== 'boolean' ||
      !counter(value.remaining) ||
      value.remaining > 64 ||
      !participants(value.participants) ||
      !fields(value.statistics, statisticsFields) ||
      !['elapsedSeconds', 'kills', 'turns', 'deathCount'].every((key) => counter(value.statistics[key])) ||
      !Number.isFinite(value.statistics.gold) ||
      value.statistics.gold < 0 ||
      !Number.isFinite(value.statistics.damageTaken) ||
      value.statistics.damageTaken < 0 ||
      !floor(value.statistics.floor)
    )
      return false;
    if (defeat) {
      if (
        value.active !== true ||
        value.statistics.floor !== value.floor ||
        value.participants.length === 0 ||
        !text(value.reason, 8192) ||
        value.reason.length === 0 ||
        value.canContinue !== false ||
        value.consent !== false ||
        value.continuedFloor !== null ||
        value.participants.some((member) => member.accepted !== false) ||
        value.remaining !== value.participants.length
      )
        return false;
      // The original hardcore presentation keeps its rated result on the fifteenth floor only.
      if (value.floor !== 15) {
        if (value.rating !== null || value.voucher !== null) return false;
      } else if (!rating(value.rating) || !(value.voucher === null || text(value.voucher, 256))) return false;
    } else if (
      !rating(value.rating) ||
      !(value.voucher === null || text(value.voucher, 256)) ||
      !(value.continuedFloor === null || value.continuedFloor === 16) ||
      (value.canContinue && (value.kind !== 'trophy' || value.floor !== 15 || !value.active))
    )
      return false;
    // Bound the actual UTF-8 JSON, including escaped control characters and participant IDs.
    return new TextEncoder().encode(JSON.stringify(value)).byteLength <= MAX_ENDING_VIEW_BYTES;
  } catch {
    return false;
  }
}
