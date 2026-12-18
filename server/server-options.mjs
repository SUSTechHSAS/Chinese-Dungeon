import {
  dailyChallengeSeed,
  normalizeGameSetup,
  normalizePlayerCreation,
} from '../src/features/network/game-setup.js';

/** Read inert local configuration without invoking getters or silently ignoring misspelled keys. */
export const NATIVE_HOST_LIMIT_NAMES = Object.freeze([
  'maxClients',
  'maxQueue',
  'maxRemembered',
  'maxLog',
  'maxLogBytes',
  'actionsPerSecond',
  'actionBurst',
  'maxBatch',
]);

export function readServerOptionRecord(value, names, code = 'INVALID_SERVER_OPTIONS') {
  if (!value || typeof value !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(value)))
    throw Object.assign(new TypeError(code), { code });
  const allowed = new Set(names);
  const result = {};
  for (const key of Reflect.ownKeys(value)) {
    const property = Object.getOwnPropertyDescriptor(value, key);
    if (typeof key !== 'string' || !allowed.has(key) || !property || !Object.hasOwn(property, 'value'))
      throw Object.assign(new TypeError(code), { code });
    if (property.value !== undefined) result[key] = property.value;
  }
  return result;
}

/** Capture birth-only Socket.IO intent before any room/session/Worker is allocated. */
export function readGameServerAuth(
  value,
  { seed = null, dailySeed = dailyChallengeSeed(), resuming = false } = {},
) {
  const auth = value ?? {};
  const record = readServerOptionRecord(
    auth,
    [
      'sessionResume',
      'nameResume',
      'resumeToken',
      'gameSetup',
      'profession',
      'professionSelection',
      'worldId',
    ],
    'INVALID_HANDSHAKE_AUTH',
  );
  for (const key of ['professionSelection', 'worldId']) {
    if (
      record[key] !== undefined &&
      (typeof record[key] !== 'string' || !/^[a-zA-Z0-9-]{1,64}$/.test(record[key]))
    )
      throw Object.assign(new TypeError('INVALID_HANDSHAKE_AUTH'), { code: 'INVALID_HANDSHAKE_AUTH' });
  }
  // A known nickname resumes the saved character/world, never today's menu draft.
  let gameSetup = resuming ? null : normalizeGameSetup(record.gameSetup, { dailySeed });
  if (gameSetup !== null && seed !== null) {
    // A fixed operator seed stays authoritative, but cannot pretend to be today's challenge.
    if (gameSetup.dailyChallenge && seed !== dailySeed)
      throw Object.assign(new TypeError('INVALID_GAME_SETUP: fixed seed differs from the daily challenge'), {
        code: 'INVALID_GAME_SETUP',
      });
    gameSetup = normalizeGameSetup({ ...gameSetup, seed });
  }
  return Object.freeze({
    gameSetup,
    creation: normalizePlayerCreation(resuming ? {} : { profession: record.profession }),
    sessionResume: record.sessionResume,
    ...(record.professionSelection === undefined ? {} : { professionSelection: record.professionSelection }),
    ...(record.worldId === undefined ? {} : { worldId: record.worldId }),
    ...(Object.hasOwn(record, 'nameResume') ? { nameResume: record.nameResume } : {}),
    // Keep an explicitly invalid ticket invalid instead of treating it as a fresh birth.
    ...(Object.hasOwn(auth, 'resumeToken') ? { resumeToken: record.resumeToken } : {}),
  });
}

const CLI_VALUES = Object.freeze({
  '--port': ['port', Number],
  '--host': ['host', String],
  '--latency': ['latency', Number],
  '--seed': ['seed', String],
  '--engine': ['engine', String],
  '--map': ['customMapFile', String],
  '--map-room': ['customMapRoom', String],
  '--turn-mode': ['nativeOptions.turnMode', String],
  '--tick-interval-ms': ['nativeOptions.tickIntervalMs', Number],
  '--checkpoint-dir': ['checkpointDirectory', String],
  '--restore-checkpoint': ['recoveryCheckpointId', String],
  '--max-rooms': ['limits.maxRooms', Number],
  '--max-connections': ['limits.maxConnections', Number],
  '--max-sessions': ['limits.maxSessions', Number],
  '--resume-grace-ms': ['limits.resumeGraceMs', Number],
  '--max-players': ['limits.maxConnectionsPerRoom', Number],
  '--room-task-limit': ['limits.maxPendingTasksPerRoom', Number],
  '--room-byte-limit': ['limits.maxPendingBytesPerRoom', Number],
  '--buffer-byte-limit': ['limits.maxBufferedBytesTotal', Number],
  '--room-buffer-byte-limit': ['limits.maxBufferedBytesPerRoom', Number],
  '--worker-rpc-batch': ['workerLimits.maxRpcBatch', Number],
  '--worker-rpc-slice-ms': ['workerLimits.rpcSliceMs', Number],
  '--worker-old-mb': ['workerLimits.resourceLimits.maxOldGenerationSizeMb', Number],
  '--worker-young-mb': ['workerLimits.resourceLimits.maxYoungGenerationSizeMb', Number],
  '--worker-stack-mb': ['workerLimits.resourceLimits.stackSizeMb', Number],
  '--worker-slots': ['machineLimits.maxWorkers', Number],
  '--worker-startups': ['machineLimits.maxStartingWorkers', Number],
  '--worker-budget-mb': ['machineLimits.memoryBudgetMb', Number],
  '--worker-overhead-mb': ['machineLimits.workerOverheadMb', Number],
  '--parent-reserve-mb': ['machineLimits.parentReserveMb', Number],
});

/** Only explicitly supplied values are returned, so engine defaults stay authoritative. */
export function readServerArguments(args) {
  if (!Array.isArray(args) || args.some((value) => typeof value !== 'string'))
    throw Object.assign(new TypeError('INVALID_SERVER_ARGUMENT'), { code: 'INVALID_SERVER_ARGUMENT' });
  const result = {};
  const used = new Set();
  for (let index = 0; index < args.length; index++) {
    const name = args[index];
    if (used.has(name))
      throw Object.assign(new TypeError('DUPLICATE_SERVER_ARGUMENT'), { code: 'DUPLICATE_SERVER_ARGUMENT' });
    used.add(name);
    if (name === '--save-on-exit' || name === '--persistent-names') {
      result[name === '--save-on-exit' ? 'checkpointOnExit' : 'persistentNames'] = true;
      continue;
    }
    const option = Object.hasOwn(CLI_VALUES, name) ? CLI_VALUES[name] : null;
    if (!option || index + 1 >= args.length || args[index + 1].startsWith('--'))
      throw Object.assign(new TypeError('INVALID_SERVER_ARGUMENT'), { code: 'INVALID_SERVER_ARGUMENT' });
    const [key, convert] = option;
    const value = args[++index];
    if (!value.trim())
      throw Object.assign(new TypeError('INVALID_SERVER_ARGUMENT'), { code: 'INVALID_SERVER_ARGUMENT' });
    const fields = key.split('.');
    let target = result;
    for (const field of fields.slice(0, -1)) target = target[field] ??= {};
    target[fields.at(-1)] = convert(value);
  }
  return result;
}
