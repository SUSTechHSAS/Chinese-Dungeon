import { getLocalActor } from './actor-directory.js';
import { getWorldExplorationRecord } from './world-actor-exploration-lifetime.js';
import { filterSerializedTimerItems } from '../features/persistence/timed-monsters.js';
import { getItemOwner } from '../features/items/ownership.js';

/** A carried torch is private equipment, despite appearing in the native timer list. */
export function checkpointPrivateTorches(runtime, roster) {
  const result = new Set(),
    local = getLocalActor(runtime);
  for (const { actor } of roster)
    for (const item of actor.inventory.values()) {
      if (Object.getPrototypeOf(item) !== runtime.types.火把?.prototype) continue;
      if (result.has(item)) throw new TypeError('Host checkpoint: torch belongs to multiple inventories');
      if (actor !== local) {
        const record = getWorldExplorationRecord(runtime, item);
        if (!record || record.actor !== actor || !record.carried() || record.frames.length)
          throw new TypeError('Host checkpoint: torch has no stable execution lifetime');
      }
      result.add(item);
    }
  return result;
}

export function omitCheckpointPrivateTorchTimers(game, torches) {
  const ids = new Set([...torches].map((item) => String(item.唯一标识)));
  for (const floor of Object.values(game.所有地牢层数据))
    filterSerializedTimerItems(floor, (item) => !ids.has(item.唯一标识符串));
}

/** Water registers the original carried item for the base mute countdown. A later
 * unequip or floor change does not turn that same item into a second world root. */
export function snapshotCheckpointPrivateWaterTimers(runtime, actor) {
  const world = runtime.state.world,
    floors = new Map(world.所有地牢层);
  floors.set(world.当前层数, { 所有计时器: world.所有计时器, 地牢数组: world.地牢 });
  const result = [];
  for (const item of actor.inventory.values()) {
    if (Object.getPrototypeOf(item) === runtime.types.火把?.prototype) continue;
    const occurrences = [];
    for (const [floor, data] of floors)
      for (const [index, timer] of data.所有计时器.entries())
        if (timer === item) occurrences.push({ floor, index });
    if (!occurrences.length) continue;
    const data = item.自定义数据,
      id = item.唯一标识,
      mute = data?.get?.('静默回合');
    if (
      actor === getLocalActor(runtime) ||
      actor.inventory.get(id) !== item ||
      getItemOwner(item) !== actor ||
      typeof id !== 'symbol' ||
      !(item instanceof runtime.types.物品) ||
      item.更新倒计时 !== runtime.types.物品.prototype.更新倒计时 ||
      Object.getPrototypeOf(data ?? {}) !== Map.prototype ||
      (data.has('静默回合') && (!Number.isSafeInteger(mute) || mute < 0 || mute > 30)) ||
      occurrences.length !== 1 ||
      [...floors.values()].some(({ 地牢数组 }) =>
        地牢数组.some((row) => row.some((cell) => cell.关联物品 === item)),
      )
    )
      throw Object.assign(new TypeError('Host checkpoint: invalid private water timer'), {
        code: 'CHECKPOINT_WATER_TIMER_STATE',
      });
    result.push({ id: String(id), ...occurrences[0] });
  }
  return result;
}

export function omitCheckpointPrivateWaterTimers(game, entries) {
  const ids = new Set(entries.map(({ id }) => id));
  for (const floor of Object.values(game.所有地牢层数据))
    filterSerializedTimerItems(floor, (item) => !ids.has(item.唯一标识符串));
}

/** Restore membership only. Do not equip again, thaw potions, burn durability or create portals. */
export function restoreCheckpointLocalTorches(runtime, local) {
  for (const item of local.inventory.values())
    if (
      Object.getPrototypeOf(item) === runtime.types.火把?.prototype &&
      item.已装备 &&
      !runtime.state.world.所有计时器.includes(item)
    )
      runtime.state.world.所有计时器.push(item);
}
