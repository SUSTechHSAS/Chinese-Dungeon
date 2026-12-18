/** Small, inert connection-refusal control data; never includes a bearer or world state. */
export const SESSION_ERROR_CODES = Object.freeze([
  'INVALID_SESSION',
  'SESSION_EXPIRED',
  'SESSION_IN_USE',
  'SESSION_PENDING',
  'SESSION_GONE',
  'SESSION_LIMIT',
  'RESUME_RATE_LIMITED',
  'INVALID_PLAYER_NAME',
  'CAPABILITY_REQUIRED',
  'SERVER_CLOSED',
  'ROOM_CLOSED',
  'ROOM_FULL',
  'NATIVE_RUNTIME_ERROR',
  'NATIVE_WORKER_STARTUP_TIMEOUT',
  'NATIVE_WORKER_STARTUP_FAILED',
  'NATIVE_WORKER_RPC_TIMEOUT',
]);

export function readSessionError(value) {
  try {
    if (!value || typeof value !== 'object') return null;
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) return null;
    const keys = Reflect.ownKeys(value);
    if (keys.length !== 3 || !keys.every((key) => ['protocol', 'code', 'connectionId'].includes(key)))
      return null;
    const fields = {};
    for (const key of keys) {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!descriptor?.enumerable || !Object.hasOwn(descriptor, 'value')) return null;
      fields[key] = descriptor.value;
    }
    if (
      fields.protocol !== 2 ||
      !SESSION_ERROR_CODES.includes(fields.code) ||
      typeof fields.connectionId !== 'string' ||
      fields.connectionId.length < 1 ||
      fields.connectionId.length > 256 ||
      /[\x00-\x1f]/.test(fields.connectionId)
    )
      return null;
    return Object.freeze(fields);
  } catch {
    return null;
  }
}

export function isSessionError(value) {
  return readSessionError(value) !== null;
}
