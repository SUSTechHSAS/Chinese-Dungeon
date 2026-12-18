import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as schedule, clearTimeout as cancel } from 'node:timers';
import { createGame } from '../src/application/create-game.js';
import { getLocalActor } from '../src/application/actor-directory.js';
import { createWorldActorsApi } from '../src/application/world-actors.js';
import { createRuntimeStateCapture } from '../src/application/host-state-projector.js';
import { getLocalGameRestorationPorts } from '../src/application/game-restoration.js';
import { getLocalFloorRestorationPorts } from '../src/application/floor-restoration.js';
import {
  beginGameRestore,
  restoreGameGraph,
  finishGameRestore,
} from '../src/persistence/game-restoration.js';
import { activateSavedGameFloor } from '../src/persistence/game-save-world.js';
import { restoreFloor } from '../src/persistence/floor-restoration.js';
import { generateLevelSignatureWithRuntime } from '../src/application/level-signatures.js';
import { customMapStairIdentity } from '../src/features/world/stair-placeholder-identity.js';
import { isCustomMapSummary } from '../src/features/network/custom-map.js';
import { readCustomMapText, prepareCustomMapSave } from './custom-map.mjs';
import { readHostCheckpoint, checkpointEngineIsObserver } from '../src/persistence/host-checkpoint.js';
import { createRuntimeRoom } from '../src/application/runtime-host.js';
import { createNodePlatform } from '../src/platform/node.js';
import { createRecoveryStore } from './checkpoint-store.mjs';
import { NATIVE_HOST_LIMIT_NAMES, readServerOptionRecord } from './server-options.mjs';
import { normalizeGameSetup, normalizePlayerCreation } from '../src/features/network/game-setup.js';
import {
  loadRecoveryRoom,
  readRecoveryLocator,
  readRecoveryRoom,
  readCheckpointRequest,
  prepareRecoveryRoom,
} from './recovery-data.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// These orders contain ONLY browser-side effects; no state, native type, pool or rule is skipped.
const presentationInitializers = new Set([174, 1077, 1092, 1093, 1094, 1095, 1098]);
const hostLimitNames = new Set(NATIVE_HOST_LIMIT_NAMES);
let viewHtml;
const trustedNativeRooms = new WeakMap();
// Only genuine headless bootstrap can write this receipt, before a trusted initializer runs.
// A cave's bounded fallback may change the active floor generator, not its opening intent.
const nativeBootstrapResults = new WeakMap();

function errorWith(code, cause) {
  return Object.assign(new Error(code, cause ? { cause } : undefined), { code });
}
function report(onError, error) {
  try {
    onError(error);
  } catch {
    /* Diagnostics do not grant engine authority. */
  }
}
function positive(value, maximum, name) {
  if (!Number.isSafeInteger(value) || value < 1 || value > maximum) throw errorWith('INVALID_' + name);
  return value;
}

/** Read and expand the same local view fragments as the build, without executing HTML scripts. */
async function readNativeView() {
  if (!viewHtml)
    viewHtml = (async () => {
      const html = await readFile(resolve(root, 'src/ui/index.template.html'), 'utf8');
      const include = /<!-- @include (.*?) -->/g;
      const fragments = await Promise.all(
        [...html.matchAll(include)].map(([, name]) => {
          const path = resolve(root, name);
          if (!path.startsWith(root + sep)) throw errorWith('INVALID_LOCAL_VIEW_INCLUDE');
          return readFile(path, 'utf8');
        }),
      );
      let index = 0;
      return html.replace(include, () => fragments[index++]);
    })();
  return viewHtml;
}

const offlineTransport = () => ({
  get socket() {
    return null;
  },
  get connected() {
    return false;
  },
  connect() {
    throw errorWith('HEADLESS_CLIENT_NETWORK_DISABLED');
  },
  send() {
    throw errorWith('HEADLESS_CLIENT_NETWORK_DISABLED');
  },
  on() {
    throw errorWith('HEADLESS_CLIENT_NETWORK_DISABLED');
  },
  disconnect() {},
});

/** Own the original game types/generator in Node; there is no mock dungeon or browser singleton. */
export async function createHeadlessGame(options = {}) {
  return bootstrapHeadlessGame(options);
}

