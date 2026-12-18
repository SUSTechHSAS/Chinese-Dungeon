function invoke(callback, receiver, ...args) {
  return Reflect.apply(callback, receiver, args);
}

/**
 * Select a subset of ordinary rooms and turn their recorded door pairs into
 * keyed doors.  The room list and dungeon remain shared world state; this
 * feature owns only the locking policy and its ordering.
 */
export function processLockedDoors(ports) {
  const lockedStartIndex = Math.floor(ports.world.roomList.length * 0.5);
  const candidates = ports.world.roomList.filter(
    (room) => room.门.length > 0 && room.id >= lockedStartIndex && room.类型 == '房间',
  );
  const lockedCount = Math.min(candidates.length, Math.floor(ports.random() * candidates.length * 0.5) + 1);

  for (let i = 0; i < lockedCount; i++) {
    if (candidates.length === 0) break;

    const targetRoom = candidates.splice(Math.floor(ports.random() * candidates.length), 1)[0];

    if (targetRoom.id !== 0) {
      const colorIndex = i % ports.data.colors.length;
      targetRoom.门.forEach((mainDoorPosition) => {
        const mainDoorCell = ports.world.dungeon[mainDoorPosition.y]?.[mainDoorPosition.x];
        if (mainDoorCell && mainDoorCell.标识) {
          const doorId = mainDoorCell.标识;
          for (let y = 0; y < ports.world.dungeonSize; y++) {
            for (let x = 0; x < ports.world.dungeonSize; x++) {
              const cell = ports.world.dungeon[y]?.[x];
              if (cell && cell.标识 === doorId && cell.背景类型 === ports.cellTypes.door) {
                cell.背景类型 = ports.cellTypes.lockedDoor;
                cell.钥匙ID = targetRoom.id;
                cell.颜色索引 = colorIndex;
                const doorInstance = ports.world.doorInstances.get(doorId);
                if (doorInstance) {
                  doorInstance.类型 = '上锁的门';
                  doorInstance.是否上锁 = true;
                }
              }
            }
          }
        }
      });
      ports.world.lockedRooms.push({ ...targetRoom, 颜色索引: colorIndex });
    }
  }

  ports.world.lockedRooms.forEach((room) => {
    const originalRoom = ports.world.roomList.find((candidate) => candidate.id === room.id);
    if (originalRoom) originalRoom.已解锁 = false;
  });
}

/** Place one matching key for each locked room using the existing item rule. */
export function generateKeys(ports) {
  const keyPlacementLimit = Math.floor(ports.world.roomList.length * 0.5);

  ports.world.lockedRooms.forEach((lockedRoom) => {
    const key = new ports.types.key({
      对应门ID: lockedRoom.id,
      颜色索引: lockedRoom.颜色索引,
      地牢层数: ports.world.currentFloor,
    });

    const availableRooms = ports.world.roomList.filter(
      (room) =>
        !ports.world.lockedRooms.some((locked) => locked.id === room.id) &&
        room.id < keyPlacementLimit &&
        room.类型 === '房间',
    );

    const targetRoom =
      availableRooms.length > 0 ? availableRooms[Math.floor(ports.random() * availableRooms.length)] : null;

    if (targetRoom && invoke(ports.placement.placeItemInRoom, ports.legacyReceiver, key, targetRoom)) {
      // Preserve the legacy success-only branch and its evaluation order.
    }
  });
}
