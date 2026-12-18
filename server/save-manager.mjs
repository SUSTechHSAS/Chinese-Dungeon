import { randomUUID } from 'node:crypto';
import { startGameServer } from './game-server.mjs';
import { createSaveSlotStore, defaultSaveSetup } from './save-slots.mjs';
import { captureRecoveryPoint, restoreRecoveryPoint } from './recovery-points.mjs';
import { normalizeGameSetup } from '../src/features/network/game-setup.js';
import { dailyChallengeSeed } from '../src/features/network/game-setup.js';

const fail = (code) => Object.assign(new Error(code), { code });

export function formatSaveFailure(code) {
  const reason = typeof code === 'string' && /^[A-Z0-9_]{1,80}$/.test(code) ? code : 'SAVE_FAILED';
  const prefix = '保存失败（' + reason + '）。';
  if (reason === 'CHARACTER_CREATION_PENDING') return prefix + '请让新玩家完成选职或退出后再按 S。';
  if (reason.endsWith('_BUSY') || reason === 'CHECKPOINT_PENDING_LIMIT')
    return prefix + '请等待当前操作结束后再按 S。';
  if (reason === 'ENOSPC' || reason === 'EDQUOT')
    return prefix + '磁盘空间不足，请保留服务器窗口，腾出空间后再按 S。';
  if (/^(BOSS_EXIT_|SPECIAL_FLOOR_|ENDING_|CHECKPOINT_RULES_STATE)/.test(reason))
    return prefix + '游戏状态校验未通过。请保留服务器窗口和错误码，勿强制关闭，未保存的进度仍在内存中。';
  return prefix + '请保留服务器窗口和错误码，排除故障后再按 S。';
}

