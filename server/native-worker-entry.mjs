// Recovered from the unminified worker in Chinese-Dungeon-v1536.zip.
// Build this entry together with src so browser and server rules stay in sync.
import { parentPort, workerData } from 'node:worker_threads';
import { createNativeRuntimeRoom } from './native-runtime.mjs';
import {
  NATIVE_WORKER_METHODS,
  nativeWorkerPacket,
  nativeWorkerNativeOptions,
} from './native-worker-room.mjs';
import { WorkerRpcSlice } from './worker-rpc-slice.mjs';
import { WorkerOutputCredit } from './worker-output-credit.mjs';
import { loadCustomMapSource } from './custom-map.mjs';
import {
  verifyWorkerPeerBootstrap,
  readWorkerRecoverySummary,
  readWorkerCheckpointRequest,
  readWorkerCheckpointReceipt,
  isWorkerCheckpointId,
} from './worker-peer-bootstrap.mjs';
import { normalizeGameSetup, normalizePlayerCreation } from '../src/features/network/game-setup.js';
import { MAX_COALESCED_MOVES } from '../src/application/host-protocol.js';

// server/native-worker.mjs

if (!parentPort) throw new Error('Native worker entry requires a worker thread');
var {
  instance,
  seed,
  gameSetup = null,
  customMapSource = null,
  limits: limits,
  nativeOptions,
  ipc,
  recovery = null,
  recoveryPlan = null,
  recoveryPeers = [],
} = workerData;
var queue = [];
var clientSyncs = /* @__PURE__ */ new Set();
var outputs = /* @__PURE__ */ new Map();
var epochs = /* @__PURE__ */ new Map();
var paused = /* @__PURE__ */ new Set();
var departures = /* @__PURE__ */ new Map();
var deferredSuspends = /* @__PURE__ */ new Map();
var room = null;
var closing = false;
var closingTask = null;
var running = false;
var moveDrainScheduled = false;
var head = 0;
var hydrated = false;
var checkpointHold = null;
var checkpointControl = null;
var lastControl = 0;
var closeRequested = null;
var recoverySummary = null;
var recoveryActivated = false;
var inputBytes = 0;
var inputCount = 0;
var lastRequest = 0;
var nextOutput = 0;
var outputBytes = 0;
var diagnostics = 0;
var failed = false;
var preparedOutput = null;
var rpcSlice = new WorkerRpcSlice({ maxRpcBatch: ipc.maxRpcBatch, rpcSliceMs: ipc.rpcSliceMs });
var maxDepartures =
  Number.isSafeInteger(limits.maxClients) && limits.maxClients > 0 ? Math.min(limits.maxClients, 4096) : 64;
var outputCredit = new WorkerOutputCredit({
  maxMessages: ipc.maxOutputMessages,
  maxBytes: ipc.maxOutputBytes,
  // Frozen packets waiting outside the IPC budget are separately bounded too.
  maxWaiters: ipc.maxOutputMessages,
  maxWaitingBytes: ipc.maxOutputBytes,
  readUsage: /* @__PURE__ */ () => ({ messages: outputs.size, bytes: outputBytes }),
});
var fail = /* @__PURE__ */ (code, message = code) => Object.assign(new Error(message), { code });
var errorData = /* @__PURE__ */ (error) => ({
  code: typeof error?.code === 'string' ? error.code.slice(0, 64) : 'NATIVE_RUNTIME_ERROR',
  message: typeof error?.message === 'string' ? error.message.slice(0, 2048) : 'Native runtime failure',
});
var post = /* @__PURE__ */ (frame, maximum = 64 * 1024) =>
  parentPort.postMessage(nativeWorkerPacket({ ...frame, instance }, maximum).data);
