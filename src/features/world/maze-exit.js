export function generateMazeExit(ports, x, y) {
  const switchFloor = () =>
    Reflect.apply(ports.floors.switch, undefined, [ports.world.当前层数 + 1, false, null, true]);
  const stairs = {
    类型: '楼梯',
    图标: ports.stairIcons.down,
    显示图标: ports.stairIcons.down,
    颜色索引: ports.colors.length,
    使用: switchFloor,
    唯一标识: Symbol.for('楼梯_下楼'),
    获取名称: () => '下楼楼梯',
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
    颜色表: ports.colors,
  };

  if (Reflect.apply(ports.placement.isPositionAvailable, undefined, [x, y, false])) {
    Reflect.apply(ports.placement.placeItemInCell, undefined, [stairs, x, y, ports.cellTypes.downstairs]);
  } else {
    switchFloor();
  }
}
