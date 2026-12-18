export function restoreSavedFloors(ports, 存档数据, 全局物品实例映射, 全局物品标识映射) {
  ports.world.所有地牢层 = new Map();
  if (存档数据.所有地牢层数据) {
    for (const [层号Str, 楼层存档] of Object.entries(存档数据.所有地牢层数据)) {
      const 层号 = parseInt(层号Str);
      if (!isNaN(层号) && 楼层存档) {
        const 恢复后楼层 = Reflect.apply(ports.effects.getRestoreFloor(ports.actor), undefined, [
          层号,
          楼层存档,
          全局物品实例映射,
          全局物品标识映射,
        ]);
        if (恢复后楼层) {
          ports.world.所有地牢层.set(层号, 恢复后楼层);
        }
      }
    }
  }
}
export function restoreSurvivalBackups(ports, 存档数据, 全局物品实例映射) {
  ports.game.生存挑战激活 = 存档数据.生存挑战激活 || false;
  ports.game.生存挑战备份单元格 = [];
  if (存档数据.序列化生存挑战备份单元格 && ports.game.生存挑战激活) {
    const 当前楼层数据 = ports.world.所有地牢层.get(ports.world.当前层数);
    if (当前楼层数据) {
      存档数据.序列化生存挑战备份单元格.forEach((序列化备份) => {
        const 恢复的备份 = {
          x: 序列化备份.x,
          y: 序列化备份.y,
          类型: 序列化备份.类型,
          背景类型: 序列化备份.背景类型,
          墙壁: { ...序列化备份.墙壁 },
          颜色索引: 序列化备份.颜色索引,
          标识: 序列化备份.标识 ? Symbol.for(序列化备份.标识.slice(7, -1)) : null,
          关联物品: null,
          关联怪物: null,
        };

        if (序列化备份.关联物品标识) {
          恢复的备份.关联物品 = 全局物品实例映射.get(序列化备份.关联物品标识) || null;
        }
        if (序列化备份.关联怪物索引 !== null) {
          恢复的备份.关联怪物 = 当前楼层数据.所有怪物[序列化备份.关联怪物索引] || null;
        }
        ports.game.生存挑战备份单元格.push(恢复的备份);
      });
    }
  }
}
export function activateSavedGameFloor(ports, 存档数据, 是否是创意关卡) {
  const 当前楼层数据 = ports.world.所有地牢层.get(ports.world.当前层数);
  ports.world.地牢 = 当前楼层数据.地牢数组;
  ports.world.地牢大小 = ports.world.地牢.length;
  ports.world.房间列表 = 当前楼层数据.房间列表;
  ports.world.上锁房间列表 = 当前楼层数据.上锁房间列表;
  ports.world.已访问房间 = 当前楼层数据.已访问房间;
  ports.world.房间地图 = 当前楼层数据.房间地图;
  ports.world.门实例列表 = 当前楼层数据.门实例列表;
  ports.world.所有怪物 = 当前楼层数据.所有怪物;
  ports.world.所有计时器 = 当前楼层数据.所有计时器;
  Reflect.apply(ports.effects.getSetSpawnPosition(ports.actor), undefined, [当前楼层数据.玩家初始位置]);
  ports.world.当前天气效果 = 当前楼层数据.当前天气效果;
  ports.world.地牢生成方式 = 当前楼层数据.地牢生成方式;
  ports.world.已揭示洞穴格子 = 当前楼层数据.已揭示洞穴格子 || new Set();
  if (是否是创意关卡) {
    ports.actor.position.x = ports.actor.spawnPosition.x;
    ports.actor.position.y = ports.actor.spawnPosition.y;
  } else {
    ports.actor.position.x = 存档数据.玩家?.x ?? 当前楼层数据.玩家位置?.x ?? ports.actor.spawnPosition.x;
    ports.actor.position.y = 存档数据.玩家?.y ?? 当前楼层数据.玩家位置?.y ?? ports.actor.spawnPosition.y;
  }
  ports.world.怪物状态表 = new WeakMap();
  ports.world.所有怪物.forEach((怪物) => {
    const 怪物存档数据 = 存档数据.所有地牢层数据[ports.world.当前层数]?.序列化怪物列表?.find(
      (m) => 怪物.x === m.配置.x && 怪物.y === m.配置.y,
    );
    if (怪物存档数据?.状态效果) {
      new ports.types.状态效果(
        怪物存档数据.状态效果.类型,
        怪物存档数据.状态效果.颜色,
        怪物存档数据.状态效果.图标,
        怪物存档数据.状态效果.持续时间,
        怪物存档数据.状态效果.剩余回合,
        null,
        怪物,
        怪物存档数据.状态效果.强度,
      );
    }
  });
}
export function prepareMissingGameFloor(ports) {
  ports.console.warn(`存档中未找到当前层 ${ports.world.当前层数} 的数据，将重新生成！`);
  ports.world.房间列表 = [];
  ports.world.上锁房间列表 = [];
  ports.world.所有怪物 = [];
  ports.world.所有计时器 = [];
  ports.world.已访问房间 = new Set();
  ports.world.门实例列表 = new Map();
  ports.world.房间地图 = Array(ports.world.地牢大小)
    .fill()
    .map(() => Array(ports.world.地牢大小).fill(-1));
}
export function finishGeneratedGameFloor(ports) {
  Reflect.apply(ports.effects.getUpdateFov(ports.actor), undefined, []);
  ports.actor.position.x = ports.actor.spawnPosition.x;
  ports.actor.position.y = ports.actor.spawnPosition.y;
  if (ports.world.房间列表.length > 0)
    ports.world.已访问房间.add(
      ports.world.房间列表[ports.world.房间列表.findIndex((item) => item?.id == 0)].id,
    );
}
export function restoreGamePortals(ports, 存档数据, 全局物品实例映射) {
  ports.world.所有传送门 = [];
  if (存档数据.所有传送门) {
    存档数据.所有传送门.forEach((传送门数据) => {
      const 实例 = 全局物品实例映射.get(传送门数据.唯一标识符串);
      if (实例) {
        ports.world.所有传送门.push(实例);
      }
    });
  }
  ports.world.地牢大小 = ports.world.地牢.length;
}
