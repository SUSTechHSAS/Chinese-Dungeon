// Floor containers and geometry. Constructor and world-size reads remain live.
export function createFloorRecord(ports, 楼层存档数据) {
  const 楼层数据 = {
    玩家位置: 楼层存档数据.玩家位置,
    玩家初始位置:
      楼层存档数据.玩家初始位置 &&
      楼层存档数据.玩家初始位置.x !== undefined &&
      楼层存档数据.玩家初始位置.y !== undefined
        ? { ...楼层存档数据.玩家初始位置 }
        : { x: 50, y: 50 },
    房间列表: [...(楼层存档数据.房间列表 || [])],
    上锁房间列表: [...(楼层存档数据.上锁房间列表 || [])],
    已访问房间: new Set(楼层存档数据.已访问房间数组 || []),
    房间地图: [...(楼层存档数据.房间地图 || [])],
    地牢数组: [],
    所有怪物: [],
    所有计时器: [],
    门实例列表: new Map(),
    地牢生成方式: 楼层存档数据.地牢生成方式 || 'default',
    已揭示洞穴格子: 楼层存档数据.已揭示洞穴格子 || new Set(),
    当前天气效果: [...(楼层存档数据.当前天气效果 || [])],
  };
  ports.world.地牢大小 = 楼层存档数据.序列化地牢格子?.length;
  if (楼层数据.地牢生成方式 === 'cave' && 楼层数据.已揭示洞穴格子) {
    楼层数据.已揭示洞穴格子 = new Set(楼层数据.已揭示洞穴格子);
  }
  return 楼层数据;
}
export function restoreFloorDoors(ports, 楼层数据, 楼层存档数据, 全局物品标识映射) {
  const 门实例映射 = new Map();
  if (楼层存档数据.序列化门实例) {
    楼层存档数据.序列化门实例.forEach((门数据) => {
      let 唯一标识;
      const 现有符号 = 全局物品标识映射.get(门数据.唯一标识符串);
      if (现有符号) {
        唯一标识 = 现有符号;
      } else {
        唯一标识 = Symbol.for(门数据.唯一标识符串.slice(7, -1));
        全局物品标识映射.set(门数据.唯一标识符串, 唯一标识);
      }

      const 实例 = new ports.types.门({
        关联房间ID: 门数据.房间ID,
        位置: { ...门数据.所在位置 },
      });
      实例.唯一标识 = 唯一标识;
      实例.类型 = 门数据.类型;
      实例.是否上锁 = 门数据.是否上锁;
      楼层数据.门实例列表.set(唯一标识, 实例);
      门实例映射.set(门数据.唯一标识符串, 实例);
    });
  }
  return 门实例映射;
}
export function restoreFloorGrid(ports, 楼层数据, 楼层存档数据, 全局物品实例映射, 门实例映射) {
  楼层数据.地牢数组 = Array(ports.world.地牢大小)
    .fill()
    .map((_, y) =>
      Array(ports.world.地牢大小)
        .fill()
        .map((_, x) => {
          const 单元格数据 = 楼层存档数据.序列化地牢格子?.[y]?.[x];
          return Reflect.apply(ports.effects.getRestoreCell(ports.actor), undefined, [
            单元格数据,
            x,
            y,
            全局物品实例映射,
            new Map(),
            门实例映射,
          ]);
        }),
    );
  for (let y = 0; y < ports.world.地牢大小; y++) {
    for (let x = 0; x < ports.world.地牢大小; x++) {
      const 单元格 = 楼层数据.地牢数组[y][x];
      if (单元格.临时门标识符串) {
        const 门实例 = 门实例映射.get(单元格.临时门标识符串);
        if (门实例) {
          单元格.标识 = 门实例.唯一标识;
        }
        delete 单元格.临时门标识符串;
      }
    }
  }
}