// Only the private room loader owns a freshly validated world. The public entry
// still requires bounded JSON text, and the native restore checks it before use.
async function bootstrapHeadlessGame(options, loadedWorld = null) {
  let {
    seed = null,
    gameSetup = null,
    checkpoint = null,
    customMap = null,
    width = 1280,
    height = 720,
    platformLimits = {},
    onError = () => {},
    onProgress = () => {},
    dispatchCallback = (callback) => callback(),
  } = readServerOptionRecord(
    options,
    [
      'seed',
      'gameSetup',
      'checkpoint',
      'customMap',
      'width',
      'height',
      'platformLimits',
      'onError',
      'onProgress',
      'dispatchCallback',
    ],
    'INVALID_NATIVE_OPTIONS',
  );
  if (
    (seed !== null && (typeof seed !== 'string' || !seed.trim() || seed.length > 128)) ||
    (checkpoint !== null && typeof checkpoint !== 'string') ||
    typeof onError !== 'function' ||
    typeof onProgress !== 'function' ||
    typeof dispatchCallback !== 'function'
  )
    throw errorWith('INVALID_NATIVE_OPTIONS');
  positive(width, 8192, 'VIEW_WIDTH');
  positive(height, 8192, 'VIEW_HEIGHT');
  const requestedSetup = normalizeGameSetup(gameSetup);
  if (customMap !== null) {
    customMap = readServerOptionRecord(customMap, ['serialized', 'summary'], 'CUSTOM_MAP_INVALID_SOURCE');
    if (!isCustomMapSummary(customMap.summary) || typeof customMap.serialized !== 'string')
      throw errorWith('CUSTOM_MAP_INVALID_SOURCE');
    if (checkpoint !== null || requestedSetup !== null || seed !== null)
      throw errorWith('CUSTOM_MAP_OPENING_CONFLICT');
  }
  if (checkpoint !== null && requestedSetup !== null) throw errorWith('NATIVE_CHECKPOINT_SETUP_FORBIDDEN');
  const configuredSeed = seed ?? requestedSetup?.seed ?? null;
  if (
    requestedSetup?.dailyChallenge &&
    (configuredSeed === null || (requestedSetup.seed !== null && configuredSeed !== requestedSetup.seed))
  )
    throw errorWith('INVALID_GAME_SETUP');
  // Re-check operator seed overrides before opening a platform; Workers never select a new daily date.
  if (requestedSetup !== null && configuredSeed !== null)
    normalizeGameSetup({ ...requestedSetup, seed: configuredSeed });
  const saved = loadedWorld ?? (checkpoint === null ? null : readHostCheckpoint(checkpoint));
  if (saved && !checkpointEngineIsObserver(saved)) throw errorWith('NATIVE_CHECKPOINT_REQUIRES_OBSERVER');
  if (saved && seed !== null && seed !== saved.game.当前游戏种子)
    throw errorWith('NATIVE_CHECKPOINT_SEED_MISMATCH');
  const html = await readNativeView();
  onProgress('native-runtime-started');
  const platform = createNodePlatform({
    html,
    width,
    height,
    limits: platformLimits,
    onError,
    dispatchCallback,
  });
  let runtime;
  try {
    runtime = createGame({
      platform,
      transport: offlineTransport(),
      legacyGlobals: false,
      localIsObserver: true,
      initializerPolicy: (order) => !presentationInitializers.has(order),
      extensions: [
        {
          beforeInstall(game) {
            game.headless = true;
            // The canvas paint and browser loop are presentation only in this composition.
            // The server schedules the original world-turn rule separately on its authority.
            for (const name of [
              '绘制',
              '绘制小地图',
              '动画帧',
              'animateBackground',
              '显示通知',
              '添加日志',
              '显示HUD',
              '触发HUD显示',
            ])
              game.decorateBinding(name, () => () => undefined);
          },
        },
      ],
    });
    onProgress('native-game-installed');
    // Reset BEFORE creating a host: reset retires an existing authority and its generation.
    runtime.rules.lifecycle.重置所有游戏状态.call(undefined);
    if (saved) {
      // Explicit offline loading hydrates an isolated, disposable candidate.
      // No room, socket, old protocol ledger or transport is published here.
      // Decode/bind failure disposes the candidate; it never silently generates
      // a replacement world or mutates another live server runtime.
      createWorldActorsApi(runtime).restoreCheckpoint(checkpoint);
      onProgress('native-checkpoint-restored');
      runtime.state.game.上次自动回合时间 = platform.now();
      return runtime;
    }
    runtime.rules.canvas.初始化canvas.call(undefined);
    const game = runtime.state.game,
      actor = getLocalActor(runtime);
    if (customMap !== null) {
      const level = readCustomMapText(customMap.serialized);
      if (level.游戏版本 > runtime.data.游戏版本) throw errorWith('CUSTOM_MAP_NEWER_GAME_VERSION');
      if (level.isPublished === true) {
        const unsigned = { ...level };
        delete unsigned.signature;
        if ((await generateLevelSignatureWithRuntime(runtime, JSON.stringify(unsigned))) !== level.signature)
          throw errorWith('CUSTOM_MAP_INVALID_SIGNATURE');
      }
      // Unknown records must fail the candidate instead of the legacy decoder silently omitting them.
      const records = [level.所有地牢层数据];
      while (records.length) {
        const value = records.pop();
        if (!value || typeof value !== 'object') continue;
        if (
          typeof value.类名 === 'string' &&
          value.配置 &&
          value.类名 !== 'Object' &&
          typeof runtime.registry.constructors[value.类名] !== 'function'
        )
          throw errorWith('CUSTOM_MAP_UNKNOWN_NATIVE_TYPE');
        records.push(...Object.values(value));
      }
      const { save, playerDefaults } = prepareCustomMapSave(level);
      const base = getLocalGameRestorationPorts(runtime);
      const ports = Object.create(base, {
        effects: {
          value: {
            ...base.effects,
            getRestoreFloor: () => (number, floor, items, symbols) => {
              const attached = new Set(
                floor.序列化地牢格子
                  .flatMap((row) => row.map((cell) => cell.关联怪物索引))
                  .filter(Number.isSafeInteger),
              );
              return restoreFloor(
                Object.create(getLocalFloorRestorationPorts(runtime), {
                  shouldAttachMonster: {
                    value: (monster, index) => attached.has(index) && monster.当前生命值 > 0,
                  },
                }),
                number,
                floor,
                items,
                symbols,
              );
            },
          },
        },
      });
      if (!beginGameRestore(ports, save)) throw errorWith('CUSTOM_MAP_RESTORE_FAILED');
      save.当前游戏种子 = save.当前游戏种子 || platform.now().toString();
      game.当前游戏种子 = save.当前游戏种子;
      runtime.rules.random.初始化随机数生成器.call(undefined, game.当前游戏种子);
      runtime.rules.spawning.生成怪物引入计划.call(undefined);
      const items = restoreGameGraph(ports, save, true);
      if (runtime.state.world.所有地牢层.size !== Object.keys(save.所有地牢层数据).length)
        throw errorWith('CUSTOM_MAP_RESTORE_FAILED');
      activateSavedGameFloor(ports, save, true);
      finishGameRestore(ports, save, true, items);
      for (const [number, floor] of runtime.state.world.所有地牢层) {
        const source = save.所有地牢层数据[number],
          grid = floor.地牢数组;
        if (
          floor.所有怪物.length !== source.序列化怪物列表.length ||
          grid.length !== source.序列化地牢格子.length ||
          !grid.every(
            (row) =>
              row.length === grid.length &&
              row.every((cell) => cell instanceof runtime.types.单元格 && typeof cell.关联怪物 !== 'number'),
          )
        )
          throw errorWith('CUSTOM_MAP_INCOMPLETE_NATIVE_GRAPH');
        for (let y = 0; y < grid.length; y++)
          for (let x = 0; x < grid.length; x++) {
            const cell = grid[y][x];
            if ([runtime.data.单元格类型.楼梯上楼, runtime.data.单元格类型.楼梯下楼].includes(cell.类型)) {
              const stair = cell.关联物品;
              if (Object.getPrototypeOf(stair ?? {}) !== Object.prototype)
                throw errorWith('CUSTOM_MAP_INVALID_STAIRS');
              Object.assign(stair, {
                x,
                y,
                唯一标识: Symbol.for(customMapStairIdentity(cell.类型, number, x, y).slice(7, -1)),
                使用: () => false,
              });
            }
          }
      }
      game.联机开局配置 = null;
      game.联机自制地图 = structuredClone(customMap.summary);
      game.联机自制地图玩家 = playerDefaults;
      game.是否是自定义关卡 = true;
      game.是否为教程层 = false;
      game.最高教程阶段 = 6;
      game.游戏开始时间 = platform.now();
      runtime.rules.menu.隐藏主菜单.call(undefined);
      game.上次自动回合时间 = platform.now();
      // Both client publication and restart-free disk continuation must work before the room is exposed.
      createRuntimeStateCapture(runtime)([]);
      createWorldActorsApi(runtime).saveCheckpoint();
      return runtime;
    }
    game.程序生成配方列表 = [];
    game.已发现的程序生成配方 = [];
    if (requestedSetup !== null) {
      game.自定义游戏设置 = { ...requestedSetup.settings };
      runtime.state.world.地牢生成方式 = requestedSetup.generator;
    }
    game.当前游戏种子 = configuredSeed ?? randomUUID();
    game.联机开局配置 =
      requestedSetup === null ? null : normalizeGameSetup({ ...requestedSetup, seed: game.当前游戏种子 });
    runtime.rules.random.初始化随机数生成器.call(undefined, game.当前游戏种子);
    runtime.rules.spawning.生成怪物引入计划.call(undefined);
    runtime.rules.tutorial.重置玩家状态.call(undefined, actor);
    game.游戏开始时间 = platform.now();
    game.最高教程阶段 = 6;
    runtime.state.world.当前层数 = 0;
    await runtime.rules.generation.生成地牢.call(undefined);
    // Generation needs a world origin, but that origin never becomes a physical player.
    // In particular do not run the observer's landing, pickup, movement or resource phases.
    actor.position.x = actor.spawnPosition.x;
    actor.position.y = actor.spawnPosition.y;
    runtime.rules.menu.隐藏主菜单.call(undefined);
    game.上次自动回合时间 = platform.now();
    const world = runtime.state.world;
    if (
      !Number.isSafeInteger(world.地牢大小) ||
      world.地牢大小 < 1 ||
      world.地牢大小 > 512 ||
      world.地牢.length !== world.地牢大小 ||
      !world.地牢.every(
        (row) =>
          Array.isArray(row) &&
          row.length === world.地牢大小 &&
          row.every((cell) => cell instanceof runtime.types.单元格),
      )
    )
      throw errorWith('INVALID_NATIVE_GENERATION');
    nativeBootstrapResults.set(
      runtime,
      Object.freeze({
        gameSetup: game.联机开局配置,
        activeGenerator: world.地牢生成方式,
      }),
    );
    return runtime;
  } catch (error) {
    if (runtime) runtime.dispose();
    else platform.dispose();
    throw error;
  }
}

