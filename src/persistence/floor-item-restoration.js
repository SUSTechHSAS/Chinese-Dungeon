import { restoreTimedMonsterReferences } from '../features/persistence/timed-monsters.js';

// One identity map spans floor items and inventories; misses are not cached.
export function restoreSharedFloorItem(ports, 物品数据, 全局物品实例映射, 全局物品标识映射) {
  let 实例 = 全局物品实例映射.get(物品数据.唯一标识符串);
  if (!实例) {
    实例 = Reflect.apply(ports.effects.getRestoreItem(ports.actor), undefined, [物品数据, 全局物品标识映射]);
    if (实例) 全局物品实例映射.set(物品数据.唯一标识符串, 实例);
  }
  return 实例;
}
export function restoreFloorGroundItems(ports, 楼层存档数据, 全局物品实例映射, 全局物品标识映射) {
  const 地上物品实例映射 = new Map();
  if (楼层存档数据.序列化地上物品) {
    楼层存档数据.序列化地上物品.forEach((物品数据) => {
      const 实例 = restoreSharedFloorItem(ports, 物品数据, 全局物品实例映射, 全局物品标识映射);
      if (实例) {
        地上物品实例映射.set(物品数据.唯一标识符串, 实例);
        实例.x = 物品数据.配置?.x ?? null;
        实例.y = 物品数据.配置?.y ?? null;
      }
    });
  }
  return 地上物品实例映射;
}
export function restoreFloorTimers(ports, 楼层数据, 楼层存档数据, 全局物品实例映射, 全局物品标识映射, 层号) {
  if (楼层存档数据.序列化物品列表) {
    楼层数据.所有计时器 = 楼层存档数据.序列化物品列表
      .map((物品数据) => restoreSharedFloorItem(ports, 物品数据, 全局物品实例映射, 全局物品标识映射))
      .filter((b) => b != null);
  }
  restoreTimedMonsterReferences(ports, 楼层数据, 楼层存档数据, 层号);
}
// Iterate the live map: restoring shop inventory may introduce further shops.
export function restoreFloorItemLinks(ports, 楼层数据, 全局物品实例映射, 全局物品标识映射) {
  for (const 物品实例 of 全局物品实例映射.values()) {
    if (物品实例 instanceof ports.types.折跃门) {
      // Room IDs are floor-local, while this item map spans every cached floor.
      // Only this floor's exact ground source may resolve against its rooms.
      // Otherwise a later floor with the same ID rewrites an earlier gate.
      if (楼层数据.地牢数组?.[物品实例.y]?.[物品实例.x]?.关联物品 !== 物品实例) continue;
      const 目标房间ID = 物品实例.自定义数据.get('目标房间');
      if (目标房间ID !== null && 目标房间ID !== undefined) {
        const 目标房间 = 楼层数据.房间列表.find((r) => r.id === 目标房间ID.id);
        if (目标房间) {
          物品实例.自定义数据.set('目标房间', 目标房间);
        }
      } else {
        物品实例.自定义数据.set('目标房间', null);
      }
    } else if (物品实例 instanceof ports.types.神秘商人 || 物品实例 instanceof ports.types.物品祭坛) {
      const 库存序列化 = 物品实例.自定义数据.get('库存序列化') || [];
      const 恢复后库存 = [];
      库存序列化.forEach((物品数据) => {
        const 库存物品实例 = restoreSharedFloorItem(ports, 物品数据, 全局物品实例映射, 全局物品标识映射);
        if (库存物品实例) {
          恢复后库存.push(库存物品实例);
        }
      });
      物品实例.自定义数据.set('库存', 恢复后库存);
    }
  }
}
export function restoreFloorSpawnerLinks(ports, 楼层数据, 地上物品实例映射, 全局物品实例映射) {
  const allFloorItems = [...(楼层数据.所有计时器 || []), ...(地上物品实例映射.values() || [])];
  allFloorItems.forEach((item) => {
    if (item instanceof ports.types.刷怪笼 && item.临时生成物标识列表) {
      item.自定义数据.set(
        '当前生成物列表',
        item.临时生成物标识列表
          .map((id) => {
            if (typeof id === 'string' && id.startsWith('怪物_')) {
              const index = parseInt(id.split('_')[1]);
              return 楼层数据.所有怪物[index] || null;
            }
            return 全局物品实例映射.get(id) || null;
          })
          .filter(Boolean),
      );
      delete item.临时生成物标识列表;
    }
  });
}