var startup = /* @__PURE__ */ (phase) => post({ kind: 'starting', phase }, 4096);
var stats = /* @__PURE__ */ () => {
  if (!room) return { closed: closing };
  const raw = room.stats;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw fail('INVALID_NATIVE_STATS');
  const snapshot = nativeWorkerPacket(raw, 32 * 1024).data;
  const rpcStats = rpcSlice.stats();
  const size = room.size,
    revision = room.revision;
  if (!Number.isSafeInteger(size) || size < 0 || !Number.isSafeInteger(revision) || revision < 0)
    throw fail('INVALID_NATIVE_STATS');
  return nativeWorkerPacket(
    {
      ...snapshot,
      size,
      revision,
      closed: closing || room.closed === true,
      workerInputTasks: inputCount,
      workerInputBytes: inputBytes,
      workerRpcProcessed: rpcStats.processed,
      workerRpcDepartures: rpcStats.departures,
      workerRpcYields: rpcStats.yields,
      workerRpcSlicePeakTasks: rpcStats.peakTasks,
      workerRpcMaxBatch: rpcStats.maxRpcBatch,
      workerRpcSliceMs: rpcStats.rpcSliceMs,
      workerOutputMessages: outputs.size,
      workerOutputBytes: outputBytes,
      workerOutputWaiters: outputCredit.stats().waiters,
      workerOutputWaitingBytes: outputCredit.stats().bytes,
      workerPendingDepartures: departures.size,
      workerPausedConnections: paused.size,
      workerCheckpointHeld: checkpointHold !== null,
      workerDeferredSuspends: deferredSuspends.size,
      workerCheckpointControls: Number(checkpointControl !== null),
      workerRecoveryActivated: recoveryActivated,
    },
    32 * 1024,
  ).data;
};
var report = /* @__PURE__ */ (error) => {
  if (closing || diagnostics >= 64) return;
  diagnostics++;
  admit({ kind: 'diagnostic', error: errorData(error) }, null);
};
function admit(frame, owner, prepared = null) {
  if (closing || outputs.size >= ipc.maxOutputMessages || nextOutput >= Number.MAX_SAFE_INTEGER) return false;
  const id = nextOutput + 1;
  let packet;
  try {
    if (prepared !== null) {
      const data = prepared.data.id === id ? prepared.data : Object.freeze({ ...prepared.data, id: id });
      const bytes = prepared.bytes + String(id).length - String(prepared.data.id).length;
      if (bytes > ipc.maxOutputPacketBytes) return false;
      packet = { data, bytes };
    } else packet = nativeWorkerPacket({ ...frame, instance, id: id }, ipc.maxOutputPacketBytes);
  } catch {
    return false;
  }
  if (outputBytes + packet.bytes > ipc.maxOutputBytes) return false;
  const record = { bytes: packet.bytes, owner };
  outputs.set(id, record);
  outputBytes += packet.bytes;
  nextOutput = id;
  try {
    parentPort.postMessage(packet.data);
    return true;
  } catch {
    outputs.delete(id);
    outputBytes -= record.bytes;
    return false;
  }
}

