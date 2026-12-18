import { randomUUID } from 'node:crypto';
import { lstat, mkdir, readdir, realpath, rmdir, unlink } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { createRecoveryStore } from './checkpoint-store.mjs';
import { RECOVERY_MANIFEST_KEY } from './recovery-data.mjs';
import { readPrivateSaveJson, writePrivateSaveJson } from './save-slots.mjs';

const fail = (code) => Object.assign(new Error(code), { code });
const pointName = /^point-[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const recordName = /^[a-f0-9]{64}-[a-f0-9-]{36}-[a-f0-9]{64}\.json$/;
const retention = 3;

async function checkDirectory(directory) {
  const info = await lstat(directory);
  if (
    !info.isDirectory() ||
    info.isSymbolicLink() ||
    (await realpath(directory)).toLowerCase() !== resolve(directory).toLowerCase()
  )
    throw fail('SAVE_DIRECTORY_INVALID');
}

// Each point owns a separate directory. Its marker is published last, so a
// failed capture cannot replace the last successful point or the manual index.
export async function listRecoveryPoints(store, slot, gamePort) {
  const root = await store.recoveryRoot(slot);
  const points = [];
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (!entry.isDirectory() || !pointName.test(entry.name)) continue;
    const directory = join(root, entry.name);
    try {
      await checkDirectory(directory);
      const marker = await readPrivateSaveJson(join(directory, 'point.json'), 65536);
      if (
        marker?.version !== 1 ||
        marker.slot !== slot ||
        marker.gamePort !== gamePort ||
        marker.name !== entry.name ||
        !Number.isSafeInteger(marker.capturedAt) ||
        !Number.isFinite(new Date(marker.capturedAt).getTime()) ||
        typeof marker.id !== 'string' ||
        !/^[a-f0-9-]{36}-[a-f0-9]{64}$/.test(marker.id)
      )
        continue;
      points.push({ ...marker, directory });
    } catch (error) {
      if (
        !['SAVE_JSON_INVALID', 'SAVE_FILE_INVALID', 'ENOENT', 'SAVE_DIRECTORY_INVALID'].includes(error.code)
      )
        throw error;
    }
  }
  return points.sort((a, b) => b.capturedAt - a.capturedAt);
}

// Never recursively remove a path or follow a directory from metadata. Only
// our generated recovery files may be retired, never a manual checkpoint.
async function retirePoint(root, directory) {
  if (!pointName.test(basename(directory)) || dirname(directory) !== root) return;
  await checkDirectory(directory);
  const files = await readdir(directory, { withFileTypes: true });
  if (files.some((f) => !f.isFile() || (f.name !== 'point.json' && !recordName.test(f.name)))) return;
  for (const file of files) await unlink(join(directory, file.name));
  await rmdir(directory);
}

export async function captureRecoveryPoint(store, slot, gamePort, game, setup, log) {
  const root = await store.recoveryRoot(slot);
  const previous = await listRecoveryPoints(store, slot, gamePort);
  const name = 'point-' + randomUUID();
  const directory = join(root, name);
  await mkdir(directory, { mode: 0o700 });
  let published = false;
  try {
    const receipt = await game.saveRecoveryPoint(directory);
    if (receipt.skipped) return receipt;
    const marker = {
      version: 1,
      slot,
      gamePort,
      name,
      setup,
      tickIntervalMs: store.slot(slot).tickIntervalMs,
      id: receipt.id,
      capturedAt: receipt.capturedAt,
    };
    await writePrivateSaveJson(join(directory, 'point.json'), marker);
    published = true;
    for (const point of previous.slice(retention - 1))
      await retirePoint(root, point.directory).catch(() => log('已保留无法安全清理的旧恢复点。'));
    return receipt;
  } finally {
    if (!published) await retirePoint(root, directory).catch(() => {});
  }
}

// Re-encode verified room records into a new slot, with fresh store IDs and a
// new manifest. Nothing in the original slot is rewritten or shared by link.
async function copyPoint(point, target) {
  await checkDirectory(point.directory);
  const source = await createRecoveryStore({ directory: point.directory });
  let destination;
  try {
    const manifest = await source.read({ roomKey: RECOVERY_MANIFEST_KEY, id: point.id }, { parsed: true });
    if (manifest.capturedAt !== point.capturedAt || !manifest.rooms.length)
      throw fail('RECOVERY_ROOM_MISMATCH');
    destination = await createRecoveryStore({ directory: target });
    const rooms = [];
    for (const ref of manifest.rooms) {
      const serialized = await source.read({ roomKey: ref.namespace, id: ref.id });
      // source.read already checked the digest and the entire native schema.
      const room = JSON.parse(serialized);
      if (
        room.checkpointId !== manifest.checkpointId ||
        room.capturedAt !== manifest.capturedAt ||
        room.bindingDigest !== ref.bindingDigest ||
        room.ledger.revision !== ref.revision
      )
        throw fail('RECOVERY_ROOM_MISMATCH');
      const receipt = await destination.write({ roomKey: ref.namespace, serialized });
      rooms.push({ ...ref, id: receipt.id });
    }
    return await destination.write({
      roomKey: RECOVERY_MANIFEST_KEY,
      serialized: JSON.stringify({ ...manifest, rooms }),
    });
  } finally {
    await destination?.close();
    await source.close();
  }
}

export async function restoreRecoveryPoint(store, slot, gamePort, rank, log, boot) {
  if (!Number.isInteger(rank) || rank < 1 || rank > retention) throw fail('RECOVERY_POINT_NOT_FOUND');
  const points = await listRecoveryPoints(store, slot, gamePort);
  for (const point of points.slice(rank - 1, retention)) {
    const time = new Date(point.capturedAt).toLocaleString('zh-CN', { hour12: false });
    let staged, game;
    try {
      staged = await store.stageRecovery('恢复副本 ' + time, point.setup, point.tickIntervalMs, (target) =>
        copyPoint(point, target),
      );
      game = await boot(staged.entry, true, staged);
      await staged.activate();
      return { game, entry: staged.entry };
    } catch (error) {
      await game?.close();
      await staged?.discard();
      if (
        game ||
        !/^(CHECKPOINT_|INVALID_CHECKPOINT_|INVALID_RECOVERY_|RECOVERY_|NATIVE_CHECKPOINT_|NATIVE_RUNTIME_ERROR|SAVE_TICK_INTERVAL_INVALID|INVALID_GAME_SETUP|SAVE_CONFIGURATION_FAILED)/.test(
          error.code,
        )
      )
        throw error;
      log('恢复点 ' + time + ' 校验失败，尝试更早的记录。');
    }
  }
  throw fail('RECOVERY_POINT_NOT_FOUND');
}
