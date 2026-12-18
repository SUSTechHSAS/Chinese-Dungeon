// v1 base fields are intentionally asymmetric; defaults are not an inverse serializer.
export function serializeMonsterTarget(ports, 怪物实例, 怪物索引, 当前楼层所有怪物列表) {
  let 仇恨目标标识 = null;
  if (怪物实例.仇恨 === ports.actor.position) {
    仇恨目标标识 = '玩家';
  } else if (怪物实例.仇恨 instanceof ports.types.怪物) {
    const 仇恨索引 = 当前楼层所有怪物列表.findIndex((m) => m === 怪物实例.仇恨);
    if (仇恨索引 !== -1) {
      仇恨目标标识 = `怪物_${仇恨索引}`;
    } else if (ports.omitDetachedTargets !== true) {
      // A current-floor network projection cannot publish a detached/private
      // target. Its explicit port omits only the v1 display label; checkpoint
      // execution references are encoded separately and remain intact.
      ports.console.warn(`怪物 ${怪物索引} 的仇恨目标未在当前楼层找到:`, 怪物实例.仇恨);
    }
  }
  return 仇恨目标标识;
}
export function serializeMonsterStatus(ports, 怪物实例) {
  const 状态效果数据 = ports.world.怪物状态表.get(怪物实例);
  let 序列化状态 = null;
  if (状态效果数据) {
    序列化状态 = {
      类型: 状态效果数据.类型,
      颜色: 状态效果数据.颜色,
      图标: 状态效果数据.图标,
      持续时间: 状态效果数据.持续时间,
      剩余回合: 状态效果数据.剩余回合,
      强度: 状态效果数据.强度,
    };
  }
  return 序列化状态;
}
export function serializeMonsterAttributes(怪物实例, 仇恨目标标识) {
  const 配置 = {
    x: 怪物实例.x,
    y: 怪物实例.y,
    图标: 怪物实例.图标,
    房间ID: 怪物实例.房间ID,
    当前生命值: 怪物实例.当前生命值,
    状态: 怪物实例.状态,
    强化: 怪物实例.强化,
    攻击冷却剩余: 怪物实例.攻击冷却回合剩余,
    受伤冻结回合剩余: 怪物实例.受伤冻结回合剩余,
    仇恨目标标识: 仇恨目标标识,
    基础攻击力: 怪物实例.基础攻击力,
    基础生命值: 怪物实例.基础生命值,
    移动率: 怪物实例.移动率,
    基础移动距离: 怪物实例.基础移动距离,
    基础攻击范围: 怪物实例.基础攻击范围,
    跟踪距离: 怪物实例.跟踪距离,
    攻击冷却: 怪物实例.攻击冷却,
    受伤冻结回合: 怪物实例.受伤冻结回合,
    掉落概率: 怪物实例.掉落概率,
    当前格: 怪物实例.当前格,
    始终追踪玩家: 怪物实例.始终追踪玩家,
    携带药水: 怪物实例.携带药水 ? { ...怪物实例.携带药水 } : null,
    永久增益: [...怪物实例.永久增益],
    残血逃跑: 怪物实例.残血逃跑,
    等级: 怪物实例.等级,
    技能池名称列表: 怪物实例.技能池.map((技能) => 技能.名称),
  };
  return 配置;
}
// Drop decoding happens before identity lookup; a miss publishes the decoded instance for later restores.
export function restoreMonsterDrop(ports, 怪物数据, 全局物品实例映射) {
  let 掉落物实例 = null;
  if (怪物数据.掉落物) {
    const 临时物品标识映射 = new Map();
    掉落物实例 = Reflect.apply(ports.effects.getRestoreItem(ports.actor), undefined, [
      怪物数据.掉落物,
      临时物品标识映射,
    ]);
    if (掉落物实例) {
      const 全局实例 = 全局物品实例映射.get(怪物数据.掉落物.唯一标识符串);
      if (全局实例) 掉落物实例 = 全局实例;
      else 全局物品实例映射.set(怪物数据.掉落物.唯一标识符串, 掉落物实例);
    }
  }
  return 掉落物实例;
}
export function restoreMonsterAttributes(ports, 实例, 配置) {
  实例.图标 = 配置.图标 ?? 实例.图标;
  // Missing base fields keep the constructor's own base values (not the derived max health).
  实例.基础生命值 = 配置.基础生命值 ?? 实例.基础生命值;
  实例.基础攻击力 = 配置.基础攻击力 ?? 实例.基础攻击力;
  实例.当前生命值 = 配置.当前生命值 ?? 实例.生命值;
  实例.状态 = 配置.状态 ?? ports.data.怪物状态.休眠;
  // The serializer writes 攻击冷却剩余; the long key is still accepted for older hand-made saves.
  实例.攻击冷却回合剩余 = 配置.攻击冷却剩余 ?? 配置.攻击冷却回合剩余 ?? 0;
  实例.受伤冻结回合剩余 = 配置.受伤冻结回合剩余 ?? 0;
  实例.移动率 = 配置.移动率 ?? 实例.移动率;
  实例.基础移动距离 = 配置.基础移动距离 ?? 实例.基础移动距离;
  实例.基础攻击范围 = 配置.基础攻击范围 ?? 实例.基础攻击范围;
  实例.跟踪距离 = 配置.跟踪距离 ?? 实例.跟踪距离;
  实例.攻击冷却 = 配置.攻击冷却 ?? 实例.攻击冷却;
  实例.受伤冻结回合 = 配置.受伤冻结回合 ?? 实例.受伤冻结回合;
  实例.掉落概率 = 配置.掉落概率 ?? 实例.掉落概率;
  实例.始终追踪玩家 = 配置.始终追踪玩家 ?? 实例.始终追踪玩家;
  // A class whose constructor does not pass 等级 through (炸弹怪物) re-rolled it on every load, and
  // its attack and health scale with it (bugfix audit save-roundtrip-fields).
  实例.等级 = 配置.等级 ?? 实例.等级;
}
// Type-specific fields are restored later. A spent bomb monster may still have a stale saved icon.
function restoredIconKey(实例, 配置) {
  const type = 实例.类型;
  return type === '炸弹怪物' && 配置.携带炸弹 === false ? '怪物' : type;
}