var send = /* @__PURE__ */ (connection, event, data) => {
  const epoch = epochs.get(connection);
  if (closing || epoch === void 0 || paused.has(connection)) return false;
  const owner = { connection, epoch };
  const candidate = preparedOutput;
  const exact =
    candidate && candidate.connection === connection && candidate.event === event && candidate.data === data;
  if (exact && candidate.epoch !== epoch) return false;
  const accepted = admit(
    { kind: 'output', connection, epoch, event, data },
    owner,
    exact ? candidate.packet : null,
  );
  if (!accepted) fatal(fail('WORKER_OUTPUT_REFUSED', 'Native output was refused by bounded IPC'));
  return accepted;
};
var cancelPeerOutput = /* @__PURE__ */ (connection) => {
  room?.cancelOutput(connection);
  outputCredit.changed();
};
var deliveryBoundary = /* @__PURE__ */ (
  connection,
  event,
  data,
  commit,
  { signal, current: current, cancel: cancel },
) => {
  const epoch = epochs.get(connection);
  const live = /* @__PURE__ */ () => {
    if (closing || epoch === void 0 || epochs.get(connection) !== epoch || paused.has(connection)) {
      cancel();
      return false;
    }
    return current();
  };
  if (!live()) return Promise.resolve(false);
  let packet, bytes;
  try {
    packet = nativeWorkerPacket(
      { kind: 'output', instance, id: nextOutput + 1, connection, epoch, event, data },
      ipc.maxOutputPacketBytes,
    );
    if (packet.bytes > ipc.maxOutputBytes) throw fail('WORKER_OUTPUT_PACKET_BUDGET');
    bytes = Math.min(packet.bytes + 16, ipc.maxOutputPacketBytes, ipc.maxOutputBytes);
  } catch (error) {
    fatal(error);
    return Promise.reject(error);
  }
  const sendPrepared = /* @__PURE__ */ () => {
    if (preparedOutput !== null) throw fail('WORKER_OUTPUT_REENTRANT_COMMIT');
    preparedOutput = { connection, epoch, event, data, packet };
    try {
      return commit();
    } finally {
      preparedOutput = null;
    }
  };
  return outputCredit
    .deliver({
      bytes,
      current: live,
      send: sendPrepared,
      signal,
      priority: event === 'actionAck' || event === 'actionRejected',
    })
    .catch((error) => {
      fatal(error);
      throw error;
    });
};
function depart({ connection, epoch }) {
  if (closing || epochs.get(connection) !== epoch) return;
  epochs.delete(connection);
  paused.delete(connection);
  deferredSuspends.delete(connection);
  cancelPeerOutput(connection);
  if (departures.size >= maxDepartures && !departures.has(connection)) {
    fatal(fail('WORKER_DEPARTURE_LIMIT'));
    return;
  }
  departures.set(connection, epoch);
  void drain();
}

var summarize = /* @__PURE__ */ (method, value) => {
  if (method === 'prepareCheckpoint') return readWorkerCheckpointReceipt(value, null, maxDepartures);
  if (method === 'connect') {
    if (value === null || value === false) return value;
    if (typeof value !== 'string' || !value.length || value.length > 256)
      throw fail('INVALID_NATIVE_CONNECT_RESULT');
    return value;
  }
  if (method === 'idle') return value !== false;
  if (method === 'sessionState') {
    if (value === null) return null;
    if (
      !value ||
      typeof value.playerId !== 'string' ||
      !value.playerId ||
      value.playerId.length > 256 ||
      !Number.isSafeInteger(value.lastSeq) ||
      value.lastSeq < 0 ||
      !Number.isSafeInteger(value.ackSeq) ||
      value.ackSeq < 0 ||
      value.ackSeq > value.lastSeq
    )
      throw fail('INVALID_NATIVE_SESSION_STATE');
    return nativeWorkerPacket(
      { playerId: value.playerId, lastSeq: value.lastSeq, ackSeq: value.ackSeq },
      4096,
    ).data;
  }
  if (method === 'resume') {
    if (!value || typeof value.ok !== 'boolean') throw fail('INVALID_NATIVE_RESUME_RESULT');
    return nativeWorkerPacket(
      value.ok
        ? { ok: true, revision: value.revision }
        : { ok: false, code: typeof value.code === 'string' ? value.code.slice(0, 64) : 'GONE' },
      4096,
    ).data;
  }
  if (value === void 0 || value === null || typeof value === 'boolean') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.length <= 1024) return value;
  return { kind: 'native-result', type: typeof value };
};
var reply = /* @__PURE__ */ (request, error, value) => {
  try {
    post({
      kind: 'result',
      id: request.id,
      ok: !error,
      ...(error ? { error: errorData(error) } : { result: value }),
      stats: stats(),
    });
  } catch (cause) {
    fatal(cause);
  }
};
var release = /* @__PURE__ */ (request) => {
  inputCount--;
  inputBytes -= request.bytes;
};
var cancelQueued = /* @__PURE__ */ () => {
  for (const request of queue.splice(head)) {
    release(request);
    reply(request, fail('ROOM_CLOSED'));
  }
  queue.length = 0;
  head = 0;
};
function fatal(error) {
  if (failed) return;
  failed = true;
  closing = true;
  outputCredit.close();
  try {
    post({ kind: 'fatal', error: errorData(error) });
  } catch {}
  void requestClose();
}