export async function startSaveManager({
  directory,
  gamePort,
  log = () => {},
  customMapFile = null,
  customMapRoom = null,
  recover = null,
  recoveryIntervalMs = 300000,
}) {
  if (!Number.isSafeInteger(recoveryIntervalMs) || recoveryIntervalMs < 1 || recoveryIntervalMs > 2147483647)
    throw fail('INVALID_RECOVERY_INTERVAL');
  if (recover !== null && (customMapFile || ![1, 2, 3].includes(recover)))
    throw fail('PLAYABLE_INVALID_ARGUMENTS');
  const store = await createSaveSlotStore(directory, gamePort);
  const batches = new WeakMap();
  let active = store.list().active,
    game,
    busy = null,
    stopping = false,
    chain = Promise.resolve();
  const boot = async (entry, initial = false, staged = null) => {
    const latest = staged?.latest ?? (await store.latest(entry.id));
    const setup =
      entry.setup?.dailyChallenge && !latest
        ? normalizeGameSetup(entry.setup, { dailySeed: dailyChallengeSeed() })
        : (entry.setup ?? (latest ? null : defaultSaveSetup()));
    const next = await startGameServer({
      port: gamePort,
      nativeOptions: { turnMode: 'realtime', tickIntervalMs: entry.tickIntervalMs ?? 350 },
      limits: { resumeGraceMs: 600000 },
      checkpointDirectory: staged?.directory ?? (await store.checkpointPath(entry.id, latest?.batch ?? null)),
      recoveryCheckpointId: latest?.id ?? null,
      checkpointOnExit: false,
      persistentNames: true,
      requireProfessionSelection: true,
      managedWorldId: entry.id,
      managedGameSetup: setup,
      ...(initial && customMapFile ? { customMapFile, customMapRoom } : {}),
      log: (line) => log('[游戏服务器] ' + line),
    });
    next.pauseAdmission(true);
    batches.set(next, latest?.batch ?? null);
    return next;
  };
  const activeSetup = async () => {
    const room = await game.room('/');
    const statistics = typeof room?.stats === 'function' ? await room.stats() : room?.stats;
    return statistics?.gameSetup ?? statistics?.adminSetup ?? store.slot(active).setup;
  };
  const save = async () => {
    if (!game.stats().rooms.rooms) return { skipped: true, reason: 'NO_SERVER_ROOM' };
    let receipt;
    try {
      receipt = await game.saveCheckpoint();
    } catch (error) {
      if (error.code !== 'CHECKPOINT_STORAGE_LIMIT' && error.code !== 'CHECKPOINT_DIRECTORY_LIMIT')
        throw error;
      // Retry once with all rooms and their manifest in one new bounded store.
      // The published pointer and every previous batch survive a failed capture.
      const batch = randomUUID();
      receipt = await game.saveInFreshBatch(await store.checkpointPath(active, batch));
      if (!receipt.skipped) batches.set(game, batch);
    }
    if (receipt.skipped) return receipt;
    if (!receipt.rooms || (!receipt.sessions && !receipt.customMaps))
      return { skipped: true, reason: 'NO_SERVER_SESSION' };
    await store.saved(active, receipt, await activeSetup(), batches.get(game));
    log('服务器存档已保存：' + store.slot(active).name);
    return receipt;
  };
  const recoveryLabel = '创建自动恢复点';
  const run = (label, task) => {
    if (stopping) return Promise.reject(fail('PLAYABLE_STOPPING'));
    if (busy === recoveryLabel && label !== recoveryLabel)
      return chain.catch(() => {}).then(() => run(label, task));
    if (busy) return Promise.reject(fail('SAVE_OPERATION_BUSY'));
    busy = label;
    chain = Promise.resolve()
      .then(task)
      .finally(() => {
        busy = null;
      });
    return chain;
  };
  const changeActive = async (id, edit = null) => {
    const target = store.slot(id);
    if (target.trashedAt) throw fail('SAVE_IN_TRASH');
    // Refuse a missing/damaged index before pausing or disconnecting the current game.
    await store.latest(id);
    const beforeId = active;
    game.pauseAdmission(true);
    try {
      await save();
    } catch (error) {
      game.pauseAdmission(false);
      throw error;
    }
    const previous = store.slot(beforeId);
    await game.close();
    try {
      game = await boot(edit ? { ...target, ...edit } : store.slot(id));
      await store.activate(id, edit);
      active = id;
      game.pauseAdmission(false);
    } catch (error) {
      await game?.close();
      game = await boot(previous);
      active = beforeId;
      game.pauseAdmission(false);
      throw error;
    }
    log('当前活动存档：' + store.slot(active).name);
  };
  if (recover !== null) {
    const restored = await restoreRecoveryPoint(store, active, gamePort, recover, log, boot);
    game = restored.game;
    active = restored.entry.id;
    log('已载入' + restored.entry.name + '。原存档仍可在管理页选择。');
  } else game = await boot(store.slot(active), true);
  game.pauseAdmission(false);
  const recoveryPoint = () => {
    if (stopping || busy || !game.stats().connections) return Promise.resolve({ skipped: true });
    return run(recoveryLabel, async () => {
      const result = await captureRecoveryPoint(store, active, gamePort, game, await activeSetup(), log);
      if (!result.skipped) log('已创建自动恢复点，手动存档保持不变。');
      return result;
    });
  };
  const recoveryTimer = setInterval(() => {
    void recoveryPoint().catch((error) => {
      log('自动恢复点未更新。' + formatSaveFailure(error.code));
    });
  }, recoveryIntervalMs);
  recoveryTimer.unref();
  return {
    get game() {
      return game;
    },
    async state() {
      const catalog = store.list();
      const setup = !busy ? await activeSetup() : catalog.slots.find((s) => s.id === active)?.setup;
      const room = !busy ? await game.room('/') : null;
      const stats = typeof room?.stats === 'function' ? await room.stats() : room?.stats;
      return {
        ...catalog,
        active,
        busy,
        gamePort,
        slots: await Promise.all(
          catalog.slots.map(async (slot) => {
            let latest = null,
              problem = null;
            try {
              latest = await store.latest(slot.id);
            } catch (error) {
              problem =
                typeof error.code === 'string' && /^[A-Z0-9_]{1,80}$/.test(error.code)
                  ? error.code
                  : 'SAVE_METADATA_UNREADABLE';
            }
            return {
              ...slot,
              setup: slot.id === active ? (setup ?? defaultSaveSetup()) : (slot.setup ?? defaultSaveSetup()),
              ...(problem ? { problem } : {}),
              hasProgress: Boolean(
                slot.savedAt || (slot.id === active && game.stats().rooms.rooms) || latest || problem,
              ),
            };
          }),
        ),
        server: {
          connected: game.stats().connections,
          rooms: game.stats().rooms.rooms,
          floor: stats?.floor ?? null,
          tickIntervalMs: stats?.tickIntervalMs ?? store.slot(active).tickIntervalMs ?? 350,
          customMaps: game.stats().customMaps,
        },
      };
    },
    save: () => run('保存中', save),
    recoveryPoint,
    create: ({ name, setup, tickIntervalMs }) =>
      run('创建存档', () => store.create(name, setup, tickIntervalMs)),
    switch: (id) => run('切换存档', () => (id === active ? undefined : changeActive(id))),
    update: (id, input) =>
      run('修改配置', async () => {
        const target = store.slot(id),
          latest = await store.latest(id);
        const setup = normalizeGameSetup(input.setup) ?? defaultSaveSetup();
        const existing = (id === active ? await activeSetup() : target.setup) ?? defaultSaveSetup();
        if (
          (latest || (id === active && game.stats().rooms.rooms)) &&
          (setup.seed !== existing?.seed || setup.dailyChallenge !== existing?.dailyChallenge)
        )
          throw fail('SAVE_SEED_LOCKED');
        const tickIntervalMs = input.tickIntervalMs ?? target.tickIntervalMs ?? 350,
          edit = { name: input.name, setup, tickIntervalMs };
        if (!Number.isSafeInteger(tickIntervalMs) || tickIntervalMs < 1 || tickIntervalMs > 60000)
          throw fail('SAVE_TICK_INTERVAL_INVALID');
        // Validate text before saving/stopping a live world.
        if (
          typeof edit.name !== 'string' ||
          !edit.name.trim() ||
          edit.name.length > 60 ||
          /[\x00-\x1f]/.test(edit.name)
        )
          throw fail('SAVE_NAME_INVALID');
        if (
          id === active &&
          (JSON.stringify(setup) !== JSON.stringify(existing) || tickIntervalMs !== target.tickIntervalMs)
        )
          await changeActive(id, edit);
        else await store.update(id, edit);
      }),
    trash: (id) => run('删除存档', () => store.trash(id)),
    restore: (id) => run('恢复存档', () => store.restore(id)),
    importCustomMap: (file) => run('导入地图', () => game.importCustomMap(file)),
    async close({ saveOnClose = true } = {}) {
      stopping = true;
      await chain.catch(() => {});
      game.pauseAdmission(true);
      let receipt,
        saveError = null;
      try {
        if (saveOnClose) receipt = await save();
      } catch (error) {
        saveError = error.code ?? 'SAVE_FAILED';
        stopping = false;
        game.pauseAdmission(false);
        log(formatSaveFailure(saveError) + '服务器继续运行。');
        return { closed: false, saved: false, saveError };
      }
      clearInterval(recoveryTimer);
      await game.close();
      return { closed: true, saved: Boolean(receipt && !receipt.skipped), saveError };
    },
  };
}