export function restoreMonsterAppearance(ports, 实例, 配置) {
  // A subclass that keeps the generic 类型 '怪物' (幽灵怪物) keeps its own saved icon; the map's
  // '怪物' entry made every ghost look like a plain monster after loading.
  const genericType = 实例.类型 === '怪物' && 实例.constructor !== ports.types.怪物;
  if (
    !genericType &&
    实例.类型 &&
    ports.icons[restoredIconKey(实例, 配置)] &&
    !(实例 instanceof ports.types.伪装怪物) &&
    实例.图标 !== ' ' &&
    !ports.customLevel
  ) {
    实例.图标 = ports.icons[restoredIconKey(实例, 配置)];
  }
  if (配置.技能池名称列表 && Array.isArray(配置.技能池名称列表)) {
    实例.技能池 = [];
    配置.技能池名称列表.forEach((技能名称) => {
      const 对应技能 = Object.values(ports.data.怪物技能池).find((技能) => 技能.名称 === 技能名称);
      if (对应技能) {
        实例.技能池.push(对应技能);
      }
    });
  }
}
// Register before constructing status effects, and retain the later floor-link replay marker.
export function restoreMonsterReferences(ports, 实例, 怪物数据, 配置, 当前楼层怪物映射) {
  if (怪物数据.怪物索引 !== undefined) {
    当前楼层怪物映射.set(怪物数据.怪物索引, 实例);
  }
  if (怪物数据.状态效果) {
    new ports.types.状态效果(
      怪物数据.状态效果.类型,
      怪物数据.状态效果.颜色,
      怪物数据.状态效果.图标,
      怪物数据.状态效果.持续时间,
      怪物数据.状态效果.剩余回合,
      null,
      实例,
      怪物数据.状态效果.强度,
    );
  }
  实例.临时状态效果 = 怪物数据.状态效果;
  实例.临时仇恨目标标识 = 配置.仇恨目标标识;
}
