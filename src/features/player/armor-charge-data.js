import { armorChargeEntries } from './armor-charge.js';

const identity = (value) =>
  typeof value === 'string' && value.length <= 256 && value.startsWith('Symbol(') && value.endsWith(')');
const plain = (value) => value && typeof value === 'object' && !Array.isArray(value);

/** Optional plain-data receipt list. No live actors, callbacks or saved authority enter it. */
export function isArmorChargeData(record) {
  if (record.armorCharges === undefined) return true;
  const entries = record.armorCharges;
  if (record.类型 !== '充能' || !Array.isArray(entries) || entries.length > 4096) return false;
  let total = 0;
  const sources = new Set();
  for (const entry of entries) {
    if (
      !plain(entry) ||
      Object.keys(entry).length !== 2 ||
      !Object.hasOwn(entry, 'source') ||
      !Object.hasOwn(entry, 'amount') ||
      (entry.source !== null && !identity(entry.source)) ||
      !Number.isFinite(entry.amount) ||
      entry.amount <= 0
    )
      return false;
    if (entry.source !== null) {
      if (sources.has(entry.source)) return false;
      sources.add(entry.source);
    }
    total += entry.amount;
  }
  return Number.isFinite(total);
}

export function encodeArmorCharges(status, sourceId) {
  const entries = armorChargeEntries(status);
  if (entries === null) return undefined;
  const armorCharges = entries.map(({ source, amount }) => ({
    source: source && source.唯一标识 != null ? (sourceId(source) ?? null) : null,
    amount,
  }));
  if (!isArmorChargeData({ 类型: '充能', armorCharges })) throw new TypeError('Invalid armor charge data');
  return armorCharges;
}

export function decodeArmorCharges(record, resolve) {
  if (record.armorCharges === undefined) return null;
  if (!isArmorChargeData(record)) throw new TypeError('Invalid armor charge data');
  return record.armorCharges.map(({ source, amount }) => {
    const item = source === null ? null : resolve(source);
    if (source !== null && (!item || item.constructor?.name !== '引雷针护符'))
      throw new TypeError('Armor charge source does not name a native lightning amulet');
    return { source: item, amount };
  });
}
