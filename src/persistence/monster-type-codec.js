import {
  isChaosRift,
  chaosRiftLifetime,
  markRestoredChaosRift,
  validChaosRiftLifetime,
} from '../features/monsters/chaos-rift-lifecycle.js';

// Only scalar field names and nullish defaults are shared. Reference domains,
// truthy defaults and observable encode/decode ordering remain explicit below.
const skeleton = [['生命周期', 30]];
const mercenary = [['跟随层数']];
const corrosion = [
  ['腐蚀强度', 1],
  ['腐蚀持续', 4],
];
const theft = [
  ['偷窃几率', 0.5],
  ['偷窃武器几率', 0.15],
  ['偷到的金币', 0],
];
const drain = [
  ['吸能比例', 0.3],
  ['最小吸能', 5],
];
const poisonCloud = [
  ['毒云范围', 1],
  ['毒云持续', 3],
  ['毒云强度', 2],
];
const summoner = [
  ['召唤冷却剩余', 0],
  ['最大召唤物数量', 2],
];
const ghost = [['生命周期', 8]];
const shaman = [['治疗冷却剩余', 0]];
const teleport = [
  ['瞬移几率', 0.6],
  ['受击瞬移几率', 0.4],
];
const disguise = [['伪装状态', false]];
const bomb = [['携带炸弹', true]];
const whirlwindSummoner = [
  ['召唤冷却剩余', 0],
  ['最大召唤物数量', 1],
];
const whirlwind = [['生命周期', 10]];
const speed = [
  ['加速范围', 10],
  ['加速回合数', 2],
];

function trackingWindLifetime(value) {
  if (!Number.isSafeInteger(value) || value < 0 || value > 25)
    throw new TypeError('Invalid native tracking-wind lifetime');
  return value;
}

function copyFields(target, source, fields, useDefaults = false) {
  for (const field of fields) {
    // A missing default means unconditional assignment (including null).
    if (useDefaults && field.length === 2) target[field[0]] = source[field[0]] ?? field[1];
    else target[field[0]] = source[field[0]];
  }
}