function suspendNative(connection, epoch) {
  if (checkpointHold) {
    if (deferredSuspends.size >= maxDepartures && !deferredSuspends.has(connection))
      throw fail('WORKER_DEFERRED_SUSPEND_LIMIT');
    deferredSuspends.set(connection, epoch);
  } else room?.suspend(connection);
}

function flushSuspends() {
  for (const [connection, epoch] of deferredSuspends) {
    deferredSuspends.delete(connection);
    if (epochs.get(connection) === epoch && paused.has(connection)) room?.suspend(connection);
  }
}

function requestClose() {
  closing = true;
  outputCredit.close();
  cancelQueued();
  if (closeRequested) return closeRequested;
  closeRequested = (async () => {
    if (checkpointHold && room) {
      try {
        await room.releaseCheckpoint(checkpointHold);
      } catch {}
      checkpointHold = null;
      deferredSuspends.clear();
    }
    await closeRoom();
  })();
  return closeRequested;
}

async function closeRoom() {
  if (closingTask || running || !room) return closingTask;
  closing = true;
  outputCredit.close();
  closingTask = (async () => {
    let error = null;
    try {
      await room.close();
      await Promise.allSettled(clientSyncs);
    } catch (cause) {
      error = cause;
    }
    try {
      post({ kind: 'closed', ...(error ? { error: errorData(error) } : {}), stats: stats() });
    } catch {}
    parentPort.close();
  })();
  return closingTask;
}

async function invoke(request) {
  const { method: method, args } = request;
  const connection = args[0];
  if (method === 'prepareCheckpoint') {
    if (args.length !== 1 || checkpointHold) throw fail('CHECKPOINT_BUSY');
    const value = readWorkerCheckpointRequest(args[0]);
    checkpointHold = value.checkpointId;
    try {
      const receipt = readWorkerCheckpointReceipt(await room.prepareCheckpoint(value), value, maxDepartures);
      if (closing) throw fail('ROOM_CLOSED');
      return receipt;
    } catch (error) {
      try {
        await room.releaseCheckpoint(value.checkpointId);
      } catch (cause) {
        fatal(cause);
      }
      if (checkpointHold === value.checkpointId) checkpointHold = null;
      if (!closing) flushSuspends();
      throw error;
    }
  }
  if (method === 'connect') {
    if (
      args.length < 2 ||
      args.length > 3 ||
      typeof connection !== 'string' ||
      !connection.length ||
      connection.length > 256 ||
      typeof args[1] !== 'string' ||
      args[1].length > 256
    )
      throw fail('INVALID_WORKER_ARGUMENT');
    const creation = normalizePlayerCreation(args.length === 3 ? args[2] : {});
    if (epochs.size >= maxDepartures || epochs.has(connection)) throw fail('ROOM_FULL');
    const epoch = request.epoch;
    if (!Number.isSafeInteger(epoch) || epoch < 1) throw fail('INVALID_TRANSPORT_EPOCH');
    epochs.set(connection, epoch);
    paused.delete(connection);
    cancelPeerOutput(connection);
    try {
      const result = await room.connect(connection, args[1], creation);
      if (epochs.get(connection) !== epoch) return null;
      if (result === null || result === false) {
        epochs.delete(connection);
        cancelPeerOutput(connection);
      }
      return summarize(method, result);
    } catch (error) {
      if (epochs.get(connection) === epoch) {
        epochs.delete(connection);
        cancelPeerOutput(connection);
      }
      throw error;
    }
  }
  if (method === 'disconnect') {
    epochs.delete(connection);
    paused.delete(connection);
    departures.delete(connection);
    deferredSuspends.delete(connection);
    cancelPeerOutput(connection);
    return summarize(method, await room.disconnect(...args));
  }
  if (method === 'resume') {
    const previous = epochs.get(connection);
    if (previous !== void 0 && request.epoch > previous) {
      cancelPeerOutput(connection);
      epochs.set(connection, request.epoch);
      paused.delete(connection);
      deferredSuspends.delete(connection);
      outputCredit.changed();
    }
    if (epochs.get(connection) !== request.epoch || paused.has(connection))
      return { ok: false, code: 'RESUME_SUPERSEDED' };
  }
  if (
    method === 'message' &&
    (!epochs.has(connection) || request.epoch !== epochs.get(connection) || paused.has(connection))
  )
    return false;
  return summarize(method, await room[method](...args));
}

