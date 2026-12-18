export const SESSION_PROGRESS_PHASES = Object.freeze([
  'preparing-room',
  'joining',
  'restoring',
  'choosing-profession',
]);

/** Connection control data; never enables gameplay or acknowledges an action. */
export function isSessionProgress(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const fields = ['protocol', 'connectionId', 'phase'];
  if (Reflect.ownKeys(value).length !== fields.length) return false;
  if (!fields.every((field) => Object.hasOwn(Object.getOwnPropertyDescriptor(value, field) ?? {}, 'value')))
    return false;
  return (
    value.protocol === 2 &&
    typeof value.connectionId === 'string' &&
    value.connectionId.length > 0 &&
    value.connectionId.length <= 256 &&
    SESSION_PROGRESS_PHASES.includes(value.phase)
  );
}
