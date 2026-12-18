// Runtime-only charge receipts. Save/wire data must be explicitly validated and restored.
const records = new WeakMap();
const bySource = new WeakMap();

export function hasArmorCharge(status) {
  return records.has(status);
}

function forgetSource(status, record, source) {
  if (source && bySource.get(source)?.get(record.actor) === status) bySource.get(source).delete(record.actor);
}

function indexSource(status, record, source) {
  if (!source) return;
  let actors = bySource.get(source);
  if (!actors) bySource.set(source, (actors = new WeakMap()));
  actors.set(record.actor, status);
}

export function armorChargeStatus(actor, source) {
  const status = bySource.get(source)?.get(actor);
  return status && armorChargeSource(status, source) ? status : null;
}

export function armorChargeSource(status, source) {
  const record = records.get(status);
  if (!record) return null;
  return record.entries.some((entry) => !entry.released && entry.source === source);
}

export function armorChargeEntries(status) {
  const record = records.get(status);
  return record
    ? record.entries.filter((entry) => !entry.released).map(({ source, amount }) => ({ source, amount }))
    : null;
}

export function retireArmorCharge(status) {
  const record = records.get(status);
  if (record) {
    record.retired = true;
    for (const entry of record.entries) {
      entry.released = true;
      forgetSource(status, record, entry.source);
    }
  }
}

function recordFor(status, lease) {
  let record = records.get(status);
  if (!record) {
    record = { ...lease, entries: [], busy: false, pending: null, retired: false, displayOnly: false };
    records.set(status, record);
  }
  if (
    record.actor !== lease.actor ||
    record.attributes !== lease.attributes ||
    record.retired ||
    record.displayOnly
  )
    throw new TypeError('Armor charge lifetime changed');
  return record;
}

function flushPendingRemovals(status, record) {
  const pending = record.pending;
  record.pending = null;
  if (pending === true) removeArmorCharge(status, record.actor);
  else if (pending) for (const source of pending) removeArmorCharge(status, record.actor, source);
}

export function applyArmorCharge(status, lease, source, amount) {
  if (!Number.isFinite(amount) || amount <= 0)
    throw new TypeError('Armor charge requires a positive finite contribution');
  const record = recordFor(status, lease);
  if (record.busy) throw new TypeError('Armor charge mutation is already running');
  if (!record.current()) throw new TypeError('Armor charge lifetime changed');
  if (record.entries.some((entry) => !entry.released && entry.source === source)) return false;
  record.busy = true;
  try {
    const previous = record.attributes.攻击加成;
    if (!Number.isFinite(previous + amount)) throw new TypeError('Armor charge overflow');
    if (!record.current()) throw new TypeError('Armor charge lifetime changed');
    record.attributes.攻击加成 = previous + amount;
    record.entries.push({ source, amount, released: false });
    indexSource(status, record, source);
  } finally {
    record.busy = false;
    flushPendingRemovals(status, record);
  }
  return true;
}

/** Cleanup belongs to the granted actor, never the source item's current owner or current bonus. */
export function removeArmorCharge(status, actor, source = undefined) {
  const record = records.get(status);
  if (!record) return false;
  if (record.actor !== actor || record.displayOnly || record.retired) return true;
  if (record.busy) {
    // A whole-status expiry subsumes individual requests, but a source cleanup never does.
    if (source === undefined) record.pending = true;
    else if (record.pending !== true) (record.pending ??= new Set()).add(source);
    return true;
  }
  let amount = 0;
  for (const entry of record.entries) {
    if (entry.released || (source !== undefined && entry.source !== source)) continue;
    entry.released = true;
    forgetSource(status, record, entry.source);
    amount += entry.amount;
  }
  if (!amount || !record.current()) return true;
  record.busy = true;
  try {
    const previous = record.attributes.攻击加成;
    if (!record.current()) return true;
    record.attributes.攻击加成 = previous - amount;
  } finally {
    record.busy = false;
    flushPendingRemovals(status, record);
  }
  return true;
}

/** Hydration never grants a bonus; attributes already contain the authoritative saved total. */
export function restoreArmorCharge(status, lease, entries, displayOnly = false) {
  if (records.has(status)) throw new TypeError('Armor charge is already registered');
  const sources = entries.filter((entry) => entry.source !== null).map((entry) => entry.source);
  if (
    new Set(sources).size !== sources.length ||
    entries.some(
      (entry) =>
        !Number.isFinite(entry.amount) ||
        entry.amount <= 0 ||
        (entry.source !== null && typeof entry.source !== 'object'),
    )
  )
    throw new TypeError('Invalid armor charge contributions');
  records.set(status, {
    ...lease,
    entries: entries.map((entry) => ({ ...entry, released: false })),
    busy: false,
    pending: null,
    retired: false,
    displayOnly,
  });
  for (const entry of entries) indexSource(status, records.get(status), entry.source);
}
