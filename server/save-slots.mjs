import { constants } from 'node:fs';
import { lstat, mkdir, open, readdir, realpath, rename, rmdir, unlink } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { normalizeGameSetup } from '../src/features/network/game-setup.js';

const fail = (code) => Object.assign(new Error(code), { code });
const slotId = /^(legacy|[0-9a-f]{8}-[0-9a-f-]{27})$/;
const batchId = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const validBatch = (value) => typeof value === 'string' && batchId.test(value);
const checkpointId = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}-[0-9a-f]{64}$/;
const DEFAULT_TICK_INTERVAL_MS = 350;
function tickInterval(value = DEFAULT_TICK_INTERVAL_MS) {
  if (!Number.isSafeInteger(value) || value < 1 || value > 60000) throw fail('SAVE_TICK_INTERVAL_INVALID');
  return value;
}
export const defaultSaveSetup = () =>
  normalizeGameSetup({
    version: 1,
    generator: 'default',
    difficulty: '标准',
    seed: null,
    dailyChallenge: false,
  });

export async function readPrivateSaveJson(file, maxBytes = 256 * 1024) {
  let before;
  try {
    before = await lstat(file);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
  if (!before.isFile() || before.isSymbolicLink() || before.size > maxBytes) throw fail('SAVE_FILE_INVALID');
  const handle = await open(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const after = await handle.stat();
    if (before.dev !== after.dev || before.ino !== after.ino || after.size > maxBytes)
      throw fail('SAVE_FILE_CHANGED');
    const bytes = await handle.readFile();
    if (bytes.length > maxBytes) throw fail('SAVE_FILE_INVALID');
    try {
      const value = JSON.parse(bytes.toString('utf8'));
      // null is reserved for ENOENT. An existing invalid file must never start a fresh save.
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw fail('SAVE_JSON_INVALID');
      return value;
    } catch {
      throw fail('SAVE_JSON_INVALID');
    }
  } finally {
    await handle.close();
  }
}

export async function writePrivateSaveJson(file, value) {
  const temporary = file + '.' + randomUUID() + '.tmp';
  const handle = await open(temporary, 'wx', 0o600);
  try {
    await handle.writeFile(JSON.stringify(value, null, 2) + '\n');
    await handle.sync();
  } finally {
    await handle.close();
  }
  await rename(temporary, file);
}

// Only an unregistered, newly staged copy can be discarded. Never descend
// through links, an unknown file or a replacement directory.
async function discardStagedCopy(destination, identity) {
  const current = await lstat(destination);
  if (
    !current.isDirectory() ||
    current.isSymbolicLink() ||
    current.ino !== identity.ino ||
    current.dev !== identity.dev ||
    (await realpath(destination)).toLowerCase() !== destination.toLowerCase()
  )
    return;
  const directory = join(destination, 'checkpoints');
  const entries = await readdir(destination, { withFileTypes: true });
  if (
    entries.some((e) =>
      e.name === 'checkpoints' ? !e.isDirectory() : e.name !== 'latest.json' || !e.isFile(),
    )
  )
    return;
  if (entries.some((e) => e.name === 'checkpoints')) {
    if ((await realpath(directory)).toLowerCase() !== directory.toLowerCase()) return;
    const files = await readdir(directory, { withFileTypes: true });
    if (files.some((f) => !f.isFile() || !/^[a-f0-9]{64}-[a-f0-9-]{36}-[a-f0-9]{64}\.json$/.test(f.name)))
      return;
    for (const file of files) await unlink(join(directory, file.name));
    await rmdir(directory);
  }
  if (entries.some((e) => e.name === 'latest.json')) await unlink(join(destination, 'latest.json'));
  await rmdir(destination);
}

function validateName(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 60 || /[\x00-\x1f]/.test(value))
    throw fail('SAVE_NAME_INVALID');
  return value.trim();
}

