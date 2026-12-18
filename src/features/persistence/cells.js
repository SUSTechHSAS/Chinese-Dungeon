import { customMapStairIdentity } from '../world/stair-placeholder-identity.js';

/** Fast comparison for the network projection's unchanged terrain. Linked cells and nested
 * terrain use the ordinary codec. Network exploration does not serialize the local 已揭示 flag. */
export function matchesNetworkTerrain(cell, record, wallType, defaultColor) {
  if (
    cell.关联物品 || cell.关联怪物 || cell.标识 || cell.配对单元格位置 || cell.药水数据 ||
    record.关联物品标识 !== undefined || record.关联物品图标 !== undefined ||
    record.关联怪物索引 !== undefined || record.标识符串 !== undefined ||
    record.配对单元格位置 !== undefined || record.药水数据 !== undefined ||
    record.类型 !== (cell.类型 ?? undefined) ||
    record.背景类型 !== (cell.背景类型 === wallType ? undefined : cell.背景类型) ||
    record.是否强制墙壁 !== (cell.是否强制墙壁 ? true : undefined) ||
    record.环境 !== (cell.环境 || undefined) ||
    record.已探索暗河 !== (cell.已探索暗河 ? true : undefined) ||
    record.钥匙ID !== (cell.钥匙ID ?? undefined) ||
    record.颜色索引 !== (cell.颜色索引 === defaultColor ? undefined : cell.颜色索引) ||
    record.isOneWay !== (cell.isOneWay ? true : undefined) ||
    record.isChallengeOneWay !== (cell.isChallengeOneWay ? true : undefined) ||
    record.oneWayAllowedDirection !== (cell.oneWayAllowedDirection || undefined) ||
    record.doorOrientation !== (cell.doorOrientation || undefined) ||
    record.阻碍视野 !== (cell.阻碍视野 || undefined)
  ) return false;

  const walls = record.墙壁;
  let wallCount = 0;
  for (const direction in cell.墙壁) {
    if (!cell.墙壁[direction]) continue;
    if (!walls || !Object.hasOwn(walls, direction)) return false;
    wallCount++;
  }
  return walls ? wallCount === Object.keys(walls).length : wallCount === 0;
}

/** Cell save encoding/decoding. Constructors and live rules arrive through ports. */
export function serializeCell(单元格实例, 物品标识映射, 怪物索引映射, ports) {
  if (!单元格实例) return null;
  try {
    const 序列化数据 = {};

    if (单元格实例.类型 !== null) 序列化数据.类型 = 单元格实例.类型;
    if (单元格实例.背景类型 !== ports.data.单元格类型.墙壁) 序列化数据.背景类型 = 单元格实例.背景类型;
    if (单元格实例.是否强制墙壁) 序列化数据.是否强制墙壁 = true;
    if (单元格实例.环境) 序列化数据.环境 = 单元格实例.环境;
    if (单元格实例.已探索暗河) 序列化数据.已探索暗河 = true;
    if (单元格实例.已揭示) 序列化数据.已揭示 = true;
    if (单元格实例.环境 === ports.data.环境类型.药水水域 && 单元格实例.药水数据)
      序列化数据.药水数据 = 单元格实例.药水数据;

    const 墙壁数据 = {};
    let 有墙 = false;
    for (const 方向 in 单元格实例.墙壁) {
      if (单元格实例.墙壁[方向]) {
        墙壁数据[方向] = true;
        有墙 = true;
      }
    }
    if (有墙) 序列化数据.墙壁 = 墙壁数据;

    if (单元格实例.钥匙ID !== null) 序列化数据.钥匙ID = 单元格实例.钥匙ID;
    if (单元格实例.颜色索引 !== ports.data.颜色表.length) 序列化数据.颜色索引 = 单元格实例.颜色索引;

    if (
      单元格实例.类型 === ports.data.单元格类型.楼梯下楼 ||
      单元格实例.类型 === ports.data.单元格类型.楼梯上楼
    ) {
      if (单元格实例.关联物品?.图标) 序列化数据.关联物品图标 = 单元格实例.关联物品.图标;
      const stairId = String(单元格实例.关联物品?.唯一标识);
      if (
        stairId === customMapStairIdentity(单元格实例.类型, ports.world.当前层数, 单元格实例.x, 单元格实例.y)
      )
        序列化数据.关联物品标识 = stairId;
    } else if (单元格实例.关联物品) {
      const 关联物品标识 = 物品标识映射.get(单元格实例.关联物品.唯一标识);
      if (关联物品标识) 序列化数据.关联物品标识 = 关联物品标识;
      else {
        const serializedItem = Reflect.apply(ports.effects.getSerializeItem(ports.actor), undefined, [
          单元格实例.关联物品,
        ]);
        if (serializedItem) {
          序列化数据.关联物品标识 = serializedItem.唯一标识符串;
          if (!物品标识映射.has(单元格实例.关联物品.唯一标识))
            物品标识映射.set(单元格实例.关联物品.唯一标识, 序列化数据.关联物品标识);
        }
      }
    }

    if (单元格实例.关联怪物) {
      const 关联怪物索引 = 怪物索引映射.get(单元格实例.关联怪物);
      if (关联怪物索引 !== undefined) 序列化数据.关联怪物索引 = 关联怪物索引;
    }

    if (单元格实例.标识) 序列化数据.标识符串 = 单元格实例.标识.toString();
    if (单元格实例.配对单元格位置) 序列化数据.配对单元格位置 = { ...单元格实例.配对单元格位置 };
    if (单元格实例.isOneWay) 序列化数据.isOneWay = true;
    if (单元格实例.isChallengeOneWay) 序列化数据.isChallengeOneWay = true;
    if (单元格实例.oneWayAllowedDirection)
      序列化数据.oneWayAllowedDirection = 单元格实例.oneWayAllowedDirection;
    if (单元格实例.doorOrientation) 序列化数据.doorOrientation = 单元格实例.doorOrientation;
    if (单元格实例.阻碍视野) 序列化数据.阻碍视野 = 单元格实例.阻碍视野;

    return 序列化数据;
  } catch (e) {
    ports.console.error(`序列化单元格 (${单元格实例.x}, ${单元格实例.y}) 失败:`, e);
    return null;
  }
}

