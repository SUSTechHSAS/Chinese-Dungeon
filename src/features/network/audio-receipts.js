export const AUDIO_FEEDBACK_CAPABILITY = 'audio-feedback-v1';
export const AUDIO_FEEDBACK_LIMITS = Object.freeze({ events: 64, owner: 512 });

// These are the original content/audio registrations, not invented action/health-diff sounds.
export const AUDIO_FEEDBACK_NAMES = Object.freeze([
  'UI点击',
  '玩家移动',
  '玩家受伤',
  '玩家死亡',
  '攻击挥空',
  '攻击命中',
  '怪物受伤',
  '收集物品',
  '使用物品',
  '装备物品',
  '打开背包',
  '关闭背包',
  '下楼',
  '成功',
  '失败',
  '解锁',
  '传送',
]);
const names = new Set(AUDIO_FEEDBACK_NAMES);
const journals = new WeakMap();
const counter = (value) => Number.isSafeInteger(value) && value >= 0;
const positive = (value) => counter(value) && value > 0;
const fields = ['version', 'owner', 'floor', 'generation', 'sequence', 'events'];
const eventFields = ['sequence', 'name'];

export const isAudioFeedbackName = (value) => typeof value === 'string' && names.has(value);

function plainRecord(value, keys) {
  if (!value || typeof value !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(value)))
    return null;
  const actual = Reflect.ownKeys(value);
  if (actual.length !== keys.length || actual.some((key) => !keys.includes(key))) return null;
  const result = {};
  for (const key of keys) {
    const field = Object.getOwnPropertyDescriptor(value, key);
    if (!field?.enumerable || !Object.hasOwn(field, 'value')) return null;
    result[key] = field.value;
  }
  return result;
}

/** Private, bounded inert names only; no audio URLs, executable callbacks or item graphs. */
export function isAudioFeedback(value) {
  const record = plainRecord(value, fields);
  if (
    !record ||
    record.version !== 1 ||
    typeof record.owner !== 'string' ||
    record.owner.length < 1 ||
    record.owner.length > AUDIO_FEEDBACK_LIMITS.owner ||
    !counter(record.floor) ||
    !positive(record.generation) ||
    !counter(record.sequence) ||
    !Array.isArray(record.events) ||
    record.events.length > AUDIO_FEEDBACK_LIMITS.events ||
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
      !isAudioFeedbackName(event.name)
    )
      return false;
    previous = event.sequence;
  }
  return true;
}

export const sameAudioScope = (left, right) =>
  left &&
  ['world', 'dungeon', 'size', 'floor', 'mode', 'epoch', 'owner', 'attributes'].every(
    (key) => left[key] === right[key],
  );

function journalFor(runtime, actor, scope) {
  let state = journals.get(runtime);
  if (!state) journals.set(runtime, (state = { actors: new WeakMap(), generation: 0 }));
  let journal = state.actors.get(actor);
  if (!sameAudioScope(journal, scope)) {
    if (!Number.isSafeInteger(state.generation + 1)) return null;
    journal = { ...scope, generation: ++state.generation, sequence: 0, events: [] };
    state.actors.set(actor, journal);
  }
  return journal;
}

function feedback(journal, events = journal.events, sequence = journal.sequence) {
  return Object.freeze({
    version: 1,
    owner: journal.owner,
    floor: journal.floor,
    generation: journal.generation,
    sequence,
    events: Object.freeze(events.slice()),
  });
}

/** The caller records one actual original sound callback, including a rejected collection. */
export function recordAudioReceipt(runtime, actor, scope, name) {
  if (!isAudioFeedbackName(name)) return null;
  const journal = journalFor(runtime, actor, scope);
  if (!journal || !Number.isSafeInteger(journal.sequence + 1)) return null;
  const event = Object.freeze({ sequence: journal.sequence + 1, name });
  if (!isAudioFeedback(feedback(journal, [event], event.sequence))) return null;
  journal.sequence = event.sequence;
  journal.events.push(event);
  if (journal.events.length > AUDIO_FEEDBACK_LIMITS.events) journal.events.shift();
  return event;
}

/** Audio receipts are private presentation journals, never ordinary saves or checkpoints. */
export function captureAudioReceipts(runtime, actor, scope) {
  const journal = journalFor(runtime, actor, scope);
  return journal ? feedback(journal) : null;
}

export function forgetAudioReceipts(runtime) {
  journals.delete(runtime);
}
