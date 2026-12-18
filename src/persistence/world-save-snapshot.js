import { deepClone } from '../features/items/cloning.js';
export function snapshotWorldSave(ports, 全局物品标识映射) {
  const 当前楼层临时数据 = {
    地牢数组: ports.world.地牢,
    房间列表: ports.world.房间列表,
    上锁房间列表: ports.world.上锁房间列表,
    已访问房间: ports.world.已访问房间,
    房间地图: ports.world.房间地图,
    门实例列表: ports.world.门实例列表,
    所有怪物: ports.world.所有怪物,
    所有计时器: ports.world.所有计时器,
    玩家初始位置: ports.actor.spawnPosition,
    玩家位置: ports.actor.position,
    当前天气效果:
      ports.world.当前天气效果.length == 0 ? ports.game.自定义全局设置.全局天气 : ports.world.当前天气效果,
    已放置配方卷轴: ports.world.所有地牢层.get(ports.world.当前层数)?.已放置配方卷轴 || false,
    地牢生成方式: ports.world.地牢生成方式,
    已揭示洞穴格子: deepClone(ports.world.已揭示洞穴格子),
  };

  const 序列化所有楼层数据 = {};
  for (const [层号, 楼层数据] of ports.world.所有地牢层.entries()) {
    if (层号 !== ports.world.当前层数)
      序列化所有楼层数据[层号] = Reflect.apply(ports.effects.getSerializeFloor(ports.actor), undefined, [
        层号,
        楼层数据,
        全局物品标识映射,
      ]);
  }
  if (ports.world.当前层数 !== null) {
    序列化所有楼层数据[ports.world.当前层数] = Reflect.apply(
      ports.effects.getSerializeFloor(ports.actor),
      undefined,
      [ports.world.当前层数, 当前楼层临时数据, 全局物品标识映射],
    );
  }
  const 序列化所有传送门 = ports.world.所有传送门
    .map((p) => Reflect.apply(ports.effects.getSerializeItem(ports.actor), undefined, [p]))
    .filter(Boolean);

  return { floors: 序列化所有楼层数据, portals: 序列化所有传送门 };
}
export function snapshotSurvivalBackups(ports, 全局物品标识映射, 怪物索引映射) {
  return ports.game.生存挑战备份单元格.map((备份) => ({
    x: 备份.x,
    y: 备份.y,
    类型: 备份.类型,
    背景类型: 备份.背景类型,
    墙壁: { ...备份.墙壁 },
    关联物品标识: 备份.关联物品 ? 全局物品标识映射.get(备份.关联物品.唯一标识) : null,
    关联怪物索引: 备份.关联怪物 ? 怪物索引映射.get(备份.关联怪物) : null,
    颜色索引: 备份.颜色索引,
    标识: 备份.标识 ? 备份.标识.toString() : null,
  }));
}