export function serializeMonsterTypeFields(ports, 怪物实例, 配置, 当前楼层所有怪物列表) {
  if (isChaosRift(怪物实例)) {
    if (Object.getPrototypeOf(怪物实例) !== ports.types.远射陷阱?.prototype)
      throw new TypeError('Chaos rift changed its original monster type');
    配置.混沌裂隙 = true;
    配置.生命周期 = chaosRiftLifetime(怪物实例);
  }
  if (typeof ports.types.墓碑 === 'function' && 怪物实例 instanceof ports.types.墓碑) {
    配置.召唤冷却 = 怪物实例.召唤冷却;
    配置.召唤冷却剩余 = 怪物实例.召唤冷却剩余;
  }
  if (怪物实例 instanceof ports.types.王座守护者) {
    配置.当前阶段 = 怪物实例.当前阶段;
    配置.技能冷却剩余 = { ...怪物实例.技能冷却剩余 };
    配置.无敌 = 怪物实例.无敌;
    配置.无敌次数 = 怪物实例.无敌次数;
    配置.皇家守卫索引列表 = 怪物实例.皇家守卫列表
      .map((guard) => 当前楼层所有怪物列表.findIndex((m) => m === guard))
      .filter((index) => index !== -1);
    配置.激活的墓碑索引列表 = 怪物实例.激活的墓碑列表
      .map((tombstone) => 当前楼层所有怪物列表.findIndex((m) => m === tombstone))
      .filter((index) => index !== -1);
  }
  serializeCentipedeFields(ports, 怪物实例, 配置);
  if (typeof ports.types.巨人怪物 === 'function' && 怪物实例 instanceof ports.types.巨人怪物) {
    // A restored giant must release the same four underlying types on its
    // first movement/death, not the constructor's four unknown backgrounds.
    配置.覆盖的单元格状态 = 怪物实例.覆盖的单元格状态.map((状态) =>
      状态 === null ? null : { 类型: 状态.类型 },
    );
  }
  if (怪物实例 instanceof ports.types.骷髅仆从) copyFields(配置, 怪物实例, skeleton);
  if (typeof ports.types.追踪风弹弹头 === 'function' && 怪物实例 instanceof ports.types.追踪风弹弹头)
    配置.生命周期 = trackingWindLifetime(怪物实例.生命周期);
  if (怪物实例 instanceof ports.types.佣兵单位) copyFields(配置, 怪物实例, mercenary);
  if (怪物实例 instanceof ports.types.腐蚀怪物) copyFields(配置, 怪物实例, corrosion);
  if (怪物实例 instanceof ports.types.盗贼怪物) {
    copyFields(配置, 怪物实例, theft);
    配置.偷到的武器列表序列化 = 怪物实例.偷到的武器列表
      .map(ports.effects.getSerializeItem(ports.actor))
      .filter((i) => i != null);
  }
  if (怪物实例 instanceof ports.types.吸能怪物) copyFields(配置, 怪物实例, drain);
  if (怪物实例 instanceof ports.types.剧毒云雾怪物) copyFields(配置, 怪物实例, poisonCloud);
  if (怪物实例 instanceof ports.types.召唤师怪物) {
    copyFields(配置, 怪物实例, summoner);
    配置.召唤物类名 = 怪物实例.召唤物类.name;
    serializeSummons(怪物实例, 配置, 当前楼层所有怪物列表);
  }
  if (怪物实例 instanceof ports.types.幽灵仆从) {
    copyFields(配置, 怪物实例, ghost);
    const 召唤者索引 = 当前楼层所有怪物列表.findIndex((m) => m === 怪物实例.召唤者);
    配置.召唤者索引 = 召唤者索引 !== -1 ? 召唤者索引 : null;
  }
  if (怪物实例 instanceof ports.types.萨满怪物) copyFields(配置, 怪物实例, shaman);
  if (怪物实例 instanceof ports.types.瞬移怪物) copyFields(配置, 怪物实例, teleport);
  if (怪物实例 instanceof ports.types.伪装怪物) copyFields(配置, 怪物实例, disguise);
  if (怪物实例 instanceof ports.types.炸弹怪物) copyFields(配置, 怪物实例, bomb);
  if (怪物实例 instanceof ports.types.大魔法师) {
    配置.技能冷却 = 怪物实例.技能冷却;
    配置.隐身中 = 怪物实例.隐身中;
    配置.isClone = 怪物实例.isClone;
    const 分身索引 = 怪物实例.分身 ? 当前楼层所有怪物列表.findIndex((m) => m === 怪物实例.分身) : -1;
    配置.分身索引 = 分身索引 !== -1 ? 分身索引 : null;
  }
  if (怪物实例 instanceof ports.types.旋风怪物) {
    copyFields(配置, 怪物实例, whirlwindSummoner);
    serializeSummons(怪物实例, 配置, 当前楼层所有怪物列表);
  }
  if (怪物实例 instanceof ports.types.旋风) copyFields(配置, 怪物实例, whirlwind);
  if (怪物实例 instanceof ports.types.超速怪物) copyFields(配置, 怪物实例, speed, true);
  if (怪物实例 instanceof ports.types.巡逻怪物) {
    配置.随机游走 = 怪物实例.随机游走;
    配置.巡逻方向 = 怪物实例.巡逻方向;
    配置.随机游走方向 = 怪物实例.随机游走方向;
  }
}

function serializeSummons(怪物实例, 配置, 当前楼层所有怪物列表) {
  配置.当前召唤物索引列表 = 怪物实例.当前召唤物列表
    .map((召唤物) => 当前楼层所有怪物列表.findIndex((m) => m === 召唤物))
    .filter((index) => index !== -1);
}

