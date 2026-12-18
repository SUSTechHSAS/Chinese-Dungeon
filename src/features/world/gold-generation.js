function invoke(callback, receiver, ...args) {
  return Reflect.apply(callback, receiver, args);
}

export function generateGold(ports) {
  const ordinaryRoomChance = 0.3;
  const lockedRoomChance = 0.7;
  const availableRooms = ports.world.roomList.filter((room) => room.类型 == '房间');

  availableRooms.forEach((room) => {
    let spawnChance = ordinaryRoomChance;
    let maximumAmount = 9 + ports.world.currentFloor;

    if (ports.world.lockedRooms.some((lockedRoom) => lockedRoom.id === room.id)) {
      spawnChance = lockedRoomChance;
      maximumAmount = 22 + ports.world.currentFloor;
    }

    if (ports.random() < spawnChance) {
      const amount = Math.min(Math.floor(ports.random() * maximumAmount) + 1, ports.data.maxStack);
      const gold = new ports.types.gold({ 数量: amount });
      invoke(ports.placement.placeItemInRoom, ports.legacyReceiver, gold, room);
    }
  });
}
