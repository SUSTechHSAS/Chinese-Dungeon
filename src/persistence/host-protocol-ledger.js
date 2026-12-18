import { cloneHostData, hostWireBytes } from '../features/network/host-state-data.js';

export const HOST_PROTOCOL_LEDGER_FORMAT = 'chinese-dungeon-host-protocol-ledger';
export const HOST_PROTOCOL_LEDGER_VERSION = 1;
export const HOST_PROTOCOL_LEDGER_BYTES = 16 * 1024 * 1024;

const MAX_LEDGER_BYTES = 256 * 1024 * 1024;
const MAX_LEDGER_NODES = 500000;
const counter = (value) => Number.isSafeInteger(value) && value >= 0;
const plain = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const identity = (value) => typeof value === 'string' && !!value.trim() && value.length <= 256;
const failure = (code) => Object.assign(new TypeError(`Host protocol ledger: ${code}`), { code });
const check = (condition, code = 'HOST_LEDGER_INVALID') => {
  if (!condition) throw failure(code);
};
const keys = (value, names) =>
  plain(value) &&
  Object.keys(value).length === names.length &&
  names.every((name) => Object.hasOwn(value, name));

function readLimits(options) {
  check(plain(options), 'HOST_LEDGER_OPTIONS');
  const prototype = Object.getPrototypeOf(options);
  check(prototype === Object.prototype || prototype === null, 'HOST_LEDGER_OPTIONS');
  const descriptors = Object.getOwnPropertyDescriptors(options);
  check(
    Reflect.ownKeys(descriptors).every(
      (key) =>
        ['maxClients', 'maxRemembered', 'maxBytes'].includes(key) && Object.hasOwn(descriptors[key], 'value'),
    ),
    'HOST_LEDGER_OPTIONS',
  );
  const option = (name, fallback) =>
    descriptors[name]?.value === undefined ? fallback : descriptors[name].value;
  const maxClients = option('maxClients', 64);
  const maxRemembered = option('maxRemembered', 512);
  const maxBytes = option('maxBytes', HOST_PROTOCOL_LEDGER_BYTES);
  check(
    [maxClients, maxRemembered, maxBytes].every((value) => counter(value) && value > 0) &&
      maxBytes <= MAX_LEDGER_BYTES,
    'HOST_LEDGER_OPTIONS',
  );
  return { maxClients, maxRemembered, maxBytes };
}

/** Plain settled-session data only. Connections, native bodies, input intents, pending work,
 * transport tokens and previous projection/log trees never belong to this ledger.
 * Result array order is completion order, not numerical sequence order: it is the eviction FIFO.
 */
export function readHostProtocolLedger(input, options = {}) {
  const limits = readLimits(options);
  let value = input;
  if (typeof input === 'string') {
    check(input.length <= limits.maxBytes, 'HOST_LEDGER_LIMIT');
    check(new TextEncoder().encode(input).byteLength <= limits.maxBytes, 'HOST_LEDGER_LIMIT');
    try {
      value = JSON.parse(input);
    } catch {
      throw failure('HOST_LEDGER_DATA');
    }
  }
  let saved;
  try {
    saved = cloneHostData(value, {
      maxNodes: MAX_LEDGER_NODES,
      maxDepth: 8,
      maxBytes: limits.maxBytes,
    });
    check(hostWireBytes(saved) <= limits.maxBytes, 'HOST_LEDGER_LIMIT');
  } catch (error) {
    if (error?.code === 'HOST_LEDGER_LIMIT') throw error;
    throw failure(error instanceof RangeError ? 'HOST_LEDGER_LIMIT' : 'HOST_LEDGER_DATA');
  }
  check(
    keys(saved, ['format', 'version', 'revision', 'actors']) &&
      saved.format === HOST_PROTOCOL_LEDGER_FORMAT &&
      saved.version === HOST_PROTOCOL_LEDGER_VERSION,
    'HOST_LEDGER_FORMAT',
  );
  check(counter(saved.revision) && Array.isArray(saved.actors), 'HOST_LEDGER_INVALID');
  check(saved.actors.length <= limits.maxClients, 'HOST_LEDGER_LIMIT');
  const actors = new Set();
  for (const actor of saved.actors) {
    check(
      keys(actor, ['actorId', 'highWater', 'finishedHigh', 'ackSeq', 'results']) &&
        identity(actor.actorId) &&
        !actors.has(actor.actorId) &&
        [actor.highWater, actor.finishedHigh, actor.ackSeq].every(counter) &&
        actor.highWater === actor.finishedHigh &&
        actor.finishedHigh === actor.ackSeq &&
        Array.isArray(actor.results),
    );
    actors.add(actor.actorId);
    check(actor.results.length <= limits.maxRemembered, 'HOST_LEDGER_LIMIT');
    check((actor.highWater === 0) === (actor.results.length === 0));
    const sequences = new Set();
    for (const result of actor.results) {
      check(keys(result, ['event', 'response']));
      const response = result.response;
      const accepted = result.event === 'actionAck';
      check(
        (accepted || result.event === 'actionRejected') &&
          keys(
            response,
            accepted
              ? [
                  'protocol',
                  'seq',
                  'rev',
                  ...(Object.hasOwn(response ?? {}, 'footsteps') ? ['footsteps'] : []),
                ]
              : ['protocol', 'seq', 'rev', 'code', 'message'],
          ) &&
          response.protocol === 2 &&
          counter(response.seq) &&
          response.seq > 0 &&
          response.seq <= actor.highWater &&
          !sequences.has(response.seq) &&
          counter(response.rev) &&
          response.rev <= saved.revision &&
          (response.footsteps === undefined ||
            (accepted && counter(response.footsteps) && response.footsteps <= 512)) &&
          (accepted ||
            (typeof response.code === 'string' &&
              response.code.length <= 80 &&
              typeof response.message === 'string' &&
              response.message.length <= 1024)),
      );
      sequences.add(response.seq);
    }
  }
  return saved;
}
