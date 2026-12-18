/**
 * features/monsters/activation
 * Room activation and the speed aura. The tracking counter resets here because the per-monster
 * pass below increments it again for whoever ends up adjacent to the player.
 */
import { getActiveEquipment } from '../player/equipment-query.js';

export function activateRoomMonsters(ports) {
  const actor = ports.actor;
  const 当前房间ID = ports.localIsObserver ? null : ports.world.房间地图[actor.position.y][actor.position.x];
  if (!ports.localIsObserver) actor.trackingMonsterCount = 0;
  // Each player wakes the monsters of the room they stand in (v1535 had one player). The local
  // actor's room keeps its place in the returned context.
  const 玩家房间 = new Set(ports.localIsObserver ? [] : [当前房间ID]);
  for (const other of ports.actors ?? [])
    if (other !== actor && (!ports.localIsObserver || other.attributes.当前生命值 > 0)) {
      玩家房间.add(ports.world.房间地图[other.position.y]?.[other.position.x]);
      if (ports.localIsObserver) other.trackingMonsterCount = 0;
    }

  const 玩家穿了潜行靴子 =
    !ports.localIsObserver && getActiveEquipment(actor).some((item) => item instanceof ports.types.潜行靴子);
  const 有金质装备 =
    !ports.localIsObserver &&
    getActiveEquipment(actor)
      .filter((v) => v != null)
      .some((装备) => 装备.材质 === ports.data.材质.金质);

  ports.world.所有怪物.forEach((m) => {
    if (ports.shouldTickMonster?.(m) === false) return;
    if (ports.world.地牢[m.y]?.[m.x]?.关联物品 instanceof ports.types.传送带) return;
    if (玩家房间.has(ports.world.房间地图[m.y][m.x])) {
      m.状态 = ports.data.怪物状态.活跃;
    }
    if (m instanceof ports.types.超速怪物 && m.状态 === ports.data.怪物状态.活跃) {
      const 范围 = m.加速范围;
      const 加速值 = m.加速回合数;
      for (let dy = -范围; dy <= 范围; dy++) {
        for (let dx = -范围; dx <= 范围; dx++) {
          const x = m.x + dx;
          const y = m.y + dy;
          const 邻居 = ports.world.地牢[y]?.[x]?.关联怪物;
          if (邻居 && 邻居.状态 === ports.data.怪物状态.活跃 && ports.shouldTickMonster?.(邻居) !== false) {
            邻居.本回合行动次数 = 加速值;
          }
        }
      }
    }
  });

  return { 当前房间ID, 玩家穿了潜行靴子, 有金质装备 };
}
