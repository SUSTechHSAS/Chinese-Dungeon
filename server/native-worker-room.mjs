import { Worker } from 'node:worker_threads';
import { randomUUID } from 'node:crypto';
import { cloneHostData, hostWireBytes } from '../src/features/network/host-state-data.js';
import { WORKER_RPC_SLICE_DEFAULTS, WORKER_RPC_SLICE_MAXIMUMS } from './worker-rpc-slice.mjs';
import { readWorkerResourceLimits } from './worker-capacity.mjs';
import { readServerOptionRecord } from './server-options.mjs';
import { normalizeGameSetup, normalizePlayerCreation } from '../src/features/network/game-setup.js';
import { readCustomMapSource } from './custom-map.mjs';
import {
  createWorkerPeerBootstrap,
  readWorkerRecoverySummary,
  readWorkerCheckpointRequest,
  readWorkerCheckpointReceipt,
  readWorkerCheckpointRelease,
  isWorkerCheckpointId,
} from './worker-peer-bootstrap.mjs';

// The launcher only renders known phase names, never native error messages or saved data.
const phaseLabels = Object.freeze({
  'worker-created': '启动工作线程',
  'worker-online': '加载游戏模块',
  'worker-initialized': '读取房间配置',
  'checkpoint-reading': '读取并校验存档',
  'checkpoint-validated': '核对角色绑定',
  'native-world-restoring': '加载游戏资源',
  'native-runtime-started': '创建运行环境',
  'native-game-installed': '恢复或生成地图',
  'native-checkpoint-restored': '恢复角色会话',
});
export function nativeStartupPhaseLabel(phase) {
  return typeof phase === 'string' && Object.hasOwn(phaseLabels, phase) ? phaseLabels[phase] : null;
}

export const NATIVE_WORKER_DEFAULTS = Object.freeze({
  ...WORKER_RPC_SLICE_DEFAULTS,
  maxPendingTasks: 64,
  maxPendingBytes: 4 * 1024 * 1024,
  maxRequestBytes: 128 * 1024,
  maxOutputMessages: 128,
  maxOutputBytes: 32 * 1024 * 1024,
  maxOutputPacketBytes: 16 * 1024 * 1024,
  maxConfigBytes: 1024 * 1024,
  startupTimeoutMs: 60000,
  requestTimeoutMs: 30000,
  closeTimeoutMs: 5000,
});
export const NATIVE_WORKER_METHODS = Object.freeze([
  'configureGameSetup',
  'connect',
  'disconnect',
  'sessionState',
  'suspend',
  'resume',
  'message',
  'tick',
  'idle',
  'prepareCheckpoint',
]);
const nativeOptionNames = new Set(['width', 'height', 'platformLimits', 'turnMode', 'tickIntervalMs']);
const nativePlatformLimitNames = Object.freeze([
  'maxTimers',
  'maxAnimationFrames',
  'maxAfterFrameTasks',
  'maxHtmlBytes',
  'maxDomNodes',
  'maxDomBytes',
  'maxDomDepth',
  'maxSelectorLength',
  'maxSelectorParts',
  'maxListeners',
  'maxStorageBytes',
  'maxObjectURLs',
  'maxObjectURLBytes',
  'maxCanvasStateDepth',
]);
export function nativeWorkerPacket(value, maxBytes) {
  const data = cloneHostData(value, { maxBytes, omitUndefined: true, reuseCertifiedSubtrees: true });
  const bytes = hostWireBytes(data);
  if (bytes > maxBytes)
    throw Object.assign(new RangeError('Worker packet byte limit exceeded'), { code: 'WORKER_PACKET_LIMIT' });
  return { data, bytes };
}
function failure(code, message = code) {
  return Object.assign(new Error(message), { code });
}
function diagnostic(callback, error) {
  try {
    callback(error);
  } catch {
    /* Diagnostics do not own lifetime. */
  }
}
function integer(value, name, maximum, zero = false) {
  if (!Number.isSafeInteger(value) || value < (zero ? 0 : 1) || value > maximum)
    throw failure('INVALID_WORKER_OPTION', name);
  return value;
}
function identity(value, name) {
  if (typeof value !== 'string' || !value.length || value.length > 256)
    throw failure('INVALID_WORKER_ARGUMENT', name);
  return value;
}
export function nativeWorkerNativeOptions(value = {}, maxBytes = NATIVE_WORKER_DEFAULTS.maxConfigBytes) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw failure('INVALID_NATIVE_OPTIONS');
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) throw failure('INVALID_NATIVE_OPTIONS');
  // Check names before omitUndefined can discard them, without evaluating any supplied getter.
  const keys = Reflect.ownKeys(value);
  if (keys.length > nativeOptionNames.size) throw failure('INVALID_NATIVE_OPTIONS');
  for (const key of keys) {
    if (typeof key !== 'string' || !nativeOptionNames.has(key))
      throw failure('INVALID_NATIVE_OPTION', typeof key === 'string' ? key : 'symbol');
    if (key === 'platformLimits') {
      const property = Object.getOwnPropertyDescriptor(value, key);
      if (!property || !Object.hasOwn(property, 'value')) throw failure('INVALID_NATIVE_OPTIONS');
      if (property.value !== undefined) {
        const platform = readServerOptionRecord(
          property.value,
          nativePlatformLimitNames,
          'INVALID_NATIVE_OPTIONS',
        );
        for (const [name, amount] of Object.entries(platform))
          integer(amount, name, Number.MAX_SAFE_INTEGER, true);
      }
    }
  }
  const options = nativeWorkerPacket(value, maxBytes).data;
  for (const key of ['width', 'height']) {
    if (Object.hasOwn(options, key)) integer(options[key], key, 8192);
  }
  if (
    Object.hasOwn(options, 'platformLimits') &&
    (!options.platformLimits ||
      typeof options.platformLimits !== 'object' ||
      Array.isArray(options.platformLimits))
  )
    throw failure('INVALID_NATIVE_OPTIONS', 'platformLimits');
  if (Object.hasOwn(options, 'platformLimits')) {
    const platform = readServerOptionRecord(
      options.platformLimits,
      nativePlatformLimitNames,
      'INVALID_NATIVE_OPTIONS',
    );
    for (const [key, amount] of Object.entries(platform)) integer(amount, key, Number.MAX_SAFE_INTEGER, true);
  }
  if (Object.hasOwn(options, 'turnMode') && !['realtime', 'turn-based'].includes(options.turnMode))
    throw failure('INVALID_NATIVE_OPTIONS', 'turnMode');
  if (Object.hasOwn(options, 'tickIntervalMs')) integer(options.tickIntervalMs, 'tickIntervalMs', 60000);
  return options;
}

