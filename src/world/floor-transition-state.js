import { scheduleMercenaryArrival, placeActorOnCachedFloor } from '../features/player/mercenary-travel.js';
export function observeDepartingFloor(ports) {
  return {
    地牢数组: ports.world.地牢,
    房间列表: ports.world.房间列表,
    门实例列表: ports.world.门实例列表,
    玩家位置: { x: ports.actor.position.x, y: ports.actor.position.y },
    上锁房间列表: ports.world.上锁房间列表,
    已访问房间: ports.world.已访问房间,
    地牢生成方式: ports.world.地牢生成方式,
    已揭示洞穴格子: Reflect.apply(ports.effects.getClone(ports.actor), undefined, [
      ports.world.已揭示洞穴格子,
    ]),
    房间地图: ports.world.房间地图,
    所有怪物: ports.world.所有怪物,
    玩家初始位置: { x: ports.actor.spawnPosition.x, y: ports.actor.spawnPosition.y },
    所有计时器: ports.world.所有计时器,
    怪物状态表: ports.world.怪物状态表,
    怪物动画状态: ports.world.怪物动画状态,
    当前天气效果: [...ports.world.当前天气效果],
  };
}
export function storeDepartingFloor(ports, 完全重生, 通过楼梯切换) {
  if (ports.world.当前层数 !== null && !完全重生) {
    const 待保存楼层数据 = ports.world.所有地牢层.get(ports.world.当前层数) || {};
    待保存楼层数据.地牢数组 = ports.world.地牢;
    待保存楼层数据.房间列表 = ports.world.房间列表;
    待保存楼层数据.门实例列表 = ports.world.门实例列表;
    if (通过楼梯切换) {
      待保存楼层数据.玩家位置 = { x: ports.actor.position.x, y: ports.actor.position.y };
    } else {
      if (!待保存楼层数据.玩家位置) {
        待保存楼层数据.玩家位置 = {
          x: ports.actor.spawnPosition.x,
          y: ports.actor.spawnPosition.y,
        };
      }
    }
    待保存楼层数据.上锁房间列表 = ports.world.上锁房间列表;
    待保存楼层数据.已访问房间 = ports.world.已访问房间;
    待保存楼层数据.地牢生成方式 = ports.world.地牢生成方式;
    待保存楼层数据.已揭示洞穴格子 = Reflect.apply(ports.effects.getClone(ports.actor), undefined, [
      ports.world.已揭示洞穴格子,
    ]);
    待保存楼层数据.房间地图 = ports.world.房间地图;
    待保存楼层数据.所有怪物 = ports.world.所有怪物;
    待保存楼层数据.玩家初始位置 = {
      x: ports.actor.spawnPosition.x,
      y: ports.actor.spawnPosition.y,
    };
    待保存楼层数据.所有计时器 = ports.world.所有计时器;
    待保存楼层数据.怪物状态表 = ports.world.怪物状态表;
    待保存楼层数据.怪物动画状态 = ports.world.怪物动画状态;
    待保存楼层数据.当前天气效果 = [...ports.world.当前天气效果];
    ports.world.所有地牢层.set(ports.world.当前层数, 待保存楼层数据);
  } else {
    ports.world.传送点列表 = [];
  }
}
export function activateCachedFloor(ports, 新层数, 携带的佣兵, 目标坐标) {
  const mercenaryPorts = ports.mercenary || ports;
  const 新地牢数据 = ports.world.所有地牢层.get(新层数);
  ports.world.地牢 = 新地牢数据.地牢数组;
  ports.world.地牢大小 = ports.world.地牢.length;
  ports.world.房间列表 = 新地牢数据.房间列表;
  ports.world.门实例列表 = 新地牢数据.门实例列表;
  ports.world.上锁房间列表 = 新地牢数据.上锁房间列表;
  ports.world.已访问房间 = 新地牢数据.已访问房间;
  ports.world.已揭示洞穴格子 = Reflect.apply(ports.effects.getClone(ports.actor), undefined, [
    新地牢数据.已揭示洞穴格子,
  ]);
  ports.world.地牢生成方式 = 新地牢数据.地牢生成方式;
  ports.world.房间地图 = 新地牢数据.房间地图;
  ports.world.所有怪物 = 新地牢数据.所有怪物;
  // Native special-floor producers replace these roots. A cached floor resumes its own
  // captured maps, while legacy caches without them keep their previous compatibility path.
  if (Object.hasOwn(新地牢数据, '怪物状态表')) ports.world.怪物状态表 = 新地牢数据.怪物状态表;
  if (Object.hasOwn(新地牢数据, '怪物动画状态')) ports.world.怪物动画状态 = 新地牢数据.怪物动画状态;

  scheduleMercenaryArrival(mercenaryPorts, 携带的佣兵);
  ports.world.所有计时器 = 新地牢数据.所有计时器;
  Reflect.apply(ports.effects.getSetSpawnPosition(ports.actor), undefined, [新地牢数据.玩家初始位置]);
  ports.world.当前天气效果 = 新地牢数据.当前天气效果 || [];

  placeActorOnCachedFloor(mercenaryPorts, 新地牢数据, 目标坐标);
}