function serializeCentipedeFields(ports, 怪物实例, 配置) {
  const identity = (entity) => {
    if (!entity) return undefined;
    if (typeof ports.centipedeIdentity === 'function') return ports.centipedeIdentity(entity);
    entity.存档ID =
      entity.存档ID || `centipede_${Reflect.apply(ports.effects.getRandom(ports.actor), undefined, [])}`;
    return entity.存档ID;
  };
  if (怪物实例 instanceof ports.types.蜈蚣怪物 || 怪物实例 instanceof ports.types.蜈蚣部位) {
    配置.存档ID = identity(怪物实例);
    配置.前置X = 怪物实例.前置X;
    配置.前置Y = 怪物实例.前置Y;
  }
  if (怪物实例 instanceof ports.types.蜈蚣怪物) {
    配置.身体部位ID列表 = 怪物实例.身体部位.map(identity);
    配置.长度 = 怪物实例.长度;
    配置.朝向 = 怪物实例.朝向;
    配置.是分裂体 = 怪物实例.是分裂体;
  }
  if (怪物实例 instanceof ports.types.蜈蚣部位) {
    配置.主体ID = ports.centipedeIdentity ? identity(怪物实例.主体) : 怪物实例.主体?.存档ID;
    配置.跟随ID = ports.centipedeIdentity ? identity(怪物实例.跟随) : 怪物实例.跟随?.存档ID;
    配置.基础颜色 = 怪物实例.基础颜色;
  }
}

