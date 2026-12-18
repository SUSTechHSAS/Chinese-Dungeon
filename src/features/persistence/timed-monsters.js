import {
  isChaosRift,
  isChaosRiftTimer,
  chaosRiftLifetime,
  validChaosRiftLifetime,
  installChaosRiftCountdown,
} from '../monsters/chaos-rift-lifecycle.js';

const integer = (value) => Number.isSafeInteger(value) && value >= 0;
const riftRecord = (record) => {
  const configuration = record?.配置;
  return Boolean(
    record?.类名 === '远射陷阱' &&
      configuration?.混沌裂隙 === true &&
      validChaosRiftLifetime(configuration.生命周期) &&
      configuration.基础生命值 === 1 &&
      configuration.攻击冷却 === 1 &&
      [0, 0.7].includes(configuration.移动率) &&
      configuration.掉落概率 === 0 &&
      Number.isFinite(configuration.当前生命值) &&
      configuration.当前生命值 > 0,
  );
};

/** Detached references preserve the mixed timer order; monsters never masquerade as items. */
export function isTimedMonsterReferenceList(references, records, itemCount) {
  if (!Array.isArray(records) || !integer(itemCount)) return false;
  const marked = records.flatMap((record, index) =>
    Object.hasOwn(record?.配置 ?? {}, '混沌裂隙') ? [index] : [],
  );
  if (references === undefined) return marked.length === 0;
  if (!Array.isArray(references) || references.length !== marked.length) return false;
  const seen = new Set();
  let lastPosition = -1;
  for (const entry of references) {
    if (
      !entry ||
      Object.keys(entry).length !== 2 ||
      !integer(entry.怪物索引) ||
      entry.怪物索引 >= records.length ||
      !integer(entry.计时器索引) ||
      entry.计时器索引 <= lastPosition ||
      entry.计时器索引 >= itemCount + references.length ||
      seen.has(entry.怪物索引) ||
      !riftRecord(records[entry.怪物索引])
    )
      return false;
    seen.add(entry.怪物索引);
    lastPosition = entry.计时器索引;
  }
  return marked.every((index) => seen.has(index));
}

export function encodeTimedMonsterReferences(timers, monsters) {
  const references = [];
  if (!timers.some(isChaosRift)) return references;
  const indexes = new Map(monsters.map((monster, index) => [monster, index]));
  const seen = new Set();
  for (const [position, timer] of timers.entries()) {
    if (!isChaosRift(timer)) continue;
    if (!isChaosRiftTimer(timer) || !indexes.has(timer) || seen.has(timer) || !(timer.当前生命值 > 0))
      throw new TypeError('A timed monster needs one live original roster identity');
    chaosRiftLifetime(timer);
    references.push({ 怪物索引: indexes.get(timer), 计时器索引: position });
    seen.add(timer);
  }
  return references;
}

export function restoreTimedMonsterReferences(ports, floor, data, floorNumber = ports.world?.当前层数) {
  if (!isTimedMonsterReferenceList(data.计时怪物引用, data.序列化怪物列表 ?? [], floor.所有计时器.length))
    throw new TypeError('Invalid timed monster references');
  for (const reference of data.计时怪物引用 ?? []) {
    const monster = floor.所有怪物[reference.怪物索引];
    if (
      !monster ||
      Object.getPrototypeOf(monster) !== ports.types.远射陷阱?.prototype ||
      !isChaosRift(monster)
    )
      throw new TypeError('Timed monster reference changed native type');
    installChaosRiftCountdown(
      monster,
      {
        getWorld: () => ports.world,
        floor: floorNumber,
        dungeon: floor.地牢数组,
      },
      chaosRiftLifetime(monster),
    );
    floor.所有计时器.splice(reference.计时器索引, 0, monster);
  }
}

/** Carried torches are removed only from public/checkpoint item timers, not from gameplay.
 * Shift the existing monster positions by exactly the number of removed earlier item timers.
 */
export function filterSerializedTimerItems(floor, keep) {
  const references = floor.计时怪物引用 ?? [];
  const originalItems = floor.序列化物品列表;
  const items = [];
  const adjusted = [];
  let itemIndex = 0,
    referenceIndex = 0,
    position = 0;
  for (
    let originalPosition = 0;
    originalPosition < originalItems.length + references.length;
    originalPosition++
  ) {
    const reference = references[referenceIndex];
    if (reference?.计时器索引 === originalPosition) {
      adjusted.push({ 怪物索引: reference.怪物索引, 计时器索引: position++ });
      referenceIndex++;
    } else {
      const item = originalItems[itemIndex++];
      if (keep(item)) {
        items.push(item);
        position++;
      }
    }
  }
  floor.序列化物品列表 = items;
  if (references.length) floor.计时怪物引用 = adjusted;
}