/** Validate the entire effective configuration before any thread or checkpoint store is opened. */
export function readNativeWorkerOptions(value = {}) {
  const supplied = readServerOptionRecord(
    value,
    [...Object.keys(NATIVE_WORKER_DEFAULTS), 'nativeOptions', 'resourceLimits'],
    'INVALID_WORKER_OPTION',
  );
  const config = Object.fromEntries(
    Object.entries(NATIVE_WORKER_DEFAULTS).map(([key, fallback]) => {
      const maximum =
        WORKER_RPC_SLICE_MAXIMUMS[key] ??
        (key.endsWith('Ms') ? 300000 : key.endsWith('Bytes') ? 256 * 1024 * 1024 : 4096);
      return [
        key,
        integer(
          Object.hasOwn(supplied, key) ? supplied[key] : fallback,
          key,
          maximum,
          key === 'requestTimeoutMs',
        ),
      ];
    }),
  );
  return Object.freeze({
    ...config,
    resourceLimits: readWorkerResourceLimits(
      Object.hasOwn(supplied, 'resourceLimits') ? supplied.resourceLimits : {},
    ),
    nativeOptions: Object.freeze(
      nativeWorkerNativeOptions(
        Object.hasOwn(supplied, 'nativeOptions') ? supplied.nativeOptions : {},
        config.maxConfigBytes,
      ),
    ),
  });
}

/**
 * One trusted room, one actual worker. Functions stay in this parent; only inert configuration crosses IPC.
 * Host fan-out waits on real parent IPC credits through a cancellable server-only boundary.
 * Synchronous send acceptance still means bounded admission, not proof of remote delivery.
 * Neither a deadline nor a child "closed" frame releases capacity: only actual exit/terminate settlement does.
 */
