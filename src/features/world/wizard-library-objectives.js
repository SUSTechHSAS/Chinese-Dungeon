export function checkWizardCrystalObjective(ports) {
  let destroyedCount = 0;
  for (const row of ports.world.地牢) {
    for (const cell of row) {
      if (
        Reflect.apply(ports.isMagicCrystal, undefined, [cell.关联物品]) &&
        cell.关联物品.自定义数据.get('已摧毁')
      ) {
        destroyedCount++;
      }
    }
  }
  if (destroyedCount >= 4) Reflect.apply(ports.specialLevels.generateFinalPortal, undefined, []);
}

export function generateWizardFinalPortal(ports) {
  const centerRoom = ports.world.房间列表.find((room) => room.名称 === '中央大厅');
  const finalRoom = ports.world.房间列表.find((room) => room.名称 === '最终秘室');
  if (centerRoom && finalRoom) {
    const place = ports.placement.placeItemInRoom;
    const Portal = ports.constructors.portal;
    const portal = Reflect.construct(Portal, [{ 目标房间: finalRoom, 是否为隐藏物品: false }]);
    Reflect.apply(place, undefined, [portal, centerRoom, ports.cellTypes.item, false, true]);
    Reflect.apply(ports.notifications.show, undefined, [
      '一股强大的魔法能量汇聚在中央大厅，开启了一道传送门！',
      '成功',
    ]);
  }
}
