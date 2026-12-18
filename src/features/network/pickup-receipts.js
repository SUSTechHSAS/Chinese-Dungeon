export const PICKUP_FEEDBACK_CAPABILITY = 'pickup-feedback-v1';
export const PICKUP_FEEDBACK_LIMITS = Object.freeze({ events: 64, glyph: 128, id: 256, actor: 512 });

const journals = new WeakMap();
const counter = (value) => Number.isSafeInteger(value) && value >= 0;
const positive = (value) => counter(value) && value > 0;
const text = (value, maximum) => typeof value === 'string' && value.length > 0 && value.length <= maximum;
const color = (value) => typeof value === 'string' && /^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(value);
const fields = ['version', 'actorId', 'floor', 'generation', 'sequence', 'events'];
const eventFields = ['sequence', 'id', 'x', 'y', 'glyph', 'color', 'quantity'];

function plainRecord(value, names) {
  if (!value || typeof value !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(value)))
    return null;
  const keys = Reflect.ownKeys(value);
  if (keys.length !== names.length || keys.some((key) => !names.includes(key))) return null;
  const record = {};
  for (const key of names) {
    const field = Object.getOwnPropertyDescriptor(value, key);
    if (!field?.enumerable || !Object.hasOwn(field, 'value')) return null;
    record[key] = field.value;
  }
  return record;
}

/** Bounded inert metadata. Neither item graphs nor executable callbacks are part of this DTO. */
export function isPickupFeedback(value) {
  const record = plainRecord(value, fields);
  if (
    !record ||
    record.version !== 1 ||
    !text(record.actorId, PICKUP_FEEDBACK_LIMITS.actor) ||
    !counter(record.floor) ||
    !positive(record.generation) ||
    !counter(record.sequence) ||
    !Array.isArray(record.events) ||
    record.events.length > PICKUP_FEEDBACK_LIMITS.events ||
    Reflect.ownKeys(record.events).length !== record.events.length + 1
  )
    return false;
  let previous = 0;
  for (let index = 0; index < record.events.length; index++) {
    const field = Object.getOwnPropertyDescriptor(record.events, String(index));
    const event = field && Object.hasOwn(field, 'value') && plainRecord(field.value, eventFields);
    if (
      !event ||
      !positive(event.sequence) ||
      event.sequence <= previous ||
      event.sequence > record.sequence ||
      !text(event.id, PICKUP_FEEDBACK_LIMITS.id) ||
      !event.id.startsWith('Symbol(') ||
      !event.id.endsWith(')') ||
      !counter(event.x) ||
      !counter(event.y) ||
      event.x >= 512 ||
      event.y >= 512 ||
      !text(event.glyph, PICKUP_FEEDBACK_LIMITS.glyph) ||
      !color(event.color) ||
      !positive(event.quantity)
    )
      return false;
    previous = event.sequence;
  }
  return true;
}

const sameScope = (left, right) =>
  left &&
  ['world', 'dungeon', 'size', 'floor', 'mode', 'epoch', 'actorId'].every((key) => left[key] === right[key]);

function journalFor(owner, actor, scope) {
  let state = journals.get(owner);
  if (!state) journals.set(owner, (state = { actors: new WeakMap(), generation: 0 }));
  let journal = state.actors.get(actor);
  if (!sameScope(journal, scope)) {
    if (!Number.isSafeInteger(state.generation + 1)) return null;
    journal = { ...scope, generation: ++state.generation, sequence: 0, events: [] };
    state.actors.set(actor, journal);
  }
  return journal;
}

function feedback(journal, events = journal.events, sequence = journal.sequence) {
  return Object.freeze({
    version: 1,
    actorId: journal.actorId,
    floor: journal.floor,
    generation: journal.generation,
    sequence,
    events: Object.freeze(events.slice()),
  });
}

/** Append only after the original collection has demonstrated a real transfer to this body. */
export function recordPickupReceipt(owner, actor, scope, input) {
  const journal = journalFor(owner, actor, scope);
  if (!journal || !Number.isSafeInteger(journal.sequence + 1)) return null;
  const event = Object.freeze({ ...input, sequence: journal.sequence + 1 });
  if (!isPickupFeedback(feedback(journal, [event], event.sequence))) return null;
  journal.sequence = event.sequence;
  journal.events.push(event);
  if (journal.events.length > PICKUP_FEEDBACK_LIMITS.events) journal.events.shift();
  return event;
}

/** Private projection only; this journal is not a checkpoint or ordinary save root. */
export function capturePickupReceipts(owner, actor, scope) {
  const journal = journalFor(owner, actor, scope);
  return journal ? feedback(journal) : null;
}

export function forgetPickupReceipts(owner) {
  journals.delete(owner);
}
