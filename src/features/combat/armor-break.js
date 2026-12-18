const breaking = new WeakMap();

/** Keep only the data of this actual break; normal or callback-replaced live values still win. */
export function captureArmorBreak(item, data) {
  breaking.set(item, { data, values: new Map(data) });
}

export function takeArmorBreak(item) {
  const record = breaking.get(item);
  breaking.delete(item);
  return record;
}

export function armorReactionValue(item, record, key) {
  const data = item.自定义数据,
    value = data.get(key);
  if (value !== undefined || !record || data !== record.data || item.唯一标识 !== null || data.size !== 0)
    return value;
  return record.values.get(key);
}