export function restoreMonsterTypeFields(ports, 实例, 配置, 全局物品实例映射) {
  if (Object.hasOwn(配置, '混沌裂隙')) {
    if (
      配置.混沌裂隙 !== true ||
      !validChaosRiftLifetime(配置.生命周期) ||
      Object.getPrototypeOf(实例) !== ports.types.远射陷阱?.prototype ||
      配置.基础生命值 !== 1 ||
      配置.攻击冷却 !== 1 ||
      ![0, 0.7].includes(配置.移动率) ||
      配置.掉落概率 !== 0
    )
      throw new TypeError('Invalid restored chaos rift');
    markRestoredChaosRift(实例, 配置.生命周期);
  }
  if (typeof ports.types.墓碑 === 'function' && 实例 instanceof ports.types.墓碑) {
    // Preserve legitimate zero and the original constructor fallback for old saves.
    实例.召唤冷却 = 配置.召唤冷却 ?? 实例.召唤冷却;
    实例.召唤冷却剩余 = 配置.召唤冷却剩余 ?? 实例.召唤冷却剩余;
  }
  if (实例 instanceof ports.types.王座守护者) {
    实例.当前阶段 = 配置.当前阶段 || 1;
    实例.技能冷却剩余 = 配置.技能冷却剩余 || { ...实例.技能冷却 };
    实例.无敌 = 配置.无敌 || false;
    实例.无敌次数 = 配置.无敌次数 || 0;
    实例.临时守卫索引列表 = 配置.皇家守卫索引列表 || [];
    实例.临时墓碑索引列表 = 配置.激活的墓碑索引列表 || [];
  }
  if (配置.存档ID) 实例.存档ID = 配置.存档ID;
  if (typeof ports.types.巨人怪物 === 'function' && 实例 instanceof ports.types.巨人怪物) {
    // Legacy records omit this field and keep the old constructor fallback.
    // New records carry only detached scalar cell types, never live cells.
    if (Object.hasOwn(配置, '覆盖的单元格状态')) {
      const 状态列表 = 配置.覆盖的单元格状态;
      if (!Array.isArray(状态列表) || 状态列表.length !== 4)
        throw new TypeError('Saved giant covered-cell table must contain four entries');
      实例.覆盖的单元格状态 = 状态列表.map((状态) => {
        if (状态 === null) return null;
        if (!状态 || !Object.hasOwn(状态, '类型'))
          throw new TypeError('Saved giant covered-cell entry has no native type');
        return { 类型: 状态.类型 };
      });
    }
  }
  if (实例 instanceof ports.types.蜈蚣怪物 || 实例 instanceof ports.types.蜈蚣部位) {
    if (Object.hasOwn(配置, '前置X')) 实例.前置X = 配置.前置X;
    if (Object.hasOwn(配置, '前置Y')) 实例.前置Y = 配置.前置Y;
  }
  if (实例 instanceof ports.types.蜈蚣怪物) {
    实例.临时身体部位ID列表 = 配置.身体部位ID列表 || [];
    实例.朝向 = 配置.朝向 || 'W';
    if (Object.hasOwn(配置, '是分裂体')) 实例.是分裂体 = 配置.是分裂体;
  }
  if (实例 instanceof ports.types.蜈蚣部位) {
    实例.临时主体ID = 配置.主体ID;
    实例.临时跟随ID = 配置.跟随ID;
    实例.基础颜色 = 配置.基础颜色;
  }
  if (实例 instanceof ports.types.骷髅仆从) {
    copyFields(实例, 配置, skeleton, true);
    实例.主人 = ports.actor.position;
  }
  // Legacy saves omit this scalar and keep the constructor's original 25.
  // New V1/network records retain the actual remaining lifetime, including zero.
  if (
    typeof ports.types.追踪风弹弹头 === 'function' &&
    实例 instanceof ports.types.追踪风弹弹头 &&
    Object.hasOwn(配置, '生命周期')
  )
    实例.生命周期 = trackingWindLifetime(配置.生命周期);
  if (实例 instanceof ports.types.佣兵单位) copyFields(实例, 配置, mercenary, true);
  if (实例 instanceof ports.types.腐蚀怪物) copyFields(实例, 配置, corrosion, true);
  if (实例 instanceof ports.types.盗贼怪物) {
    copyFields(实例, 配置, theft, true);
    实例.偷到的武器列表 = (配置.偷到的武器列表序列化 || [])
      .map((wData) =>
        Reflect.apply(ports.effects.getRestoreItem(ports.actor), undefined, [wData, 全局物品实例映射]),
      )
      .filter((w) => w != null);
  }
  if (实例 instanceof ports.types.吸能怪物) copyFields(实例, 配置, drain, true);
  if (实例 instanceof ports.types.剧毒云雾怪物) copyFields(实例, 配置, poisonCloud, true);
  if (实例 instanceof ports.types.召唤师怪物) {
    copyFields(实例, 配置, summoner, true);
    实例.召唤物类 = ports.constructors[配置.召唤物类名] || ports.types.幽灵仆从;
    实例.临时召唤物索引列表 = 配置.当前召唤物索引列表 || [];
  }
  if (实例 instanceof ports.types.幽灵仆从) {
    copyFields(实例, 配置, ghost, true);
    实例.临时召唤者索引 = 配置.召唤者索引;
  }
  if (实例 instanceof ports.types.萨满怪物) copyFields(实例, 配置, shaman, true);
  if (实例 instanceof ports.types.瞬移怪物) copyFields(实例, 配置, teleport, true);
  if (实例 instanceof ports.types.伪装怪物) copyFields(实例, 配置, disguise, true);
  if (实例 instanceof ports.types.炸弹怪物) copyFields(实例, 配置, bomb, true);
  if (实例 instanceof ports.types.大魔法师) restoreMageFields(实例, 配置);
  if (实例 instanceof ports.types.旋风怪物) {
    copyFields(实例, 配置, whirlwindSummoner, true);
    实例.临时召唤物索引列表 = 配置.当前召唤物索引列表 || [];
  }
  if (实例 instanceof ports.types.旋风) copyFields(实例, 配置, whirlwind, true);
  if (实例 instanceof ports.types.超速怪物) copyFields(实例, 配置, speed, true);
  if (实例 instanceof ports.types.巡逻怪物) {
    实例.随机游走 = 配置.随机游走 ?? false;
    实例.随机游走方向 = 配置.随机游走方向 || '';
    实例.巡逻方向 = 配置.巡逻方向 || 'E';
  }
}

function restoreMageFields(实例, 配置) {
  实例.技能冷却 = 配置.技能冷却 ?? {
    隐身术: 0,
    分身术: 0,
    火球术: 0,
    冰冻术: 0,
    传送术: 0,
    召唤术: 0,
  };
  实例.隐身中 = 配置.隐身中 ?? false;
  实例.isClone = 配置.isClone ?? false;
  实例.临时分身索引 = 配置.分身索引;
}
