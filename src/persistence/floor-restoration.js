import { createFloorRecord, restoreFloorDoors, restoreFloorGrid } from './floor-grid-restoration.js';
import {
  restoreFloorGroundItems,
  restoreFloorTimers,
  restoreFloorItemLinks,
  restoreFloorSpawnerLinks,
} from './floor-item-restoration.js';
import {
  restoreFloorMonsters,
  restoreFloorMonsterLinks,
  restoreCentipedeLinks,
  restoreFloorSummons,
  restoreRoyalGuardLinks,
} from './floor-monster-restoration.js';
import { restoreFloorRewardData, restoreFloorChallengeData } from './floor-room-restoration.js';

/** Ordered reconstruction, not a transaction: failures retain already performed world/item/actor writes. */
export function restoreFloor(ports, 层号, 楼层存档数据, 全局物品实例映射, 全局物品标识映射) {
  ports.console.log(`开始恢复楼层 ${层号}`);
  if (!楼层存档数据) {
    ports.console.warn(`楼层 ${层号} 存档数据无效，跳过恢复`);
    return null;
  }
  try {
    const 楼层数据 = createFloorRecord(ports, 楼层存档数据);
    const 地上物品实例映射 = restoreFloorGroundItems(ports, 楼层存档数据, 全局物品实例映射, 全局物品标识映射);
    const 门实例映射 = restoreFloorDoors(ports, 楼层数据, 楼层存档数据, 全局物品标识映射);
    restoreFloorGrid(ports, 楼层数据, 楼层存档数据, 全局物品实例映射, 门实例映射);
    restoreFloorRewardData(楼层数据, 楼层存档数据);
    const 当前楼层怪物映射 = restoreFloorMonsters(ports, 楼层数据, 楼层存档数据, 全局物品实例映射);
    restoreFloorMonsterLinks(ports, 楼层数据, 当前楼层怪物映射);
    restoreCentipedeLinks(ports, 楼层数据);
    restoreFloorTimers(ports, 楼层数据, 楼层存档数据, 全局物品实例映射, 全局物品标识映射, 层号);
    restoreFloorItemLinks(ports, 楼层数据, 全局物品实例映射, 全局物品标识映射);
    restoreFloorChallengeData(楼层数据, 楼层存档数据, 全局物品标识映射, 当前楼层怪物映射, ports.types);
    restoreFloorSummons(ports, 楼层数据, 楼层存档数据);
    restoreRoyalGuardLinks(ports, 楼层数据);
    restoreFloorSpawnerLinks(ports, 楼层数据, 地上物品实例映射, 全局物品实例映射);
    ports.console.log(`楼层 ${层号} 恢复完成`);
    return 楼层数据;
  } catch (e) {
    ports.console.error(`恢复楼层 ${层号} 失败:`, e);
    return null;
  }
}
