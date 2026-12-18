function requireActor(actor, ports) {
  if (actor == null || typeof ports.assertActor !== 'function')
    throw new TypeError('Door unlock requires an explicit actor');
  ports.assertActor(actor);
}

/** Match one key to one locked door using the live floor supplied by the application. */
export function canKeyInteract(actor, key, door, ports) {
  requireActor(actor, ports);
  if (door.类型 !== '上锁的门') return false;

  const keyDoorId = key.自定义数据.get('对应门ID');
  const keyFloor = key.自定义数据.get('地牢层数');
  if (keyFloor == -1 && keyDoorId == -1) return true;
  if (keyFloor == -1) return keyDoorId == door.房间ID;
  if (keyFloor == ports.world.getFloor(actor)) return keyDoorId == door.房间ID;
  return false;
}

/** Master keys keep their original door-type-only predicate. */
export function canMasterKeyInteract(actor, door, ports) {
  requireActor(actor, ports);
  return door.类型 === '上锁的门';
}

/** Keep the door's original inventory scan while making its actor and world dependency explicit. */
export function tryUnlockDoor(actor, door, inventory, ports) {
  requireActor(actor, ports);
  return [...inventory.values()].some((item) => ports.keys.canInteract(actor, item, door));
}
