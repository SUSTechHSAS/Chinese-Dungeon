export function createGameSaveReferences(ports) {
  const 全局物品标识映射 = new Map();
  [...ports.actor.inventory.values(), ...ports.actor.equipment.values()].forEach((物品实例) => {
    if (物品实例) {
      全局物品标识映射.set(物品实例.唯一标识, 物品实例.唯一标识.toString());
    }
  });
  ports.actor.activePets.forEach((pet) => {
    全局物品标识映射.set(pet.唯一标识, pet.唯一标识.toString());
  });
  const 当前楼层所有怪物 = ports.world.所有地牢层.get(ports.world.当前层数)?.所有怪物 || [];
  const 怪物索引映射 = new Map();
  当前楼层所有怪物.forEach((怪物, 索引) => 怪物索引映射.set(怪物, 索引));

  return { items: 全局物品标识映射, monsters: 怪物索引映射 };
}