/** The default Worker composition never accepts a caller's bootstrap callback. */
export async function createNativeRuntimeRoom(options = {}) {
  return composeNativeRuntimeRoom(options);
}

/** Local-only native composition, with the same production FIFO, timers and savepoint lease.
 * The trusted initializer runs once after genuine floor0 bootstrap and before Host birth.
 * Neither the initializer nor this room brand is serialized into worker/client configuration.
 */
export async function createTrustedNativeRuntimeRoom({ initialize, ...options } = {}) {
  if (typeof initialize !== 'function' || options.recovery != null || options.recoveryData != null)
    throw errorWith('INVALID_TRUSTED_NATIVE_OPTIONS');
  const configuration = Object.freeze({
    width: options.width ?? 1280,
    height: options.height ?? 720,
    turnMode: options.turnMode ?? 'realtime',
    platformLimits: Object.freeze({ ...(options.platformLimits ?? {}) }),
  });
  const native = await composeNativeRuntimeRoom({ ...options, ...configuration }, initialize);
  trustedNativeRooms.set(
    native,
    Object.freeze({
      ...configuration,
      seed: native.stats.seed,
      gameSetup: native.stats.gameSetup,
      limits: Object.freeze({ ...(options.limits ?? {}) }),
    }),
  );
  return native;
}

