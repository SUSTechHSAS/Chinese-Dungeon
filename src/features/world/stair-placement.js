function invoke(callback, receiver, ...args) {
  return Reflect.apply(callback, receiver, args);
}

export function placeStairs(ports, room, icon, type) {
  const colors = ports.data.colors;
  const stairs = {
    类型: '楼梯',
    图标: icon,
    显示图标: icon,
    颜色索引: colors.length,
    使用: () => {
      let targetFloor =
        type === ports.data.downstairs ? ports.world.currentFloor + 1 : ports.world.currentFloor - 1;
      if (ports.world.currentFloor === null) targetFloor = 0;
      invoke(ports.floors.switchFloor, ports.legacyReceiver, targetFloor, false, null, true);
    },
    唯一标识: Symbol.for(`楼梯_${type}`),
    获取名称: () => (type === ports.data.downstairs ? '下楼楼梯' : '上楼楼梯'),
    自定义数据: new Map(),
    品质: 1,
    能否拾起: false,
    是否正常物品: false,
    是否隐藏: false,
    是否为隐藏物品: false,
    效果描述: null,
    已装备: false,
    装备槽位: null,
    堆叠数量: 1,
    最大堆叠数量: 1,
    颜色表: colors,
  };

  invoke(ports.placement.placeItemInRoom, ports.legacyReceiver, stairs, room, type);
}
