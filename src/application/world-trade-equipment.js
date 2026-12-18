const own = (object, key) => Object.getOwnPropertyDescriptor(object, key);

/** Admission is read-only: an equipped offer keeps its exact source slot until commit. */
export function readTradeEquipmentState(actor, item) {
  if (!(actor.equipment instanceof Map) || Object.getPrototypeOf(actor.equipment) !== Map.prototype)
    return null;
  const equipped = own(item, '已装备');
  const slot = own(item, '装备槽位');
  const entries = [...Map.prototype.entries.call(actor.equipment)].filter(([, value]) => value === item);
  if (equipped?.value === false) return entries.length === 0 ? { equipped: false, slot: null } : null;
  if (
    equipped?.value !== true ||
    !equipped.writable ||
    !slot?.writable ||
    !Number.isSafeInteger(slot.value) ||
    slot.value < 1 ||
    entries.length !== 1 ||
    entries[0][0] !== slot.value
  )
    return null;
  return { equipped: true, slot: slot.value };
}

/** A carried, equipped torch's passive timer is retired with its slot, not transferred lit. */
export function canRetireEquippedTradeTimer(runtime, actor, item, floor = runtime.state.world) {
  const world = runtime.state.world;
  return (
    Object.getPrototypeOf(item) === runtime.types.火把?.prototype &&
    readTradeEquipmentState(actor, item)?.equipped === true &&
    (floor === world || floor === world.所有地牢层?.get(world.当前层数))
  );
}
