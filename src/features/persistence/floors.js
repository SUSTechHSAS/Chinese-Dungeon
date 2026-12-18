import { isChaosRift } from '../monsters/chaos-rift-lifecycle.js';
import { encodeTimedMonsterReferences, isTimedMonsterReferenceList } from './timed-monsters.js';

/** Floor snapshot encoding. Ordering and reference maps follow the v1 save protocol. */
export function serializeFloor(层号, 楼层原始数据, 全局物品标识映射, ports) {
  ports.console.log(`开始序列化楼层 ${层号}`);
  if (!楼层原始数据) {
    ports.console.warn(`楼层 ${层号} 数据不存在，跳过序列化`);
    return null;
  }
  try {
    const {
      地牢数组 = [],
      房间列表 = [],
      上锁房间列表 = [],
      已访问房间 = new Set(),
      房间地图 = [],
      门实例列表 = new Map(),
      所有怪物 = [],
      所有计时器 = [],
      玩家初始位置 = { x: 0, y: 0 },
      玩家位置 = 玩家位置,
      当前天气效果 = [],
      已揭示洞穴格子 = 已揭示洞穴格子,
      地牢生成方式 = 地牢生成方式,
    } = 楼层原始数据;

    // The native network projector has already walked and checked these same roots in row order.
    const groundItems = ports.groundItems ?? [];
    if (!ports.groundItems) {
      for (const row of 地牢数组)
        for (const cell of row ?? []) if (cell?.关联物品) groundItems.push(cell.关联物品);
    }
    for (const item of groundItems)
      if (!全局物品标识映射.has(item.唯一标识))
        全局物品标识映射.set(item.唯一标识, item.唯一标识.toString());
    const serializeGroundItem = ports.effects.getSerializeItem(ports.actor);
    const 序列化地上物品 = groundItems
      .map((item) => Reflect.apply(serializeGroundItem, undefined, [item]))
      .filter((i) => i != null);

    const 怪物索引映射 = new Map();
    const 序列化怪物列表 = 所有怪物
      .map((怪物, 索引) => {
        怪物索引映射.set(怪物, 索引);
        return Reflect.apply(ports.effects.getSerializeMonster(ports.actor), undefined, [
          怪物,
          索引,
          所有怪物,
        ]);
      })
      .filter((m) => m != null);

    const serializeCell = ports.effects.getSerializeCell(ports.actor);
    const 序列化地牢格子 = 地牢数组.map((行) => {
      const records = [];
      行.forEach((单元格) => {
        const record = serializeCell(单元格, 全局物品标识映射, 怪物索引映射);
        if (record != null) records.push(record);
      });
      return records;
    });

    const serializeTimerItem = ports.effects.getSerializeItem(ports.actor);
    const 计时怪物引用 = encodeTimedMonsterReferences(所有计时器, 所有怪物);
    const 序列化物品列表 = 所有计时器
      .filter((timer) => !isChaosRift(timer))
      .map((item) => Reflect.apply(serializeTimerItem, undefined, [item]))
      .filter((b) => b != null);
    if (!isTimedMonsterReferenceList(计时怪物引用, 序列化怪物列表, 序列化物品列表.length))
      throw new TypeError('Floor serialization omitted a timed monster');
    序列化物品列表.forEach((炸弹数据) => {
      if (炸弹数据) {
        const 符号 = Symbol.for(炸弹数据.唯一标识符串.slice(7, -1));
        if (!全局物品标识映射.has(符号)) 全局物品标识映射.set(符号, 炸弹数据.唯一标识符串);
      }
    });

    const 序列化门实例 = Array.from(门实例列表.values()).map((门) => ({
      唯一标识符串: 门.唯一标识.toString(),
      类型: 门.类型,
      是否上锁: 门.是否上锁,
      房间ID: 门.房间ID,
      所在位置: { ...门.所在位置 },
    }));
    const 序列化挑战房间状态 = (楼层原始数据.房间列表 || [])
      .filter((r) => r.类型 === '挑战房间' && r.挑战状态)
      .map((r) => {
        const 挑战状态 = r.挑战状态;
        const 挑战状态拷贝 = {
          进行中: 挑战状态.进行中,
          已完成: 挑战状态.已完成,
          当前波次: 挑战状态.当前波次,
          总波次: 挑战状态.总波次,
          波次最大回合数: 挑战状态.波次最大回合数,
          波次当前回合数: 挑战状态.波次当前回合数,
          挑战怪物层级: 挑战状态.挑战怪物层级,
          候选怪物池: 挑战状态.候选怪物池,
          波次内怪物: [],
          原始门数据: [],
        };

        if (挑战状态.波次内怪物 && Array.isArray(挑战状态.波次内怪物)) {
          挑战状态拷贝.波次内怪物 = 挑战状态.波次内怪物
            .map((怪实例) => {
              const 索引 = (楼层原始数据.所有怪物 || []).findIndex((m) => m === 怪实例);
              return 索引 !== -1 ? `怪物_${索引}` : null;
            })
            .filter((id) => id !== null);
        }

        if (挑战状态.原始门数据 && Array.isArray(挑战状态.原始门数据)) {
          挑战状态拷贝.原始门数据 = 挑战状态.原始门数据.map((门数据) => ({
            ...门数据,
            原标识: 门数据.原标识 ? 门数据.原标识.toString() : null,
          }));
        }

        return { id: r.id, 状态: 挑战状态拷贝 };
      });

    ports.console.log(`楼层 ${层号} 序列化完成`);
    return {
      玩家位置,
      地牢生成方式,
      已揭示洞穴格子: Array.from(已揭示洞穴格子 || new Set()),
      玩家初始位置: 玩家初始位置 && 玩家初始位置.x !== undefined ? { ...玩家初始位置 } : { x: 50, y: 50 },
      房间列表: 房间列表.map((r) => {
        const { 挑战状态, ...restOfRoom } = r;
        const serializedRoom = { ...restOfRoom, 门: r.门 ? [...r.门] : [] };
        if (r && r.自定义奖励 && r.自定义奖励.length > 0) {
          serializedRoom.自定义奖励 = r.自定义奖励.map((reward) => {
            const newReward = { ...reward };
            if (newReward.配置 && newReward.配置.数据 instanceof Map)
              newReward.配置.数据 = Object.fromEntries(newReward.配置.数据);
            return newReward;
          });
        }
        return serializedRoom;
      }),
      上锁房间列表: 上锁房间列表.map((r) => {
        const { 挑战状态, ...restOfRoom } = r;
        return { ...restOfRoom, 门: r.门 ? [...r.门] : [] };
      }),
      已访问房间数组: Array.from(已访问房间 || new Set()),
      房间地图: 房间地图.map((row) => [...row]),
      挑战状态列表: 序列化挑战房间状态,
      序列化地上物品,
      序列化怪物列表,
      序列化物品列表,
      ...(计时怪物引用.length ? { 计时怪物引用 } : {}),
      序列化地牢格子,
      序列化门实例,
      序列化玩家仆从索引: ports.actor.summons
        .map((仆从) => 所有怪物.findIndex((m) => m === 仆从))
        .filter((index) => index !== -1 && 所有怪物[index].层数 === 层号),
      当前天气效果: [...当前天气效果],
    };
  } catch (e) {
    ports.console.error(`序列化楼层 ${层号} 失败:`, e);
    return null;
  }
}
