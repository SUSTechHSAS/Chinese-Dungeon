import { constants } from 'node:fs';
import { link, lstat, mkdir, open, opendir, realpath, unlink } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TextDecoder } from 'node:util';
import { readHostCheckpoint } from '../src/persistence/host-checkpoint.js';
import { validateRecoveryRecord } from './recovery-data.mjs';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const uuidPattern = '[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}';
const idPattern = new RegExp('^(' + uuidPattern + ')-([0-9a-f]{64})$');
const filePattern = new RegExp('^[0-9a-f]{64}-' + uuidPattern + '-[0-9a-f]{64}\\.json$');
const temporaryPattern = new RegExp('^[0-9a-f]{64}-' + uuidPattern + '\\.tmp$');
const noFollow = constants.O_NOFOLLOW ?? 0;
const digestDomain = 'chinese-dungeon-offline-checkpoint-v1\0';

const failure = (code) => Object.assign(new Error(code), { code });
const within = (root, path) => {
  const part = relative(root, path);
  return part === '' || (!isAbsolute(part) && part !== '..' && !part.startsWith('..' + sep));
};
const sameFile = (before, after) => before.dev === after.dev && before.ino === after.ino;
const positive = (value, maximum, code) => {
  if (!Number.isSafeInteger(value) || value < 1 || value > maximum) throw failure(code);
  return value;
};
const pathString = (value) =>
  typeof value === 'string' && value.length > 0 && value.length <= 4096 && !value.includes('\0');

function roomDigest(roomKey) {
  if (typeof roomKey !== 'string' || !roomKey.trim() || roomKey.length > 256)
    throw failure('INVALID_CHECKPOINT_ROOM');
  const bytes = Buffer.from(roomKey, 'utf8');
  if (bytes.length > 1024 || bytes.toString('utf8') !== roomKey) throw failure('INVALID_CHECKPOINT_ROOM');
  return createHash('sha256').update(bytes).digest('hex');
}

function checkpointDigest(roomHash, bytes, domain) {
  // Binding the room into the digest also rejects a valid file copied under another room's prefix.
  return createHash('sha256')
    .update(domain)
    .update(roomHash, 'ascii')
    .update('\0')
    .update(bytes)
    .digest('hex');
}

function checkpointText(bytes) {
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    throw failure('CHECKPOINT_INVALID_UTF8');
  }
}

function validateCheckpoint(serialized) {
  try {
    return readHostCheckpoint(serialized);
  } catch {
    // A JSON parser/native validation error may include private data. Do not forward its message/cause.
    throw failure('CHECKPOINT_INVALID_SCHEMA');
  }
}

async function prospectiveDirectory(path) {
  let parent = path;
  for (;;) {
    try {
      const canonical = await realpath(parent);
      if (!(await lstat(canonical)).isDirectory()) throw failure('INVALID_CHECKPOINT_DIRECTORY');
      return resolve(canonical, relative(parent, path));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      const next = dirname(parent);
      if (next === parent) throw error;
      parent = next;
    }
  }
}

/**
 * Private local storage for explicit offline rules-world checkpoints only. No socket/session/bearer
 * export exists here; this is not durable action-once, account recovery or a server restart protocol.
 * Operations are bounded and serialized within this instance, not locked across processes. File data
 * is flushed before no-replace publication; filesystem/directory power-loss guarantees vary by host.
 */