/** Separate immutable checkpoint trees; deleting a slot only retires its catalog entry. */
export async function createSaveSlotStore(directory, gamePort) {
  const root = await realpath(directory),
    catalogFile = join(root, 'saves.json');
  let catalog = await readPrivateSaveJson(catalogFile);
  if (catalog === null) {
    catalog = {
      version: 1,
      active: 'legacy',
      slots: [
        {
          id: 'legacy',
          name: '默认存档',
          setup: null,
          tickIntervalMs: DEFAULT_TICK_INTERVAL_MS,
          createdAt: new Date().toISOString(),
          savedAt: null,
          trashedAt: null,
        },
      ],
    };
    await writePrivateSaveJson(catalogFile, catalog);
  }
  if (
    catalog.version !== 1 ||
    !Array.isArray(catalog.slots) ||
    catalog.slots.length > 128 ||
    !catalog.slots.length ||
    catalog.slots.some((entry) => !entry || typeof entry !== 'object' || Array.isArray(entry)) ||
    new Set(catalog.slots.map((s) => s.id)).size !== catalog.slots.length ||
    !catalog.slots.some((s) => s.id === catalog.active && !s.trashedAt)
  )
    throw fail('SAVE_CATALOG_INVALID');
  for (const slot of catalog.slots) {
    if (typeof slot.id !== 'string' || !slotId.test(slot.id)) throw fail('SAVE_CATALOG_INVALID');
    validateName(slot.name);
    normalizeGameSetup(slot.setup);
    slot.tickIntervalMs = tickInterval(slot.tickIntervalMs);
  }
  const slot = (id) => {
    if (!slotId.test(id)) throw fail('SAVE_NOT_FOUND');
    const found = catalog.slots.find((entry) => entry.id === id);
    if (!found) throw fail('SAVE_NOT_FOUND');
    return structuredClone(found);
  };
  const ensureDirectory = async (part) => {
    await mkdir(part, { recursive: true, mode: 0o700 });
    const info = await lstat(part);
    if (
      !info.isDirectory() ||
      info.isSymbolicLink() ||
      (await realpath(part)).toLowerCase() !== resolve(part).toLowerCase()
    )
      throw fail('SAVE_DIRECTORY_INVALID');
    return part;
  };
  const path = async (id) => {
    slot(id);
    if (id === 'legacy') return root;
    // Refuse symlink/junction redirection in every owned component before reading/writing.
    await ensureDirectory(join(root, 'saves'));
    return ensureDirectory(join(root, 'saves', id));
  };
  const commit = async (next) => {
    await writePrivateSaveJson(catalogFile, next);
    catalog = next;
  };
  const change = async (id, changes) => {
    slot(id);
    await commit({
      ...catalog,
      slots: catalog.slots.map((entry) => (entry.id === id ? { ...entry, ...changes } : entry)),
    });
    return slot(id);
  };
  return {
    list: () => structuredClone(catalog),
    slot,
    path,
    async recoveryRoot(id) {
      return ensureDirectory(join(await path(id), 'recovery-points'));
    },
    // Stage the copy outside the catalog. The caller publishes it only after the
    // native workers have successfully loaded the rooms and all their bindings.
    async stageRecovery(name, setup, interval, copy) {
      if (catalog.slots.length >= 128) throw fail('SAVE_LIMIT');
      const id = randomUUID(),
        before = catalog;
      const at = new Date().toISOString();
      const entry = {
        id,
        name: validateName(name),
        setup: normalizeGameSetup(setup),
        tickIntervalMs: tickInterval(interval),
        createdAt: at,
        savedAt: at,
        trashedAt: null,
      };
      const parent = await ensureDirectory(join(root, 'saves'));
      const destination = join(parent, id);
      await mkdir(destination, { mode: 0o700 });
      await ensureDirectory(destination);
      const identity = await lstat(destination);
      const discard = async () => {
        if (dirname(destination) === parent && !catalog.slots.some((s) => s.id === id))
          await discardStagedCopy(destination, identity).catch(() => {});
      };
      try {
        const directory = await ensureDirectory(join(destination, 'checkpoints'));
        const receipt = await copy(directory);
        if (!checkpointId.test(receipt?.id)) throw fail('PLAYABLE_INVALID_SAVE_RECEIPT');
        const latest = { format: 'chinese-dungeon-local-latest', version: 1, id: receipt.id, gamePort, at };
        await writePrivateSaveJson(join(destination, 'latest.json'), latest);
        return {
          entry,
          directory,
          latest,
          discard,
          async activate() {
            if (catalog !== before) throw fail('SAVE_OPERATION_BUSY');
            await commit({ ...catalog, active: id, slots: [...catalog.slots, entry] });
          },
        };
      } catch (error) {
        await discard();
        throw error;
      }
    },
    async checkpointPath(id, batch = null) {
      if (batch !== null && !validBatch(batch)) throw fail('PLAYABLE_LATEST_INVALID');
      return ensureDirectory(join(await path(id), batch === null ? 'checkpoints' : 'checkpoints-' + batch));
    },
    async latest(id) {
      const value = await readPrivateSaveJson(join(await path(id), 'latest.json'), 4096);
      if (value === null && slot(id).savedAt) throw fail('SAVE_PROGRESS_MISSING');
      if (
        value !== null &&
        (typeof value !== 'object' ||
          Array.isArray(value) ||
          !(value.version === 1
            ? Object.keys(value).sort().join(',') === 'at,format,gamePort,id,version'
            : value.version === 2 &&
              validBatch(value.batch) &&
              Object.keys(value).sort().join(',') === 'at,batch,format,gamePort,id,version') ||
          value.format !== 'chinese-dungeon-local-latest' ||
          value.gamePort !== gamePort ||
          typeof value.id !== 'string' ||
          !checkpointId.test(value.id) ||
          typeof value.at !== 'string' ||
          value.at.length > 64 ||
          !Number.isFinite(Date.parse(value.at)))
      )
        throw fail('PLAYABLE_LATEST_INVALID');
      return value;
    },
    async saved(id, receipt, setup, batch = null) {
      if (!checkpointId.test(receipt?.id) || (batch !== null && !validBatch(batch)))
        throw fail('PLAYABLE_INVALID_SAVE_RECEIPT');
      const at = new Date().toISOString();
      await writePrivateSaveJson(join(await path(id), 'latest.json'), {
        format: 'chinese-dungeon-local-latest',
        ...(batch === null ? { version: 1 } : { version: 2, batch }),
        id: receipt.id,
        gamePort,
        at,
      });
      await change(id, { savedAt: at, ...(setup ? { setup: normalizeGameSetup(setup) } : {}) });
    },
    async create(name, setup, interval = DEFAULT_TICK_INTERVAL_MS) {
      if (catalog.slots.length >= 128) throw fail('SAVE_LIMIT');
      const entry = {
        id: randomUUID(),
        name: validateName(name),
        setup: normalizeGameSetup(setup) ?? defaultSaveSetup(),
        tickIntervalMs: tickInterval(interval),
        createdAt: new Date().toISOString(),
        savedAt: null,
        trashedAt: null,
      };
      await commit({ ...catalog, slots: [...catalog.slots, entry] });
      return structuredClone(entry);
    },
    async update(id, { name, setup, tickIntervalMs: interval }) {
      if (slot(id).trashedAt) throw fail('SAVE_IN_TRASH');
      return change(id, {
        name: validateName(name),
        setup: normalizeGameSetup(setup) ?? defaultSaveSetup(),
        tickIntervalMs: tickInterval(interval),
      });
    },
    async activate(id, changes = null) {
      if (slot(id).trashedAt) throw fail('SAVE_IN_TRASH');
      const edit = changes
        ? {
            name: validateName(changes.name),
            setup: normalizeGameSetup(changes.setup),
            tickIntervalMs: tickInterval(changes.tickIntervalMs),
          }
        : null;
      await commit({
        ...catalog,
        active: id,
        slots: edit
          ? catalog.slots.map((entry) => (entry.id === id ? { ...entry, ...edit } : entry))
          : catalog.slots,
      });
    },
    async trash(id) {
      if (id === catalog.active) throw fail('SAVE_ACTIVE_DELETE_REFUSED');
      return change(id, { trashedAt: new Date().toISOString() });
    },
    restore: (id) => change(id, { trashedAt: null }),
  };
}