var isRealtimeMove = /* @__PURE__ */ (request) =>
  nativeOptions.turnMode !== 'turn-based' &&
  request?.method === 'message' &&
  request.args[1] === 'playerAction' &&
  request.args[2]?.type === 'move';
async function runRequest(request, countInSlice = true) {
  let value, error;
  try {
    value = await invoke(request);
  } catch (cause) {
    error = cause || fail('NATIVE_RPC_FAILED');
  } finally {
    release(request);
  }
  if (countInSlice) rpcSlice.completeTask();
  reply(request, error, value);
}

var waitsForClientDelivery = /* @__PURE__ */ ({ method: method, args }) =>
  method === 'resume' || (method === 'message' && ['clientCapabilities', 'requestResync'].includes(args[1]));
function dispatchClientSync(request) {
  rpcSlice.completeTask();
  const task = runRequest(request, false);
  clientSyncs.add(task);
  void task.then(() => clientSyncs.delete(task));
}

function takeMoveGroup(first) {
  const group = [first];
  const limit = Math.min(MAX_COALESCED_MOVES, rpcSlice.remainingTasks);
  const connections = /* @__PURE__ */ new Set([first.args[0]]);
  while (group.length < limit) {
    const next = queue[head];
    if (!isRealtimeMove(next) || connections.has(next.args[0])) break;
    connections.add(next.args[0]);
    group.push(queue[head++]);
  }
  return group;
}

async function drain() {
  if (running || !room || !hydrated || closing || checkpointHold) {
    if (closing) void closeRoom();
    return;
  }
  running = true;
  try {
    rpcSlice.begin();
    while (!closing && !checkpointHold && (departures.size || head < queue.length)) {
      if (departures.size) {
        const [connection, epoch] = departures.entries().next().value;
        departures.delete(connection);
        if (!epochs.has(connection) || epochs.get(connection) === epoch) {
          try {
            await room.disconnect(connection);
          } catch (error) {
            report(error);
          }
        }
        rpcSlice.completeTask(false);
      } else {
        let request;
        if (recoverySummary && !recoveryActivated) {
          const index = queue.findIndex(
            (entry, position) =>
              position >= head && ['sessionState', 'disconnect', 'idle'].includes(entry.method),
          );
          if (index < 0) break;
          request = index === head ? queue[head++] : queue.splice(index, 1)[0];
        } else request = queue[head++];
        if (isRealtimeMove(request) && isRealtimeMove(queue[head])) {
          await Promise.all(takeMoveGroup(request).map((move) => runRequest(move)));
        } else if (waitsForClientDelivery(request)) dispatchClientSync(request);
        else await runRequest(request);
      }
      if (head >= 64 && head * 2 >= queue.length) {
        queue.splice(0, head);
        head = 0;
      }
      if (!closing && !checkpointHold && rpcSlice.yieldRequired(departures.size > 0 || head < queue.length)) {
        await new Promise((resolve4) => setImmediate(resolve4));
        rpcSlice.yielded();
      }
    }
  } finally {
    rpcSlice.end();
    running = false;
    if (head === queue.length) {
      queue.length = 0;
      head = 0;
    }
    if (closing) {
      cancelQueued();
      void closeRoom();
    }
  }
}

