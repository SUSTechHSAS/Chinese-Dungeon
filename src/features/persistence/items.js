import { createItemConfiguration } from '../items/configuration.js';

/** Serialize the v1 item wire shape through narrow live capabilities. */
export function serializeItem(物品实例, ports) {
  if (!物品实例 || !物品实例.constructor) {
    ports.console.warn('尝试序列化无效物品', 物品实例);
    return null;
  }
  try {
    const 类名 = 物品实例.constructor.name;
    const 配置 = {
      ...createItemConfiguration(物品实例, '数量'),
      已装备: 物品实例.已装备,
      装备槽位: 物品实例.装备槽位,
      x: 物品实例.x,
      y: 物品实例.y,
      是否被丢弃: 物品实例.是否被丢弃 || false,
      阻碍怪物: 物品实例.阻碍怪物,
      材质: 物品实例.材质,
      玩家放置: 物品实例.玩家放置,
      数据: 物品实例.自定义数据 ? Object.fromEntries(物品实例.自定义数据) : null,
    };
    if (物品实例 instanceof ports.types.刷怪笼) {
      const spawnedList = 配置.数据.当前生成物列表 || [];
      配置.数据.当前生成物标识列表 = spawnedList
        .map((instance) => {
          if (instance instanceof ports.types.怪物) {
            const index = ports.world.所有怪物.findIndex((m) => m === instance);
            return index !== -1 ? `怪物_${index}` : null;
          } else if (instance instanceof ports.types.物品) {
            return instance.唯一标识.toString();
          }
          return null;
        })
        .filter((id) => id !== null);
      delete 配置.数据.当前生成物列表;
    }

    if (物品实例 instanceof ports.types.武器类) {
      配置.数据.冷却剩余 = 物品实例.自定义数据.get('冷却剩余') ?? 0;
    }
    if (物品实例 instanceof ports.types.宠物) {
      配置.是否已放置 = 物品实例.是否已放置 ?? false;
      配置.层数 = 物品实例.层数;
    }
    const 荆棘类型 = ports.types.荆棘丛;
    if (typeof 荆棘类型 === 'function' && Object.getPrototypeOf(物品实例) === 荆棘类型.prototype) {
      if (typeof 物品实例.发挥效果 !== 'boolean') throw new TypeError('Invalid native thorn trigger state');
      配置.发挥效果 = 物品实例.发挥效果;
    }

    if (物品实例 instanceof ports.types.附魔卷轴) {
      配置.数据.可用次数 = 物品实例.可用次数;
      const 效果索引 = 物品实例.附魔池.findIndex((func) => func === 物品实例.附魔效果);
      if (效果索引 !== -1) {
        配置.数据.附魔效果名 = 物品实例.效果名[效果索引];
      } else {
        ports.console.warn('无法找到附魔卷轴的效果名:', 物品实例);
      }
    }

    if (物品实例 instanceof ports.types.神秘商人 || 物品实例 instanceof ports.types.物品祭坛) {
      配置.数据.库存序列化 = (物品实例.自定义数据.get('库存') || [])
        .map(ports.serializeItem)
        .filter((item) => item !== null);
      delete 配置.数据.库存;
    }

    if (物品实例 instanceof ports.types.宠物) {
      const 宠物装备 = 物品实例.自定义数据.get('装备') || {};
      配置.数据.装备标识 = {};
      // A full record backs each ID, so equipment can be rebuilt when no other record holds it
      // (for example a floor received over the network without its owner's inventory).
      配置.数据.装备记录 = {};
      for (const 槽位 in 宠物装备) {
        if (宠物装备[槽位] && 宠物装备[槽位].唯一标识) {
          配置.数据.装备标识[槽位] = 宠物装备[槽位].唯一标识.toString();
          const 装备记录 = ports.serializeItem(宠物装备[槽位]);
          if (装备记录) 配置.数据.装备记录[槽位] = 装备记录;
        } else {
          配置.数据.装备标识[槽位] = null;
        }
      }
      配置.数据.技能 = JSON.parse(JSON.stringify(物品实例.自定义数据.get('技能') || []));
      delete 配置.数据.装备;
    }

    if (物品实例 instanceof ports.types.折跃门) {
      const 目标房间 = 物品实例.自定义数据.get('目标房间');
      配置.数据.目标房间ID = 目标房间 ? 目标房间.id : null;
    }

    return {
      类名: 类名,
      唯一标识符串: 物品实例.唯一标识.toString(),
      配置: 配置,
    };
  } catch (e) {
    ports.console.error(`序列化物品 ${物品实例?.名称} (${物品实例?.constructor?.name}) 失败:`, e);
    return null;
  }
}