/** The server proves both production composition and cold-recovery configuration compatibility. */
export function isTrustedNativeRuntimeRoom(room, expected = {}, context = {}) {
  const configuration = trustedNativeRooms.get(room);
  if (
    !configuration ||
    configuration.width !== (expected.width ?? 1280) ||
    configuration.height !== (expected.height ?? 720) ||
    configuration.turnMode !== (expected.turnMode ?? 'realtime')
  )
    return false;
  if (context.seed != null && (configuration.seed !== context.seed || room.stats.seed !== context.seed))
    return false;
  if (context.gameSetup != null) {
    try {
      const expectedSetup = normalizeGameSetup({
        ...context.gameSetup,
        seed: context.seed ?? configuration.seed,
      });
      if (
        JSON.stringify(configuration.gameSetup) !== JSON.stringify(expectedSetup) ||
        JSON.stringify(room.stats.gameSetup) !== JSON.stringify(expectedSetup)
      )
        return false;
    } catch {
      return false;
    }
  }
  const sameLimits = (actual, supplied) => {
    const keys = new Set([...Object.keys(actual), ...Object.keys(supplied)]);
    return [...keys].every((key) => actual[key] === supplied[key]);
  };
  return (
    sameLimits(configuration.platformLimits, expected.platformLimits ?? {}) &&
    sameLimits(configuration.limits, context.limits ?? {})
  );
}