async function createPrivateStore(
  {
    directory,
    staticRoots = [projectRoot],
    maxFiles = 64,
    maxBytes = 256 * 1024 * 1024,
    maxCheckpointBytes = 64 * 1024 * 1024,
    maxPending = 16,
  } = {},
  { domain, validate },
) {
  if (
    !pathString(directory) ||
    !Array.isArray(staticRoots) ||
    staticRoots.length > 64 ||
    !staticRoots.every(pathString)
  )
    throw failure('INVALID_CHECKPOINT_DIRECTORY');
  positive(maxFiles, 100000, 'INVALID_CHECKPOINT_FILE_LIMIT');
  positive(maxBytes, Number.MAX_SAFE_INTEGER, 'INVALID_CHECKPOINT_BYTE_LIMIT');
  positive(maxCheckpointBytes, 64 * 1024 * 1024, 'INVALID_CHECKPOINT_SIZE_LIMIT');
  positive(maxPending, 4096, 'INVALID_CHECKPOINT_PENDING_LIMIT');
  const excluded = await Promise.all(staticRoots.map((root) => realpath(resolve(root))));
  const outsideStaticRoots = (path) => {
    if (excluded.some((root) => within(root, path))) throw failure('CHECKPOINT_STATIC_DIRECTORY');
  };
  const requested = resolve(directory);
  outsideStaticRoots(requested);
  outsideStaticRoots(await prospectiveDirectory(requested));
  await mkdir(requested, { recursive: true, mode: 0o700 });
  const base = await realpath(requested);
  outsideStaticRoots(base);
  let closed = false;
  let pending = 0;
  let pendingBytes = 0;
  let tail = Promise.resolve();
  let inventory = { files: 0, bytes: 0, temporaryFiles: 0 };
  const pendingByteLimit = Math.min(maxBytes, maxCheckpointBytes * maxPending);
  const scanLimit = maxFiles + maxPending + 32;

  const verifyDirectory = async () => {
    const canonical = await realpath(base);
    outsideStaticRoots(canonical);
    if (relative(base, canonical) !== '') throw failure('CHECKPOINT_DIRECTORY_CHANGED');
    const info = await lstat(base);
    if (info.isSymbolicLink() || !info.isDirectory()) throw failure('CHECKPOINT_DIRECTORY_CHANGED');
  };

  const scan = async () => {
    await verifyDirectory();
    const next = { files: 0, bytes: 0, temporaryFiles: 0 };
    let entries = 0;
    const directoryHandle = await opendir(base);
    for await (const entry of directoryHandle) {
      if (++entries > scanLimit) throw failure('CHECKPOINT_DIRECTORY_LIMIT');
      const temporary = temporaryPattern.test(entry.name);
      if (!temporary && !filePattern.test(entry.name)) continue;
      const info = await lstat(resolve(base, entry.name));
      if (info.isSymbolicLink() || !info.isFile()) throw failure('CHECKPOINT_NOT_REGULAR_FILE');
      if (!Number.isSafeInteger(info.size) || info.size < 0 || info.size > maxCheckpointBytes)
        throw failure('CHECKPOINT_SIZE_LIMIT');
      next.files++;
      next.bytes += info.size;
      if (temporary) next.temporaryFiles++;
      if (next.files > maxFiles || next.bytes > maxBytes) throw failure('CHECKPOINT_STORAGE_LIMIT');
    }
    inventory = next;
    return next;
  };

  const enqueue = (bytes, work) => {
    if (closed) return Promise.reject(failure('CHECKPOINT_STORE_CLOSED'));
    if (pending >= maxPending || bytes > pendingByteLimit - pendingBytes)
      return Promise.reject(failure('CHECKPOINT_PENDING_LIMIT'));
    pending++;
    pendingBytes += bytes;
    const result = tail.then(work).finally(() => {
      pending--;
      pendingBytes -= bytes;
    });
    tail = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  };

  const removeOwnTemporary = async (path, info) => {
    if (!info) return false;
    try {
      await verifyDirectory();
      const current = await lstat(path);
      if (current.isSymbolicLink() || !current.isFile() || !sameFile(info, current)) return false;
      await unlink(path);
      return true;
    } catch {
      // Best-effort cleanup is restricted to this operation's temporary inode.
      return false;
    }
  };

  await scan();
  return Object.freeze({
    async write({ roomKey, serialized } = {}) {
      if (closed) throw failure('CHECKPOINT_STORE_CLOSED');
      const roomHash = roomDigest(roomKey);
      if (typeof serialized !== 'string' || serialized.length > maxCheckpointBytes)
        throw failure('CHECKPOINT_SIZE_LIMIT');
      const byteCount = Buffer.byteLength(serialized, 'utf8');
      if (!byteCount || byteCount > maxCheckpointBytes) throw failure('CHECKPOINT_SIZE_LIMIT');
      return enqueue(byteCount, async () => {
        const bytes = Buffer.from(serialized, 'utf8');
        if (checkpointText(bytes) !== serialized) throw failure('CHECKPOINT_INVALID_UTF8');
        validate(serialized, roomKey);
        const held = await scan();
        if (held.files >= maxFiles || bytes.length > maxBytes - held.bytes)
          throw failure('CHECKPOINT_STORAGE_LIMIT');
        const uuid = randomUUID();
        const digest = checkpointDigest(roomHash, bytes, domain);
        const id = uuid + '-' + digest;
        const temporaryPath = resolve(base, roomHash + '-' + uuid + '.tmp');
        const finalPath = resolve(base, roomHash + '-' + id + '.json');
        let handle = null;
        let ownFile = null;
        let published = false;
        try {
          await verifyDirectory();
          handle = await open(
            temporaryPath,
            constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | noFollow,
            0o600,
          );
          ownFile = await handle.stat();
          await handle.writeFile(bytes);
          await handle.sync();
          await handle.close();
          handle = null;
          await verifyDirectory();
          const source = await lstat(temporaryPath);
          if (
            source.isSymbolicLink() ||
            !source.isFile() ||
            !sameFile(ownFile, source) ||
            source.size !== bytes.length
          )
            throw failure('CHECKPOINT_FILE_CHANGED');
          // link is an atomic no-replace publication on this filesystem; EEXIST never overwrites.
          await link(temporaryPath, finalPath);
          published = true;
          const committed = await lstat(finalPath);
          if (committed.isSymbolicLink() || !committed.isFile() || !sameFile(source, committed))
            throw failure('CHECKPOINT_FILE_CHANGED');
          return Object.freeze({ id, bytes: bytes.length, digest });
        } finally {
          if (handle) await handle.close().catch(() => undefined);
          const removed = await removeOwnTemporary(temporaryPath, ownFile);
          inventory = {
            files: held.files + Number(published) + Number(!!ownFile && !removed),
            bytes: held.bytes + (published ? bytes.length : 0) + (ownFile && !removed ? bytes.length : 0),
            temporaryFiles: held.temporaryFiles + Number(!!ownFile && !removed),
          };
        }
      });
    },

    async read({ roomKey, id } = {}, { parsed = false } = {}) {
      if (closed) throw failure('CHECKPOINT_STORE_CLOSED');
      const roomHash = roomDigest(roomKey);
      const match = typeof id === 'string' && id.length === 101 ? idPattern.exec(id) : null;
      if (!match) throw failure('INVALID_CHECKPOINT_ID');
      return enqueue(0, async () => {
        await verifyDirectory();
        const path = resolve(base, roomHash + '-' + id + '.json');
        let handle = null;
        try {
          const before = await lstat(path);
          if (before.isSymbolicLink() || !before.isFile()) throw failure('CHECKPOINT_NOT_REGULAR_FILE');
          handle = await open(path, constants.O_RDONLY | noFollow);
          const opened = await handle.stat();
          const named = await lstat(path);
          if (
            !opened.isFile() ||
            named.isSymbolicLink() ||
            !named.isFile() ||
            !sameFile(before, opened) ||
            !sameFile(opened, named)
          )
            throw failure('CHECKPOINT_FILE_CHANGED');
          const size = opened.size;
          if (!Number.isSafeInteger(size) || size < 1 || size > maxCheckpointBytes)
            throw failure('CHECKPOINT_SIZE_LIMIT');
          const bytes = Buffer.allocUnsafe(size);
          let offset = 0;
          while (offset < size) {
            const read = await handle.read(bytes, offset, Math.min(64 * 1024, size - offset), offset);
            if (!read.bytesRead) throw failure('CHECKPOINT_FILE_CHANGED');
            offset += read.bytesRead;
          }
          const extra = Buffer.allocUnsafe(1);
          if ((await handle.read(extra, 0, 1, size)).bytesRead) throw failure('CHECKPOINT_FILE_CHANGED');
          const after = await handle.stat();
          const current = await lstat(path);
          if (
            after.size !== size ||
            after.mtimeMs !== opened.mtimeMs ||
            after.ctimeMs !== opened.ctimeMs ||
            current.isSymbolicLink() ||
            !current.isFile() ||
            !sameFile(opened, current)
          )
            throw failure('CHECKPOINT_FILE_CHANGED');
          if (checkpointDigest(roomHash, bytes, domain) !== match[2])
            throw failure('CHECKPOINT_DIGEST_MISMATCH');
          const serialized = checkpointText(bytes);
          // Both forms pass the same file, digest and schema checks. The decoded
          // result belongs solely to this read and is never cached across calls.
          const data = validate(serialized, roomKey);
          return parsed ? data : serialized;
        } catch (error) {
          if (error.code === 'ENOENT') throw failure('CHECKPOINT_NOT_FOUND');
          throw error;
        } finally {
          if (handle) await handle.close().catch(() => undefined);
        }
      });
    },

    stats() {
      return Object.freeze({
        ...inventory,
        pending,
        pendingBytes,
        closed,
        maxFiles,
        maxBytes,
        maxCheckpointBytes,
        maxPending,
      });
    },

    close() {
      closed = true;
      return tail;
    },
  });
}

/** Backwards-compatible explicit offline world storage; the server format cannot enter this reader. */
export function createCheckpointStore(options = {}) {
  return createPrivateStore(options, { domain: digestDomain, validate: validateCheckpoint });
}

/** Immutable room blobs and one last-published joint manifest, in the same bounded private directory. */
export function createRecoveryStore(options = {}) {
  return createPrivateStore(options, {
    domain: 'chinese-dungeon-server-recovery-record-v1\0',
    validate: validateRecoveryRecord,
  });
}
