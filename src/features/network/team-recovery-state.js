const confirmFields = Object.freeze(['sessionId', 'proposalRevision', 'accept']);
const activeFields = Object.freeze([
  'type',
  'sessionId',
  'proposalRevision',
  'floor',
  'you',
  'accepted',
  'required',
  'remaining',
  'canRespawn',
  'message',
]);
const closedFields = Object.freeze(['type', 'sessionId', 'proposalRevision', 'closed']);
const positive = (value) => Number.isSafeInteger(value) && value >= 1;
const counter = (value) => Number.isSafeInteger(value) && value >= 0;
const id = (value) => typeof value === 'string' && value.length > 0 && value.length <= 256;

export const MAX_TEAM_RECOVERY_VIEW_BYTES = 32 * 1024;

export function isTeamRecoveryType(value) {
  return value === 'teamRecovery' || value === 'teamRestart';
}

// Losing the last undecided voter does not itself authorize the Host to commit.
export function canReconfirmRecovery(view) {
  return view.canRespawn && view.accepted && view.remaining === 0;
}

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

/** A downed client's recovery intent names this exact proposal; it never performs a respawn. */
export function isTeamRecoveryConfirmData(value) {
  try {
    return (
      fields(value, confirmFields) &&
      id(value.sessionId) &&
      positive(value.proposalRevision) &&
      typeof value.accept === 'boolean'
    );
  } catch {
    return false;
  }
}

/** Raw private UI only. Transport protocol/rev/ackSeq stamps must be removed by the envelope check. */
export function isTeamRecoveryView(value) {
  try {
    if (value === null || typeof value !== 'object') return false;
    const closing = Object.hasOwn(value, 'closed');
    if (
      !fields(value, closing ? closedFields : activeFields) ||
      !isTeamRecoveryType(value.type) ||
      !id(value.sessionId) ||
      !positive(value.proposalRevision)
    )
      return false;
    if (closing) return value.closed === true;
    if (
      !counter(value.floor) ||
      !id(value.you) ||
      typeof value.accepted !== 'boolean' ||
      !positive(value.required) ||
      value.required > 64 ||
      !counter(value.remaining) ||
      value.remaining > value.required ||
      typeof value.canRespawn !== 'boolean' ||
      typeof value.message !== 'string' ||
      value.message.length > 8192
    )
      return false;
    if (
      (value.accepted && value.remaining === value.required) ||
      (!value.canRespawn && (value.accepted || value.remaining !== value.required))
    )
      return false;
    // Count encoded JSON, including escaping, rather than trusting a character-only limit.
    return new TextEncoder().encode(JSON.stringify(value)).byteLength <= MAX_TEAM_RECOVERY_VIEW_BYTES;
  } catch {
    return false;
  }
}
