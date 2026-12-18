export {
  detachFollowingMercenaries,
  scheduleMercenaryArrival,
  placeActorOnCachedFloor,
} from './mercenary-travel.js';

export function consumeFloorLocator(ports, 新层数) {
  if (新层数 > ports.world.当前层数 && !ports.world.所有地牢层.has(新层数)) {
    const 定位器地图实例 =
      [...ports.actor.equipment.values()].find((item) => item instanceof ports.types.定位器地图) ||
      [...ports.actor.inventory.values()].find((item) => item instanceof ports.types.定位器地图);
    if (定位器地图实例) {
      if (定位器地图实例.堆叠数量 > 1) {
        定位器地图实例.堆叠数量--;
        Reflect.apply(ports.effects.getLog(ports.actor), undefined, ['消耗了一张定位器地图。', '信息']);
      } else {
        Reflect.apply(ports.effects.getDestroyItem(ports.actor), undefined, [定位器地图实例.唯一标识, true]);
        Reflect.apply(ports.effects.getLog(ports.actor), undefined, ['消耗了最后一张定位器地图！', '警告']);
      }
      Reflect.apply(ports.effects.getUpdateInventory(ports.actor), undefined, []);
      Reflect.apply(ports.effects.getUpdateEquipment(ports.actor), undefined, []);
    }
  }
}
export function moveTravellingPets(ports) {
  ports.actor.activePets.forEach((pet) => {
    if (!pet || !pet.是否已放置) return;
    const 瞬间移动 = Object.values(pet.自定义数据.get('装备') || {}).find(
      (item) => item instanceof ports.types.瞬间移动饰品,
    );
    if (瞬间移动) {
      pet.瞬移到玩家身旁();
    }
  });
}