/**
 * A self-initializing native room. All independent game timer callbacks use the host FIFO.
 * A timer awaited by the currently active task is its continuation, so it executes in that
 * task's AsyncLocalStorage scope instead of deadlocking behind itself on the same FIFO.
 */
async function composeNativeRuntimeRoom(
  {
    send,
    seed = null,
    gameSetup = null,
    customMap = null,
    limits = {},
    onError = () => {},
    onProgress = () => {},
    onRecovery = null,
    width = 1280,
    height = 720,
    platformLimits = {},
    turnMode = 'realtime',
    tickIntervalMs = null,
    recovery = null,
    recoveryData = null,
    deliveryBoundary = null,
    cancelDelivery = null,
  } = {},
  initialize = null,
) {
  if (
    typeof send !== 'function' ||
    typeof onError !== 'function' ||
    typeof onProgress !== 'function' ||
    (onRecovery !== null && typeof onRecovery !== 'function') ||
    !limits ||
    typeof limits !== 'object' ||
    Array.isArray(limits) ||
    !['realtime', 'turn-based'].includes(turnMode) ||
    (tickIntervalMs !== null &&
      (!Number.isSafeInteger(tickIntervalMs) || tickIntervalMs < 1 || tickIntervalMs > 60000)) ||
    !(
      (deliveryBoundary === null && cancelDelivery === null) ||
      (typeof deliveryBoundary === 'function' && typeof cancelDelivery === 'function')
    )
  )
    throw errorWith('INVALID_NATIVE_OPTIONS');
  const requestedSetup = normalizeGameSetup(gameSetup);
  if ((recovery !== null || recoveryData !== null) && requestedSetup !== null)
    throw errorWith('RECOVERY_GAME_SETUP_FORBIDDEN');
  if (customMap !== null && (recovery !== null || recoveryData !== null || requestedSetup !== null))
    throw errorWith('CUSTOM_MAP_OPENING_CONFLICT');
  const hostLimits = {};
  for (const [key, value] of Object.entries(limits)) {
    if (!hostLimitNames.has(key)) throw errorWith('INVALID_NATIVE_LIMIT_' + key);
    hostLimits[key] = positive(value, key.endsWith('Bytes') ? 64 * 1024 * 1024 : 100000, key);
  }
  if (recovery === null && recoveryData !== null) throw errorWith('INVALID_RECOVERY_LOCATOR');
  const locator = recovery === null ? null : readRecoveryLocator(recovery);
  let saved =
    locator === null
      ? null
      : recoveryData === null
        ? await loadRecoveryRoom(locator)
        : readRecoveryRoom(JSON.stringify(recoveryData));
  if (saved && saved.namespace !== locator.roomKey) throw errorWith('RECOVERY_ROOM_MISMATCH');
  // Verify the worker's peer plan before constructing a game. Only detached
  // binding metadata crosses this callback, never the mutable world or ledger.
  if (onRecovery)
    onRecovery(
      saved
        ? {
            checkpointId: saved.checkpointId,
            namespace: saved.namespace,
            bindingDigest: saved.bindingDigest,
            ledger: { revision: saved.ledger.revision },
            bindings: saved.bindings.map(({ connection, actorId }) => ({ connection, actorId })),
          }
        : null,
    );
  const recoverySummary = saved
    ? Object.freeze({
        checkpointId: saved.checkpointId,
        bindingDigest: saved.bindingDigest,
        count: saved.bindings.length,
        revision: saved.ledger.revision,
      })
    : null;
  // The validated candidate owns its data; do not retain the caller's full
  // serialized floor tree in the long-lived room's closure as well.
  recoveryData = null;
  const scopes = new AsyncLocalStorage();
  let runtime,
    room,
    stopped = false,
    closing = null,
    cadenceTimer = null,
    ticking = false,
    lastAttempt = 0;
  let recoveryPaused = saved !== null,
    checkpointPreparing = false,
    checkpointLease = null,
    preparationTask = null,
    drainingHeld = false;
  const held = [];
  const defer = (work) => {
    if (held.length >= 4096) return Promise.reject(errorWith('NATIVE_CHECKPOINT_HOLD_LIMIT'));
    return new Promise((resolve, reject) => held.push({ work, resolve, reject }));
  };
  const drainHeld = async () => {
    if (drainingHeld || recoveryPaused || checkpointPreparing || checkpointLease) return;
    drainingHeld = true;
    try {
      while (held.length && !recoveryPaused && !checkpointPreparing && !checkpointLease) {
        const task = held.shift();
        try {
          task.resolve(await task.work());
        } catch (error) {
          task.reject(error);
        }
      }
    } finally {
      drainingHeld = false;
    }
  };
  const admitted = (work) =>
    recoveryPaused || checkpointPreparing || checkpointLease || drainingHeld ? defer(work) : work();
  let asynchronousFailure = null;
  const settleVisuals = () => {
    for (const actor of runtime?.players.list() ?? []) {
      const animation = actor.playerAnimation;
      if (!animation?.正在动画) continue;
      animation.正在动画 = false;
      animation.视觉X = animation.目标逻辑X = actor.position.x;
      animation.视觉Y = animation.目标逻辑Y = actor.position.y;
    }
  };
  const runTask = (task) => {
    const scope = { active: true };
    return scopes.run(scope, async () => {
      settleVisuals();
      try {
        return await task();
      } finally {
        settleVisuals();
        scope.active = false;
      }
    });
  };
  const fail = (error) => {
    asynchronousFailure ??= error;
    report(onError, error);
    if (room && !stopped) void close().catch((failure) => report(onError, failure));
  };
  const dispatchCallback = (callback, metadata) => {
    // A close stops new work, but an already-running task must be allowed to resolve
    // the continuation it is actually awaiting before the room can release capacity.
    if (scopes.getStore()?.active) return callback();
    const cancelCallback = () => {
      const platform = runtime?.platform;
      if (metadata?.kind === 'animationFrame') platform?.cancelAnimationFrame(metadata.id);
      else if (metadata?.kind === 'afterFrame') platform?.cancelAfterFrame(metadata.id);
      else platform?.clearTimeout(metadata?.id);
      return undefined;
    };
    return admitted(() => {
      if (stopped) return cancelCallback();
      if (!room) return callback();
      const host = runtime.nativeHost;
      if (!host || host.closed) return cancelCallback();
      let entered = false;
      return host
        .run(() => {
          entered = true;
          return callback();
        })
        .then((result) => {
          if (!entered && !stopped) throw errorWith('NATIVE_CALLBACK_' + (result?.code ?? 'NOT_EXECUTED'));
          return result;
        });
    });
  };
  runtime = await runTask(() =>
    bootstrapHeadlessGame(
      {
        seed,
        gameSetup: requestedSetup,
        checkpoint: saved ? JSON.stringify(saved.world) : null,
        customMap,
        width,
        height,
        platformLimits,
        onError: fail,
        onProgress,
        dispatchCallback,
      },
      saved?.world,
    ),
  );
  customMap = null;
  if (initialize !== null) {
    try {
      if (runtime.nativeHost || runtime.disposed) throw errorWith('TRUSTED_NATIVE_NOT_FRESH');
      await runTask(() => initialize(runtime));
      if (
        runtime.nativeHost ||
        runtime.disposed ||
        runtime.players.localIsObserver !== true ||
        runtime.state.network?.联机模式
      )
        throw errorWith('TRUSTED_NATIVE_NOT_FRESH');
    } catch (error) {
      runtime.dispose();
      throw error;
    }
  }
  if (asynchronousFailure) {
    runtime.dispose();
    throw asynchronousFailure;
  }
  try {
    if (requestedSetup !== null) {
      const game = runtime.state.game;
      const bootstrap = nativeBootstrapResults.get(runtime);
      const expectedSetup = normalizeGameSetup({ ...requestedSetup, seed: game.当前游戏种子 });
      const actualSetup = normalizeGameSetup({
        ...expectedSetup,
        settings: game.自定义游戏设置,
      });
      if (
        !bootstrap ||
        JSON.stringify(bootstrap.gameSetup) !== JSON.stringify(expectedSetup) ||
        runtime.state.world.地牢生成方式 !== bootstrap.activeGenerator ||
        JSON.stringify(actualSetup) !== JSON.stringify(expectedSetup) ||
        JSON.stringify(game.联机开局配置) !== JSON.stringify(expectedSetup)
      )
        throw errorWith('NATIVE_GAME_SETUP_MISMATCH');
    }
    if (tickIntervalMs !== null) runtime.state.game.自动回合间隔 = tickIntervalMs;
    room = createRuntimeRoom(runtime, {
      ...hostLimits,
      send,
      deliveryBoundary,
      onError: fail,
      runTask,
      automaticTurns: true,
      turnMode,
      disposeRuntimeOnClose: true,
    });
    if (saved) room.adoptRestoredSessions(saved.ledger, saved.bindings);
    // Native floors, actors and the adopted protocol ledger now own all live
    // state. The public recovery receipt needs only the small frozen summary.
    saved = null;
  } catch (error) {
    runtime.dispose();
    throw error;
  }
  const clearCadence = () => {
    if (cadenceTimer !== null) cancel(cadenceTimer);
    cadenceTimer = null;
  };
  const arm = () => {
    clearCadence();
    if (
      stopped ||
      recoveryPaused ||
      checkpointPreparing ||
      checkpointLease ||
      room.closed ||
      room.stats.endingActive ||
      ticking ||
      turnMode !== 'realtime' ||
      !['游戏中', '图鉴', '编辑器游玩'].includes(runtime.state.game.游戏状态)
    )
      return;
    const interval = runtime.state.game.自动回合间隔;
    if (!Number.isFinite(interval) || interval < 1 || interval > 60000)
      return fail(errorWith('INVALID_NATIVE_CADENCE'));
    const remaining =
      Math.max(runtime.state.game.上次自动回合时间, lastAttempt) + interval - runtime.platform.now();
    const delay = room.size ? Math.max(1, remaining) : Math.max(interval, 1000);
    // This is the authority scheduler itself, not a native gameplay callback. It enqueues
    // room.tick directly and never awaits another host task from inside a host task.
    cadenceTimer = schedule(() => {
      cadenceTimer = null;
      if (stopped || room.closed) return;
      lastAttempt = runtime.platform.now();
      ticking = true;
      room
        .tick()
        .catch(fail)
        .finally(() => {
          ticking = false;
          arm();
        });
    }, delay);
  };
  function close() {
    if (closing) return closing;
    stopped = true;
    // A pending publication may precede prepareCheckpoint on the Host FIFO. Cancel
    // its independent credit wait BEFORE awaiting preparation or a capture-hold lease.
    try {
      cancelDelivery?.();
    } catch (error) {
      report(onError, error);
    }
    clearCadence();
    closing = Promise.resolve(preparationTask)
      .catch(() => undefined)
      .then(async () => {
        recoveryPaused = false;
        checkpointPreparing = false;
        checkpointLease?.release();
        checkpointLease = null;
        // Cancel retained native callbacks before disposing the platform. They must settle their budgets.
        await drainHeld();
        return room.close();
      })
      .finally(() => scopes.disable());
    return closing;
  }
  const prepareCheckpoint = (value) => {
    if (stopped || room.closed) return Promise.reject(errorWith('ROOM_CLOSED'));
    if (preparationTask || checkpointLease || recoveryPaused || drainingHeld)
      return Promise.reject(errorWith('CHECKPOINT_BUSY'));
    let request;
    try {
      request = readCheckpointRequest(value);
    } catch (error) {
      return Promise.reject(error);
    }
    checkpointPreparing = true;
    clearCadence();
    preparationTask = (async () => {
      let store;
      try {
        const lease = await room.captureCheckpoint();
        if (typeof lease?.release !== 'function') throw errorWith(lease?.code ?? 'CHECKPOINT_CAPTURE_FAILED');
        if (stopped || room.closed) {
          lease.release();
          throw errorWith('ROOM_CLOSED');
        }
        checkpointLease = { ...lease, checkpointId: request.checkpointId };
        const { serialized, bindingDigest } = prepareRecoveryRoom({
          ...lease.value,
          checkpointId: request.checkpointId,
          namespace: request.roomKey,
          capturedAt: request.capturedAt,
        });
        store = await createRecoveryStore({ directory: request.directory });
        const receipt = await store.write({ roomKey: request.roomKey, serialized });
        return Object.freeze({
          checkpointId: request.checkpointId,
          roomKey: request.roomKey,
          id: receipt.id,
          bindingDigest,
          count: lease.value.bindings.length,
          revision: lease.value.ledger.revision,
        });
      } catch (error) {
        checkpointLease?.release();
        checkpointLease = null;
        // Native validator messages may contain private item/actor labels; only a bounded code crosses IPC.
        throw errorWith(typeof error.code === 'string' ? error.code : 'CHECKPOINT_CAPTURE_FAILED');
      } finally {
        if (store) await store.close();
        checkpointPreparing = false;
        preparationTask = null;
        if (!checkpointLease) {
          void drainHeld();
          arm();
        }
      }
    })();
    return preparationTask;
  };
  const releaseCheckpoint = (checkpointId) => {
    if (!checkpointLease || checkpointLease.checkpointId !== checkpointId || checkpointPreparing)
      return false;
    const lease = checkpointLease;
    checkpointLease = null;
    const released = lease.release();
    void drainHeld();
    arm();
    return released;
  };
  runtime.onDispose(() => {
    stopped = true;
    try {
      cancelDelivery?.();
    } catch (error) {
      report(onError, error);
    }
    clearCadence();
  });
  arm();
  return Object.freeze({
    get recoverySummary() {
      return recoverySummary;
    },
    async activateRecovery() {
      if (!recoveryPaused) return false;
      if (stopped || room.closed) throw errorWith('ROOM_CLOSED');
      // Expired restored bodies are retired while still paused. Reconcile the
      // real remaining quorum on the original Host FIFO before releasing input.
      const activated = await room.activateTeamRecovery();
      if (activated?.ok === false) throw errorWith(activated.code ?? 'TEAM_RECOVERY_ACTIVATION_FAILED');
      if (stopped || room.closed) throw errorWith('ROOM_CLOSED');
      recoveryPaused = false;
      void drainHeld();
      arm();
      return true;
    },
    prepareCheckpoint,
    releaseCheckpoint,
    get closed() {
      return stopped || room.closed;
    },
    get size() {
      return room.size;
    },
    get revision() {
      return room.revision;
    },
    get stats() {
      return {
        ...room.stats,
        engine: 'native',
        turnMode,
        tickIntervalMs: runtime.state.game.自动回合间隔,
        localIsObserver: runtime.players.localIsObserver,
        seed: runtime.state.game.当前游戏种子,
        gameSetup: runtime.state.game.联机开局配置 ?? null,
        adminSetup: runtime.state.game.是否是自定义关卡
          ? null
          : (runtime.state.game.联机开局配置 ??
            normalizeGameSetup({
              version: 1,
              generator: runtime.state.world.地牢生成方式,
              difficulty: '自定义',
              settings: runtime.state.game.自定义游戏设置,
              seed: runtime.state.game.当前游戏种子,
              dailyChallenge: false,
            })),
        floor: runtime.state.world.当前层数,
        customMap: runtime.state.game.联机自制地图 ?? null,
        dungeonSize: runtime.state.world.地牢大小,
        nativeTypes: Object.values(runtime.types).filter((value) => typeof value === 'function').length,
        platform: runtime.platform.stats(),
      };
    },
    async connect(connection, name, creation = {}) {
      const profile = normalizePlayerCreation(creation);
      const id = await admitted(() => room.connect(connection, name, profile));
      arm();
      return id;
    },
    // Cold restoration may retire an expired body before any native timer/cadence is released.
    disconnect: (connection) =>
      recoveryPaused ? room.disconnect(connection) : admitted(() => room.disconnect(connection)),
    sessionState: (connection) => room.sessionState(connection),
    configureGameSetup(setup) {
      const normalized = normalizeGameSetup(setup);
      if (
        !normalized ||
        runtime.state.game.是否是自定义关卡 ||
        runtime.players
          .list()
          .some((actor) => runtime.nativeHost.protocol.isActorSuspended(actor.id) !== true)
      )
        return Promise.resolve(false);
      // The operator applies this only before restored sessions resume. Current/cached floors,
      // characters and the PRNG cursor remain intact; subsequent generation reads the new rules.
      return runtime.nativeHost.run(() => {
        const game = runtime.state.game;
        game.自定义游戏设置 = { ...normalized.settings };
        game.联机开局配置 = normalizeGameSetup({ ...normalized, seed: game.当前游戏种子 });
        return true;
      });
    },
    suspend: (connection) => admitted(() => room.suspend(connection)),
    cancelOutput: (connection) => room.cancelOutput(connection),
    resume: (connection) => Promise.resolve(admitted(() => room.resume(connection))).finally(arm),
    message: (connection, event, data) =>
      Promise.resolve(admitted(() => room.message(connection, event, data))).finally(arm),
    tick: () =>
      recoveryPaused || checkpointPreparing || checkpointLease ? Promise.resolve(false) : room.tick(),
    idle: () => room.idle(),
    close,
  });
}
