// Saved monster-index Map, compact floor array, and centipede save IDs are distinct reference domains.
export function restoreFloorMonsters(ports, 楼层数据, 楼层存档数据, 全局物品实例映射) {
  const 当前楼层怪物映射 = new Map();
  if (楼层存档数据.序列化怪物列表) {
    楼层数据.所有怪物 = 楼层存档数据.序列化怪物列表
      .map((怪物数据) =>
        Reflect.apply(ports.effects.getRestoreMonster(ports.actor), undefined, [
          怪物数据,
          全局物品实例映射,
          当前楼层怪物映射,
        ]),
      )
      .filter((m) => m != null);
  }
  return 当前楼层怪物映射;
}
export function restoreFloorMonsterLinks(ports, 楼层数据, 当前楼层怪物映射) {
  楼层数据.所有怪物.forEach((怪物实例, 索引) => {
    const 允许附着 = ports.shouldAttachMonster?.(怪物实例, 索引) !== false;
    if (怪物实例.x !== null && 怪物实例.y !== null) {
      const 是巨人布局 = Array.isArray(怪物实例.部位列表) && Array.isArray(怪物实例.部位偏移);
      // A hidden restored giant already owns three real constructor children.
      // Initialize their complete coordinates even when every footprint cell
      // remains a protected arena wall. This is linkage, not grid placement.
      if (是巨人布局)
        怪物实例.部位列表.forEach((部位, 部位索引) => {
          const 偏移 = 怪物实例.部位偏移[部位索引];
          if (!部位 || !偏移) return;
          部位.x = 怪物实例.x + 偏移.dx;
          部位.y = 怪物实例.y + 偏移.dy;
        });
      if (允许附着) {
        const 单元格 = 楼层数据.地牢数组[怪物实例.y]?.[怪物实例.x];
        if (单元格 && !(单元格.关联怪物 instanceof ports.types.怪物)) {
          单元格.关联怪物 = 怪物实例;
          // ignoreMonsters item placement can legally leave a real item type
          // over a real monster. Preserve that serialized overlay, including
          // an inactive arena checkpoint after its original cells returned.
          if (!单元格.关联物品) 单元格.类型 = ports.data.单元格类型.怪物;
        }
        // Parts retain their separate child domain: never invent roster rows
        // for them, and never attach one member of a stashed component alone.
        if (是巨人布局)
          怪物实例.部位列表.forEach((部位, 部位索引) => {
            if (!部位 || !怪物实例.部位偏移[部位索引]) return;
            const 部位单元格 = 楼层数据.地牢数组[部位.y]?.[部位.x];
            if (部位单元格 && !(部位单元格.关联怪物 instanceof ports.types.怪物)) {
              部位单元格.关联怪物 = 部位;
              if (!部位单元格.关联物品) 部位单元格.类型 = ports.data.单元格类型.怪物;
            }
          });
      }
    }
    if (怪物实例.临时仇恨目标标识) {
      const 标识 = 怪物实例.临时仇恨目标标识;
      if (标识 === '玩家') {
        怪物实例.仇恨 = ports.actor.position;
      } else if (标识.startsWith('怪物_')) {
        const 仇恨索引 = parseInt(标识.split('_')[1]);
        怪物实例.仇恨 = 当前楼层怪物映射.get(仇恨索引) || null;
      }
      delete 怪物实例.临时仇恨目标标识;
    }
    if (怪物实例 instanceof ports.types.召唤师怪物 && 怪物实例.临时召唤物索引列表) {
      怪物实例.当前召唤物列表 = 怪物实例.临时召唤物索引列表
        .map((召唤索引) => 当前楼层怪物映射.get(召唤索引))
        .filter((仆从) => 仆从 != null);
      delete 怪物实例.临时召唤物索引列表;
    }
    if (怪物实例 instanceof ports.types.幽灵仆从 && 怪物实例.临时召唤者索引 !== undefined) {
      怪物实例.召唤者 = 当前楼层怪物映射.get(怪物实例.临时召唤者索引) || null;
      delete 怪物实例.临时召唤者索引;
    }
    if (怪物实例 instanceof ports.types.大魔法师 && 怪物实例.临时分身索引 !== undefined) {
      怪物实例.分身 = 当前楼层怪物映射.get(怪物实例.临时分身索引) || null;
      delete 怪物实例.临时分身索引;
    }
    if (怪物实例 instanceof ports.types.旋风怪物 && 怪物实例.临时召唤物索引列表) {
      怪物实例.当前召唤物列表 = 怪物实例.临时召唤物索引列表
        .map((召唤索引) => 当前楼层怪物映射.get(召唤索引))
        .filter((旋) => 旋 instanceof ports.types.旋风);
      delete 怪物实例.临时召唤物索引列表;
    }
    if (怪物实例.临时状态效果) {
      const 状态数据 = 怪物实例.临时状态效果;
      // restoreMonster already registered this status. v1535 constructed it a second time here,
      // which took the stacking path: strength merged and the status ticked at once, so each load
      // strengthened monster statuses and a burning monster could die before its floor existed.
      const 已恢复 = ports.world.怪物状态表?.get(怪物实例)?.类型 === 状态数据.类型;
      if (!已恢复)
        new ports.types.状态效果(
          状态数据.类型,
          状态数据.颜色,
          状态数据.图标,
          状态数据.持续时间,
          状态数据.剩余回合,
          null,
          怪物实例,
          状态数据.强度,
        );
      delete 怪物实例.临时状态效果;
    }
  });
}
export function restoreCentipedeLinks(ports, 楼层数据) {
  const 蜈蚣部分映射 = new Map();
  楼层数据.所有怪物.forEach((m) => {
    if (m.存档ID) {
      蜈蚣部分映射.set(m.存档ID, m);
    }
  });
  楼层数据.所有怪物.forEach((m) => {
    if (m instanceof ports.types.蜈蚣怪物 && m.临时身体部位ID列表) {
      m.身体部位 = m.临时身体部位ID列表.map((id) => 蜈蚣部分映射.get(id)).filter(Boolean);
      delete m.临时身体部位ID列表;
    }
    if (m instanceof ports.types.蜈蚣部位) {
      if (m.临时主体ID) {
        m.主体 = 蜈蚣部分映射.get(m.临时主体ID);
        delete m.临时主体ID;
      }
      if (m.临时跟随ID) {
        m.跟随 = 蜈蚣部分映射.get(m.临时跟随ID);
        delete m.临时跟随ID;
      }
    }
  });
}
export function restoreFloorSummons(ports, 楼层数据, 楼层存档数据) {
  if (楼层存档数据.序列化玩家仆从索引) {
    楼层存档数据.序列化玩家仆从索引.forEach((索引) => {
      const 仆从 = 楼层数据.所有怪物[索引];
      if (仆从 instanceof ports.types.骷髅仆从 && !ports.actor.summons.includes(仆从)) {
        ports.actor.summons.push(仆从);
      }
    });
  }
}
export function restoreRoyalGuardLinks(ports, 楼层数据) {
  const tombstoneOwners = new Map(),
    plans = [];
  const requireSource = (condition) => {
    if (!condition)
      throw Object.assign(new TypeError('Restored throne tombstone source is invalid'), {
        code: 'THRONE_TOMBSTONE_SOURCE_INVALID',
      });
  };
  // Prove every reverse source before installing any of them. An index is not permission
  // to adopt another boss's tombstone, or to silently omit a missing/wrong native entity.
  楼层数据.所有怪物.forEach((monster) => {
    if (monster instanceof ports.types.王座守护者) {
      const guards = (monster.临时守卫索引列表 || [])
        .map((index) => 楼层数据.所有怪物[index])
        .filter(Boolean);
      const indexes = monster.临时墓碑索引列表 || [],
        seen = new Set();
      requireSource(Array.isArray(indexes));
      const tombstones = indexes.map((index) => {
        requireSource(Number.isSafeInteger(index) && index >= 0 && index < 楼层数据.所有怪物.length);
        const tombstone = 楼层数据.所有怪物[index];
        requireSource(
          tombstone &&
            typeof ports.types.墓碑 === 'function' &&
            Object.getPrototypeOf(tombstone) === ports.types.墓碑.prototype &&
            !seen.has(tombstone),
        );
        const owner = Object.getOwnPropertyDescriptor(tombstone, '守护者');
        requireSource(
          owner &&
            Object.hasOwn(owner, 'value') &&
            (owner.value === undefined || owner.value === monster) &&
            (owner.value === monster || owner.writable === true) &&
            (!tombstoneOwners.has(tombstone) || tombstoneOwners.get(tombstone) === monster) &&
            Number.isSafeInteger(tombstone.x) &&
            Number.isSafeInteger(tombstone.y) &&
            楼层数据.地牢数组[tombstone.y]?.[tombstone.x]?.关联怪物 === tombstone,
        );
        seen.add(tombstone);
        tombstoneOwners.set(tombstone, monster);
        return tombstone;
      });
      plans.push({ monster, guards, tombstones });
    }
  });
  for (const { monster, guards, tombstones } of plans) {
    monster.皇家守卫列表 = guards;
    monster.激活的墓碑列表 = tombstones;
    for (const tombstone of tombstones) {
      if (tombstone.守护者 !== monster) tombstone.守护者 = monster;
    }
    delete monster.临时守卫索引列表;
    delete monster.临时墓碑索引列表;
  }
}