export function restoreCell(单元格数据, x, y, 全局物品实例映射, 怪物实例映射, 门实例映射, ports) {
  const 单元格实例 = new ports.types.单元格(x, y);
  if (!单元格数据) return 单元格实例;

  单元格实例.是否强制墙壁 = 单元格数据.是否强制墙壁 || false;
  单元格实例.类型 = 单元格数据.类型 ?? null;
  单元格实例.背景类型 = 单元格数据.背景类型 ?? ports.data.单元格类型.墙壁;
  单元格实例.环境 = 单元格数据.环境 || null;
  单元格实例.已探索暗河 = 单元格数据.已探索暗河 || false;
  单元格实例.已揭示 = 单元格数据.已揭示 ?? false;
  单元格实例.墙壁 = { 上: false, 右: false, 下: false, 左: false, ...单元格数据.墙壁 };
  单元格实例.钥匙ID = 单元格数据.钥匙ID ?? null;
  单元格实例.颜色索引 = 单元格数据.颜色索引 ?? ports.data.颜色表.length;
  单元格实例.阻碍视野 = 单元格数据.阻碍视野 ?? false;

  单元格实例.关联物品 = null;
  单元格实例.关联怪物 = null;

  if (
    单元格实例.类型 === ports.data.单元格类型.楼梯下楼 ||
    单元格实例.类型 === ports.data.单元格类型.楼梯上楼
  ) {
    const 图标 =
      单元格数据.关联物品图标 ||
      (单元格实例.类型 === ports.data.单元格类型.楼梯下楼
        ? ports.render.楼梯图标.下楼
        : ports.render.楼梯图标.上楼);
    单元格实例.关联物品 = {
      类型: '楼梯',
      图标,
      显示图标: 图标,
      颜色索引: ports.data.颜色表.length,
      唯一标识: Symbol.for(`楼梯_${单元格实例.类型}`),
      获取名称: () => (单元格实例.类型 === ports.data.单元格类型.楼梯下楼 ? '下楼楼梯' : '上楼楼梯'),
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
      颜色表: ports.data.颜色表,
      // v1535's restored stair placeholder lacked the item hooks, so interacting on restored stairs
      // threw inside collection before the stairs' own 使用 could run.
      当被收集: () => false,
      可堆叠于: () => false,
      使用: async () => {
        const 目标层数 =
          单元格实例.类型 === ports.data.单元格类型.楼梯下楼
            ? ports.world.当前层数 + 1
            : ports.world.当前层数 - 1;
        await Reflect.apply(ports.effects.getSwitchFloor(ports.actor), undefined, [
          目标层数,
          false,
          null,
          true,
          null,
          ports.actor,
        ]);
      },
    };
  } else if (单元格数据.关联物品标识) {
    const 物品实例 = 全局物品实例映射.get(单元格数据.关联物品标识);
    if (物品实例) {
      单元格实例.关联物品 = 物品实例;
      物品实例.x = x;
      物品实例.y = y;
    } else {
      ports.console.warn(`单元格 (${x},${y}) 关联物品标识 ${单元格数据.关联物品标识} 未找到对应实例`);
    }
  }

  if (单元格数据.关联怪物索引 !== null && 单元格数据.关联怪物索引 !== undefined)
    单元格实例.关联怪物 = 单元格数据.关联怪物索引;

  if (单元格数据.标识符串) {
    const 门实例 = 门实例映射.get(单元格数据.标识符串);
    if (门实例) 单元格实例.标识 = 门实例.唯一标识;
    else 单元格实例.临时门标识符串 = 单元格数据.标识符串;
  }
  if (单元格数据.环境 === ports.data.环境类型.药水水域 && 单元格数据.药水数据)
    单元格实例.药水数据 = 单元格数据.药水数据;
  单元格实例.配对单元格位置 = 单元格数据.配对单元格位置 || null;
  单元格实例.isOneWay = 单元格数据.isOneWay || false;
  单元格实例.isChallengeOneWay = 单元格数据.isChallengeOneWay || false;
  单元格实例.oneWayAllowedDirection = 单元格数据.oneWayAllowedDirection || null;
  单元格实例.doorOrientation = 单元格数据.doorOrientation || null;

  return 单元格实例;
}