parentPort.on('message', (incoming) => {
  try {
    const maximum = incoming?.kind === 'rpc' ? ipc.maxRequestBytes : 4096;
    const packet = nativeWorkerPacket(incoming, maximum);
    const message = packet.data;
    if (message.instance !== instance) throw fail('WORKER_INSTANCE_MISMATCH');
    if (message.kind === 'ack') {
      const record = outputs.get(message.id);
      if (!record) return;
      outputs.delete(message.id);
      outputBytes -= record.bytes;
      if (message.accepted === false && record.owner) {
        if (message.paused === true) {
          if (epochs.get(record.owner.connection) === record.owner.epoch) {
            paused.add(record.owner.connection);
            cancelPeerOutput(record.owner.connection);
            suspendNative(record.owner.connection, record.owner.epoch);
          }
        } else depart(record.owner);
      }
      outputCredit.changed();
    } else if (message.kind === 'pause') {
      if (
        typeof message.connection !== 'string' ||
        !message.connection ||
        message.connection.length > 256 ||
        !Number.isSafeInteger(message.epoch) ||
        message.epoch < 1
      )
        throw fail('INVALID_PAUSE_CONTROL');
      const oldEpoch = epochs.get(message.connection) ?? departures.get(message.connection);
      if (oldEpoch !== void 0 && message.epoch > oldEpoch && room?.sessionState(message.connection)) {
        epochs.set(message.connection, message.epoch);
        departures.delete(message.connection);
        paused.add(message.connection);
        cancelPeerOutput(message.connection);
        suspendNative(message.connection, message.epoch);
      }
    } else if (message.kind === 'checkpoint-release' || message.kind === 'recovery-activate') {
      const fields = ['kind', 'instance', 'id', 'checkpointId'];
      if (
        Object.keys(message).length !== fields.length ||
        !Object.keys(message).every((key2) => fields.includes(key2)) ||
        !Number.isSafeInteger(message.id) ||
        message.id <= lastControl ||
        !isWorkerCheckpointId(message.checkpointId)
      )
        throw fail('INVALID_CHECKPOINT_CONTROL');
      lastControl = message.id;
      const allowed =
        message.kind === 'checkpoint-release'
          ? checkpointHold === message.checkpointId
          : recoverySummary?.checkpointId === message.checkpointId && checkpointHold === null;
      if (checkpointControl || !room || !hydrated || closing || !allowed) {
        post(
          {
            kind: 'control-result',
            id: message.id,
            checkpointId: message.checkpointId,
            controlKind: message.kind,
            ok: false,
            error: errorData(fail('CHECKPOINT_CONTROL_REFUSED')),
          },
          4096,
        );
        return;
      }
      const control = { id: message.id, kind: message.kind, checkpointId: message.checkpointId };
      checkpointControl = control;
      void (async () => {
        let refused = false;
        try {
          const released =
            control.kind === 'recovery-activate'
              ? recoveryActivated || (await room.activateRecovery())
              : await room.releaseCheckpoint(control.checkpointId);
          if (released === false) {
            refused = true;
            throw fail('CHECKPOINT_RELEASE_FAILED');
          }
          if (control.kind === 'checkpoint-release') {
            if (checkpointHold === control.checkpointId) checkpointHold = null;
            if (!closing) flushSuspends();
          } else recoveryActivated = true;
          post(
            {
              kind: 'control-result',
              id: control.id,
              checkpointId: control.checkpointId,
              controlKind: control.kind,
              ok: true,
              result: { checkpointId: control.checkpointId, released: true },
            },
            4096,
          );
        } catch (error) {
          if (!refused) fatal(error);
          post(
            {
              kind: 'control-result',
              id: control.id,
              checkpointId: control.checkpointId,
              controlKind: control.kind,
              ok: false,
              error: errorData(error),
            },
            4096,
          );
        } finally {
          if (checkpointControl === control) checkpointControl = null;
          if (closing) void closeRoom();
          else void drain();
        }
      })().catch(fatal);
    } else if (message.kind === 'close') {
      void requestClose();
    } else if (message.kind === 'rpc') {
      if (
        !Number.isSafeInteger(message.id) ||
        message.id <= lastRequest ||
        !NATIVE_WORKER_METHODS.includes(message.method) ||
        !Array.isArray(message.args)
      )
        throw fail('INVALID_WORKER_RPC');
      lastRequest = message.id;
      const request = {
        id: message.id,
        method: message.method,
        args: message.args,
        epoch: message.epoch,
        bytes: packet.bytes,
      };
      if (closing || !hydrated) {
        reply(request, fail('ROOM_CLOSED'));
        return;
      }
      if (inputCount >= ipc.maxPendingTasks || inputBytes + request.bytes > ipc.maxPendingBytes) {
        reply(request, fail('WORKER_QUEUE_FULL'));
        return;
      }
      if (message.method === 'resume' && (!Number.isSafeInteger(message.epoch) || message.epoch < 1))
        throw fail('INVALID_TRANSPORT_EPOCH');
      inputCount++;
      inputBytes += request.bytes;
      if (message.method === 'resume' && !checkpointHold) {
        const connection = message.args[0],
          oldEpoch = epochs.get(connection);
        if (oldEpoch !== void 0 && message.epoch > oldEpoch) {
          cancelPeerOutput(connection);
          epochs.set(connection, message.epoch);
          paused.delete(connection);
          deferredSuspends.delete(connection);
          outputCredit.changed();
        }
      }
      queue.push(request);
      if (!running && !moveDrainScheduled && isRealtimeMove(request)) {
        moveDrainScheduled = true;
        setImmediate(() => {
          moveDrainScheduled = false;
          void drain();
        });
      } else if (!moveDrainScheduled) void drain();
    } else throw fail('WORKER_PROTOCOL_ERROR');
  } catch (error) {
    fatal(error);
  }
});
try {
  startup('worker-initialized');
  const options = nativeWorkerNativeOptions(nativeOptions, ipc.maxConfigBytes);
  const requestedSetup = normalizeGameSetup(gameSetup);
  if (customMapSource !== null && (recovery !== null || recoveryPlan !== null || requestedSetup !== null))
    throw fail('CUSTOM_MAP_OPENING_CONFLICT');
  let imported = customMapSource === null ? null : await loadCustomMapSource(customMapSource);
  if (recovery !== null && requestedSetup !== null) throw fail('RECOVERY_GAME_SETUP_FORBIDDEN');
  if (recovery !== null) startup('checkpoint-reading');
  let bootstrap;
  const pendingRoom = createNativeRuntimeRoom({
    ...options,
    seed,
    gameSetup: requestedSetup,
    customMap: imported === null ? null : { serialized: imported.serialized, summary: imported.summary },
    limits: limits,
    send,
    deliveryBoundary,
    cancelDelivery: /* @__PURE__ */ () => outputCredit.close(),
    onError: report,
    onProgress: startup,
    recovery,
    onRecovery(metadata) {
      bootstrap = verifyWorkerPeerBootstrap(
        { recovery, recoveryPlan, recoveryPeers },
        metadata,
        maxDepartures,
      );
      if (recovery !== null) startup('checkpoint-validated');
      for (const peer of bootstrap.recoveryPeers) {
        epochs.set(peer.connection, peer.epoch);
        paused.add(peer.connection);
      }
      startup('native-world-restoring');
    },
  });
  imported = null;
  room = await pendingRoom;
  for (const method of [
    ...NATIVE_WORKER_METHODS,
    'close',
    'releaseCheckpoint',
    'activateRecovery',
    'cancelOutput',
  ])
    if (typeof room?.[method] !== 'function') throw fail('INVALID_NATIVE_ROOM');
  const receipt = readWorkerRecoverySummary(room.recoverySummary, bootstrap.summary, maxDepartures);
  recoverySummary = receipt;
  recoveryActivated = receipt === null;
  if (bootstrap.summary) {
    if (room.size !== bootstrap.summary.count || room.revision !== bootstrap.summary.revision)
      throw fail('WORKER_RECOVERY_BODY_MISMATCH');
    for (const peer of bootstrap.recoveryPeers) {
      const state = await room.sessionState(peer.connection);
      if (
        state?.playerId !== peer.actorId ||
        !Number.isSafeInteger(state.lastSeq) ||
        state.lastSeq < 0 ||
        !Number.isSafeInteger(state.ackSeq) ||
        state.ackSeq < 0 ||
        state.ackSeq > state.lastSeq
      )
        throw fail('WORKER_RECOVERY_BODY_MISMATCH');
    }
  }
  if (closing || room.closed === true) {
    closing = true;
    cancelQueued();
    await closeRoom();
  } else {
    hydrated = true;
    post({ kind: 'ready', stats: stats(), recovery: receipt });
    void drain();
  }
} catch (error) {
  fatal(error);
}