export async function createNativeWorkerRoom(context, workerOptions = {}) {
  if (typeof context?.send !== 'function')
    throw new TypeError('A trusted synchronous context.send is required');
  const send = context.send,
    onError = typeof context.onError === 'function' ? context.onError : () => {};
  const effective = readNativeWorkerOptions(workerOptions);
  const { resourceLimits, nativeOptions, ...config } = effective;
  const setupProperty = Object.getOwnPropertyDescriptor(context, 'gameSetup');
  if (setupProperty && !Object.hasOwn(setupProperty, 'value')) throw failure('INVALID_GAME_SETUP');
  const gameSetup = normalizeGameSetup(setupProperty?.value);
  const mapProperty = Object.getOwnPropertyDescriptor(context, 'customMapSource');
  if (mapProperty && !Object.hasOwn(mapProperty, 'value')) throw failure('CUSTOM_MAP_INVALID_SOURCE');
  const customMapSource = mapProperty?.value == null ? null : readCustomMapSource(mapProperty.value);
  if (customMapSource && (context.recovery != null || context.recoveryPlan != null || gameSetup !== null))
    throw failure('CUSTOM_MAP_OPENING_CONFLICT');
  if ((context.recovery != null || context.recoveryPlan != null) && gameSetup !== null)
    throw failure('RECOVERY_GAME_SETUP_FORBIDDEN');
  const roomSeed = context.seed ?? gameSetup?.seed ?? null;
  if (
    gameSetup?.dailyChallenge &&
    (roomSeed === null || (gameSetup.seed !== null && roomSeed !== gameSetup.seed))
  )
    throw failure('INVALID_GAME_SETUP');
  const resolvedSetup = gameSetup === null ? null : normalizeGameSetup({ ...gameSetup, seed: roomSeed });
  const workerLease = context.workerLease ?? null;
  if (
    workerLease !== null &&
    (typeof workerLease.setPhase !== 'function' ||
      typeof workerLease.release !== 'function' ||
      workerLease.active !== true ||
      workerLease.phase !== 'queued')
  )
    throw failure('INVALID_WORKER_LEASE');
  const instance = randomUUID();
  // Never spread or structuredClone context: it contains trusted callbacks and may contain live objects.
  // Both sides enforce the same whitelist; functions/classes/accessors are rejected before spawning.
  const maxPeers =
    Number.isSafeInteger(context.limits?.maxClients) && context.limits.maxClients > 0
      ? Math.min(context.limits.maxClients, 4096)
      : 64;
  const bootstrap = createWorkerPeerBootstrap({
    recovery: context.recovery ?? null,
    recoveryPlan: context.recoveryPlan ?? null,
    maxPeers,
  });
  const namespace = context.name ?? context.roomId;
  if (bootstrap.recoveryPlan && namespace !== undefined && namespace !== bootstrap.recoveryPlan.namespace)
    throw failure('WORKER_RECOVERY_NAMESPACE_MISMATCH');
  const init = nativeWorkerPacket(
    {
      instance,
      seed: roomSeed,
      gameSetup: resolvedSetup,
      customMapSource,
      limits: context.limits ?? {},
      nativeOptions,
      ipc: config,
      recovery: bootstrap.recovery,
      recoveryPlan: bootstrap.recoveryPlan,
      recoveryPeers: bootstrap.recoveryPeers,
    },
    config.maxConfigBytes,
  ).data;
  // A reused/released lease cannot spawn an unbudgeted thread or free another live owner's slot.
  // Transition errors occur outside the constructor catch and therefore release nothing.
  if (workerLease !== null && workerLease.setPhase('starting') !== true)
    throw failure('INVALID_WORKER_LEASE');
  let worker;
  try {
    worker = new Worker(new URL('./native-worker.mjs', import.meta.url), {
      workerData: init,
      resourceLimits,
      execArgv: [],
      stdout: true,
      stderr: true,
    });
  } catch (error) {
    workerLease?.release();
    throw error;
  }
  // Do not retain an unbounded transcript. Native failures use the separately bounded error bridge.
  worker.stdout?.resume();
  worker.stderr?.resume();
  const threadId = worker.threadId;
  const pending = new Map();
  const peers = new Map();
  for (const peer of bootstrap.recoveryPeers)
    peers.set(peer.connection, { actorId: peer.actorId, epoch: peer.epoch, joined: true, paused: true });
  const heldTasks = [];
  const pendingWaiters = new Set();
  let pendingBytes = 0,
    heldBytes = 0,
    nextRequest = 0,
    lastOutput = 0,
    nextTransportEpoch = bootstrap.recoveryPeers.length,
    nextControl = 0;
  let checkpointLease = null,
    pendingControl = null,
    lastReleased = null,
    lastActivated = null,
    recoveryActivated = bootstrap.summary === null;
  let ready = false,
    closing = false,
    destroyed = false,
    fatal = null,
    termination = null;
  let startupPhase = 'worker-created';
  let startupTimer = null,
    closeTimer = null,
    cached = Object.freeze({});
  let resolveReady, rejectReady, resolveExit;
  const started = new Promise((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });
  const startupDiagnostics = new Map();
  const diagnosticKey = (error) =>
    (typeof error?.code === 'string' ? error.code : error?.name) +
    '\0' +
    (typeof error?.message === 'string' ? error.message : '');
  const publishDiagnostic = (error) => diagnostic(onError, error);
  const reportDiagnostic = (error) => {
    if (ready) {
      publishDiagnostic(error);
      return;
    }
    const key = diagnosticKey(error);
    if (!startupDiagnostics.has(key)) startupDiagnostics.set(key, error);
  };
  const flushStartupDiagnostics = (finalError = null) => {
    const finalKey = finalError === null ? null : diagnosticKey(finalError);
    for (const [key, error] of startupDiagnostics) if (key !== finalKey) publishDiagnostic(error);
    startupDiagnostics.clear();
  };
  const exited = new Promise((resolve) => {
    resolveExit = resolve;
  });

  const errorFrom = (record, fallback) =>
    failure(
      typeof record?.code === 'string' ? record.code.slice(0, 64) : fallback,
      typeof record?.message === 'string' ? record.message.slice(0, 2048) : fallback,
    );
  const settle = (id, error, result) => {
    const record = pending.get(id);
    if (!record) return;
    pending.delete(id);
    pendingBytes -= record.bytes;
    clearTimeout(record.timer);
    if (error) record.reject(error);
    else record.resolve(result);
    if (!pending.size) {
      for (const resolve of pendingWaiters) resolve();
      pendingWaiters.clear();
    }
  };
  const rejectHeld = (reason) => {
    for (const task of heldTasks.splice(0)) task.reject(reason);
    heldBytes = 0;
  };
  const flushHeld = () => {
    if (checkpointLease || closing || destroyed) return;
    for (const task of heldTasks.splice(0)) {
      heldBytes -= task.bytes;
      try {
        Promise.resolve(task.run(task.args)).then(task.resolve, task.reject);
      } catch (error) {
        task.reject(error);
      }
    }
  };
  const settleControl = (error, result) => {
    const record = pendingControl;
    if (!record) return;
    pendingControl = null;
    clearTimeout(record.timer);
    if (error) {
      if (record.kind === 'checkpoint-release' && checkpointLease?.checkpointId === record.checkpointId)
        checkpointLease.phase = 'held';
      record.reject(error);
    } else if (record.kind === 'recovery-activate') {
      recoveryActivated = true;
      lastActivated = result;
      record.resolve(result);
    } else {
      lastReleased = result;
      if (checkpointLease?.checkpointId === record.checkpointId) checkpointLease = null;
      record.resolve(result);
      flushHeld();
    }
  };
  const finishExit = (code) => {
    if (destroyed) return;
    destroyed = true;
    closing = true;
    ready = false;
    peers.clear();
    clearTimeout(startupTimer);
    clearTimeout(closeTimer);
    const reason = fatal ?? failure('ROOM_CLOSED', 'Native worker exited (' + code + ')');
    for (const id of [...pending.keys()]) settle(id, reason);
    rejectHeld(reason);
    settleControl(reason);
    checkpointLease = null;
    workerLease?.release();
    rejectReady(reason);
    resolveExit(code);
  };
  const terminate = () => {
    if (destroyed || termination) return termination;
    try {
      termination = worker.terminate();
      Promise.resolve(termination).then(finishExit, (error) => {
        // A rejected termination request is not evidence of exit. Keep reservations and the exit listener.
        reportDiagnostic(error);
      });
    } catch (error) {
      reportDiagnostic(error);
    }
    return termination;
  };
  const recordFailure = (reason) => {
    if (!reason || fatal) return;
    if (!ready && Object.isExtensible(reason)) reason.startupPhase = startupPhase;
    fatal = reason;
    flushStartupDiagnostics(reason);
    publishDiagnostic(reason);
  };
  const stop = (reason = null, force = false) => {
    recordFailure(reason);
    if (!closing) {
      closing = true;
      workerLease?.setPhase('closing');
      rejectHeld(reason ?? failure('ROOM_CLOSED'));
      clearTimeout(startupTimer);
      if (!destroyed) {
        closeTimer = setTimeout(terminate, config.closeTimeoutMs);
        closeTimer.unref?.();
        try {
          worker.postMessage({ kind: 'close', instance });
        } catch (error) {
          if (!fatal) fatal = error;
          force = true;
        }
      }
    }
    if (force) terminate();
    return exited;
  };
  const update = (stats) => {
    cached = nativeWorkerPacket(stats, 32 * 1024).data;
    if (cached.closed === true) stop();
  };
  const ack = (id, accepted, paused = false) => {
    if (destroyed) return;
    try {
      worker.postMessage({ kind: 'ack', instance, id, accepted, ...(paused ? { paused: true } : {}) });
    } catch (error) {
      stop(error, true);
    }
  };
  worker.on('message', (incoming) => {
    if (destroyed) return;
    try {
      const limit =
        incoming?.kind === 'output'
          ? config.maxOutputPacketBytes
          : incoming?.kind === 'control-result'
            ? 4096
            : 64 * 1024;
      // The Worker transport makes its own copy. Certify the public body here so the socket
      // sender can reuse that exact frozen tree after checking its own byte limit.
      const frame =
        incoming?.kind === 'output'
          ? { ...incoming, data: cloneHostData(incoming.data, { maxBytes: limit, omitUndefined: true }) }
          : incoming;
      const packet = nativeWorkerPacket(frame, limit).data;
      if (packet.instance !== instance) throw failure('WORKER_INSTANCE_MISMATCH');
      if (packet.kind === 'starting') {
        if (
          ready ||
          !nativeStartupPhaseLabel(packet.phase) ||
          ['worker-created', 'worker-online'].includes(packet.phase)
        )
          throw failure('WORKER_STARTUP_PHASE_INVALID');
        startupPhase = packet.phase;
      } else if (packet.kind === 'ready') {
        if (ready || closing) {
          if (!closing) throw failure('WORKER_DUPLICATE_READY');
          return;
        }
        update(packet.stats);
        if (closing) return;
        readWorkerRecoverySummary(packet.recovery, bootstrap.summary, maxPeers);
        ready = true;
        workerLease?.setPhase('running');
        clearTimeout(startupTimer);
        flushStartupDiagnostics();
        resolveReady();
      } else if (packet.kind === 'control-result') {
        if (!pendingControl || packet.id !== pendingControl.id) return;
        const fields = [
          'kind',
          'instance',
          'id',
          'checkpointId',
          'controlKind',
          'ok',
          packet.ok ? 'result' : 'error',
        ];
        if (
          Object.keys(packet).length !== fields.length ||
          !Object.keys(packet).every((key) => fields.includes(key)) ||
          packet.checkpointId !== pendingControl.checkpointId ||
          packet.controlKind !== pendingControl.kind ||
          typeof packet.ok !== 'boolean'
        )
          throw failure('INVALID_CHECKPOINT_CONTROL_RESULT');
        settleControl(
          packet.ok ? null : errorFrom(packet.error, 'CHECKPOINT_RELEASE_FAILED'),
          packet.ok ? readWorkerCheckpointRelease(packet.result, packet.checkpointId) : undefined,
        );
      } else if (packet.kind === 'result') {
        const record = pending.get(packet.id);
        if (!record) return;
        if (packet.stats) update(packet.stats);
        settle(
          packet.id,
          packet.ok === true ? null : errorFrom(packet.error, 'NATIVE_RPC_FAILED'),
          packet.result,
        );
      } else if (packet.kind === 'output' || packet.kind === 'diagnostic') {
        if (!Number.isSafeInteger(packet.id) || packet.id <= lastOutput)
          throw failure('WORKER_OUTPUT_SEQUENCE');
        lastOutput = packet.id;
        let accepted = false;
        let paused = false;
        if (packet.kind === 'diagnostic') {
          reportDiagnostic(errorFrom(packet.error, 'NATIVE_RUNTIME_ERROR'));
          accepted = true;
        } else if (!closing) {
          identity(packet.connection, 'connection');
          identity(packet.event, 'event');
          integer(packet.epoch, 'transport epoch', Number.MAX_SAFE_INTEGER);
          const peer = peers.get(packet.connection);
          paused = !ready || !peer || peer.paused || peer.epoch !== packet.epoch;
          try {
            const result = paused ? false : send(packet.connection, packet.event, packet.data);
            if (result && typeof result.then === 'function') {
              Promise.resolve(result).catch(reportDiagnostic);
              stop(
                failure('ASYNC_WORKER_SEND', 'context.send must synchronously admit or refuse a frame'),
                true,
              );
            } else accepted = result !== false;
          } catch (error) {
            reportDiagnostic(error);
          }
          if (!accepted && peers.get(packet.connection)?.paused) paused = true;
        }
        // Paused/obsolete frames release IPC credit but are not delivered or replayed.
        ack(packet.id, accepted, paused);
      } else if (packet.kind === 'fatal') {
        stop(errorFrom(packet.error, 'NATIVE_WORKER_STARTUP_FAILED'), true);
      } else if (packet.kind === 'closed') {
        if (packet.stats) update(packet.stats);
        // Native close may settle with pendingRemoval > 0. Actual thread destruction still follows.
        stop(packet.error ? errorFrom(packet.error, 'NATIVE_CLOSE_FAILED') : null, true);
      } else throw failure('WORKER_PROTOCOL_ERROR');
    } catch (error) {
      stop(error, true);
    }
  });
  worker.on('error', (error) => stop(error, true));
  worker.on('online', () => {
    if (!ready && !closing) startupPhase = 'worker-online';
  });
  worker.on('exit', (code) => {
    if (!closing)
      recordFailure(failure('NATIVE_WORKER_EXITED', 'Unexpected native worker exit (' + code + ')'));
    finishExit(code);
  });
  startupTimer = setTimeout(() => {
    stop(failure('NATIVE_WORKER_STARTUP_TIMEOUT'), true);
  }, config.startupTimeoutMs);
  startupTimer.unref?.();

  const rpc = (method, args, epoch = undefined) => {
    if (!ready || closing || destroyed) return Promise.reject(failure('ROOM_CLOSED'));
    if (nextRequest >= Number.MAX_SAFE_INTEGER) return Promise.reject(failure('WORKER_SEQUENCE_LIMIT'));
    let packet;
    const id = nextRequest + 1;
    try {
      packet = nativeWorkerPacket({ kind: 'rpc', instance, id, method, args, epoch }, config.maxRequestBytes);
    } catch (error) {
      return Promise.reject(error);
    }
    if (
      pending.size + heldTasks.length >= config.maxPendingTasks ||
      pendingBytes + heldBytes + packet.bytes > config.maxPendingBytes
    )
      return Promise.reject(failure('WORKER_QUEUE_FULL'));
    nextRequest = id;
    const result = new Promise((resolve, reject) => {
      const record = { resolve, reject, bytes: packet.bytes, timer: null };
      pending.set(id, record);
      pendingBytes += packet.bytes;
      if (config.requestTimeoutMs) {
        record.timer = setTimeout(() => {
          if (!closing && pending.has(id)) stop(failure('NATIVE_WORKER_RPC_TIMEOUT', method), true);
        }, config.requestTimeoutMs);
        record.timer.unref?.();
      }
      try {
        worker.postMessage(packet.data);
      } catch (error) {
        stop(error, true);
      } // Unknown delivery does not release reservations before exit.
    });
    return result;
  };
  const withCheckpointHold = (method, args, run) => {
    if (closing || destroyed) return Promise.reject(failure('ROOM_CLOSED'));
    if (!checkpointLease) {
      try {
        return Promise.resolve(run(args));
      } catch (error) {
        return Promise.reject(error);
      }
    }
    let packet;
    try {
      packet = nativeWorkerPacket({ method, args }, config.maxRequestBytes);
    } catch (error) {
      return Promise.reject(error);
    }
    // No ordinary RPC ID is spent until release; the prepare barrier may pass held calls safely.
    const reserved = checkpointLease.phase === 'preparing' ? 1 : 0;
    if (
      heldTasks.length + pending.size + reserved >= config.maxPendingTasks ||
      heldBytes + pendingBytes + packet.bytes > config.maxPendingBytes
    )
      return Promise.reject(failure('WORKER_QUEUE_FULL'));
    return new Promise((resolve, reject) => {
      heldTasks.push({ args: packet.data.args, run, bytes: packet.bytes, resolve, reject });
      heldBytes += packet.bytes;
    });
  };
  const prepareCheckpoint = (value) => {
    let request;
    try {
      request = readWorkerCheckpointRequest(value);
    } catch (error) {
      return Promise.reject(error);
    }
    if (closing || destroyed || !ready) return Promise.reject(failure('ROOM_CLOSED'));
    if (!recoveryActivated) return Promise.reject(failure('RECOVERY_NOT_ACTIVE'));
    if (checkpointLease) return Promise.reject(failure('CHECKPOINT_BUSY'));
    const lease = { checkpointId: request.checkpointId, phase: 'preparing', promise: null };
    checkpointLease = lease;
    lease.promise = (async () => {
      // Only already-sent RPCs are drained; newly admitted ordinary calls stay in the bounded hold.
      while (pending.size && !closing && !destroyed)
        await new Promise((resolve) => pendingWaiters.add(resolve));
      if (closing || destroyed) throw failure('ROOM_CLOSED');
      const result = await rpc('prepareCheckpoint', [request]);
      let receipt;
      try {
        receipt = readWorkerCheckpointReceipt(result, request, maxPeers);
      } catch (error) {
        void stop(error, true);
        throw error;
      }
      if (checkpointLease !== lease || closing || destroyed) throw failure('ROOM_CLOSED');
      lease.phase = 'held';
      return receipt;
    })().catch((error) => {
      if (checkpointLease === lease && !closing) {
        checkpointLease = null;
        flushHeld();
      }
      throw error;
    });
    return lease.promise;
  };
  const reservedControl = (kind, checkpointId) => {
    if (pendingControl) {
      if (pendingControl.kind === kind && pendingControl.checkpointId === checkpointId)
        return pendingControl.promise;
      return Promise.reject(failure('WORKER_CONTROL_BUSY'));
    }
    if (nextControl >= Number.MAX_SAFE_INTEGER) throw failure('WORKER_CONTROL_SEQUENCE_LIMIT');
    const id = ++nextControl;
    const packet = nativeWorkerPacket({ kind, instance, id, checkpointId }, 4096);
    let resolveControl, rejectControl;
    const promise = new Promise((resolve, reject) => {
      resolveControl = resolve;
      rejectControl = reject;
    });
    const record = {
      id,
      kind,
      checkpointId,
      promise,
      resolve: resolveControl,
      reject: rejectControl,
      timer: null,
    };
    pendingControl = record;
    if (kind === 'checkpoint-release') checkpointLease.phase = 'releasing';
    record.timer = setTimeout(() => {
      if (pendingControl === record && !closing)
        void stop(
          failure(
            kind === 'recovery-activate' ? 'RECOVERY_ACTIVATION_TIMEOUT' : 'CHECKPOINT_RELEASE_TIMEOUT',
          ),
          true,
        );
    }, config.requestTimeoutMs || config.closeTimeoutMs);
    record.timer.unref?.();
    try {
      worker.postMessage(packet.data);
    } catch (error) {
      void stop(error, true);
    }
    return promise;
  };
  const releaseCheckpoint = async (checkpointId) => {
    if (!isWorkerCheckpointId(checkpointId)) throw failure('INVALID_CHECKPOINT_ID');
    if (closing || destroyed || !ready) throw failure('ROOM_CLOSED');
    if (!checkpointLease) {
      if (lastReleased?.checkpointId === checkpointId) return lastReleased;
      throw failure('CHECKPOINT_NOT_HELD');
    }
    if (checkpointLease.checkpointId !== checkpointId) throw failure('CHECKPOINT_NOT_HELD');
    if (checkpointLease.phase === 'preparing') await checkpointLease.promise;
    if (closing || destroyed || !checkpointLease) throw failure('ROOM_CLOSED');
    if (checkpointLease.checkpointId !== checkpointId) throw failure('CHECKPOINT_NOT_HELD');
    return reservedControl('checkpoint-release', checkpointId);
  };
  const activateRecovery = async () => {
    if (closing || destroyed || !ready) throw failure('ROOM_CLOSED');
    if (!bootstrap.summary) return false;
    if (recoveryActivated) return lastActivated;
    if (checkpointLease) throw failure('CHECKPOINT_BUSY');
    return reservedControl('recovery-activate', bootstrap.summary.checkpointId);
  };
  try {
    await started;
  } catch (error) {
    await stop(error, true);
    throw error;
  }
  return Object.freeze({
    get closed() {
      return closing || destroyed || cached.closed === true;
    },
    get size() {
      return destroyed ? 0 : cached.size;
    },
    get revision() {
      return cached.revision;
    },
    get recoverySummary() {
      return bootstrap.summary;
    },
    stats: () =>
      Object.freeze({
        ...cached,
        size: destroyed ? 0 : cached.size,
        closed: closing || destroyed || cached.closed === true,
        workerReady: ready,
        workerExited: destroyed,
        workerThreadId: threadId,
        workerResourceLimits: resourceLimits,
        pendingRpcTasks: pending.size,
        pendingRpcBytes: pendingBytes,
        checkpointHeld: checkpointLease !== null,
        heldRpcTasks: heldTasks.length,
        heldRpcBytes: heldBytes,
        pendingCheckpointControls: Number(pendingControl !== null),
        recoveryActivated,
      }),
    connect: (connection, name = '', creation = {}) => {
      let profile;
      try {
        profile = normalizePlayerCreation(creation);
      } catch (error) {
        return Promise.reject(error);
      }
      return withCheckpointHold('connect', [connection, name, profile], ([connection, name, profile]) => {
        try {
          identity(connection, 'connection');
          if (typeof name !== 'string' || name.length > 256) throw failure('INVALID_WORKER_ARGUMENT', 'name');
          if (peers.has(connection)) throw failure('DUPLICATE_CONNECTION');
          if (nextTransportEpoch >= Number.MAX_SAFE_INTEGER) throw failure('WORKER_EPOCH_LIMIT');
        } catch (error) {
          return Promise.reject(error);
        }
        const peer = { epoch: ++nextTransportEpoch, paused: false, joined: false };
        peers.set(connection, peer);
        return rpc('connect', [connection, name, profile], peer.epoch).then(
          (result) => {
            if (typeof result === 'string') peer.joined = true;
            else if (peers.get(connection) === peer) peers.delete(connection);
            return result;
          },
          (error) => {
            if (peers.get(connection) === peer) peers.delete(connection);
            throw error;
          },
        );
      });
    },
    disconnect: (connection) =>
      withCheckpointHold('disconnect', [connection], ([connection]) => {
        try {
          identity(connection, 'connection');
        } catch (error) {
          return Promise.reject(error);
        }
        peers.delete(connection);
        return rpc('disconnect', [connection]);
      }),
    sessionState: (connection) =>
      withCheckpointHold('sessionState', [connection], ([connection]) => {
        try {
          identity(connection, 'connection');
        } catch (error) {
          return Promise.reject(error);
        }
        return rpc('sessionState', [connection]);
      }),
    suspend: (connection) => {
      try {
        identity(connection, 'connection');
        const peer = peers.get(connection);
        if (!peer?.joined || closing || destroyed) return Promise.resolve(false);
        if (peer.paused) return Promise.resolve(true);
        if (nextTransportEpoch >= Number.MAX_SAFE_INTEGER) throw failure('WORKER_EPOCH_LIMIT');
        peer.epoch = ++nextTransportEpoch;
        peer.paused = true;
        // Reserved small transport control: it cannot wait behind the operation being disconnected.
        worker.postMessage({ kind: 'pause', instance, connection, epoch: peer.epoch });
        return Promise.resolve(true);
      } catch (error) {
        stop(error, true);
        return Promise.reject(error);
      }
    },
    resume: (connection) =>
      withCheckpointHold('resume', [connection], ([connection]) => {
        try {
          identity(connection, 'connection');
          const peer = peers.get(connection);
          if (!peer?.joined) return Promise.resolve({ ok: false, code: 'GONE' });
          if (nextTransportEpoch >= Number.MAX_SAFE_INTEGER) throw failure('WORKER_EPOCH_LIMIT');
          peer.epoch = ++nextTransportEpoch;
          peer.paused = false;
          const epoch = peer.epoch;
          return rpc('resume', [connection], epoch).catch((error) => {
            if (peers.get(connection) === peer && peer.epoch === epoch) peer.paused = true;
            throw error;
          });
        } catch (error) {
          return Promise.reject(error);
        }
      }),
    message(connection, event, data) {
      const epoch = peers.get(connection)?.epoch;
      return withCheckpointHold(
        'message',
        data === undefined ? [connection, event] : [connection, event, data],
        ([connection, event, data]) => {
          try {
            identity(connection, 'connection');
            identity(event, 'event');
          } catch (error) {
            return Promise.reject(error);
          }
          return rpc('message', data === undefined ? [connection, event] : [connection, event, data], epoch);
        },
      );
    },
    configureGameSetup: (setup) => rpc('configureGameSetup', [normalizeGameSetup(setup)]),
    tick: () => withCheckpointHold('tick', [], () => rpc('tick', [])),
    idle: () =>
      withCheckpointHold('idle', [], () => (pending.size ? Promise.resolve(false) : rpc('idle', []))),
    prepareCheckpoint,
    releaseCheckpoint,
    activateRecovery,
    close: () => stop(),
  });
}
