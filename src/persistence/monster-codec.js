import { serializeMonsterTypeFields, restoreMonsterTypeFields } from './monster-type-codec.js';
import {
  serializeMonsterTarget,
  serializeMonsterStatus,
  serializeMonsterAttributes,
  restoreMonsterDrop,
  restoreMonsterAttributes,
  restoreMonsterAppearance,
  restoreMonsterReferences,
} from './monster-base-codec.js';

export function serializeMonster(ports, 怪物实例, 怪物索引, 当前楼层所有怪物列表) {
  if (!怪物实例 || !怪物实例.constructor) {
    ports.console.warn('尝试序列化无效怪物', 怪物实例);
    return null;
  }
  const 类名 = 怪物实例.constructor.name;
  try {
    const 仇恨目标标识 = serializeMonsterTarget(ports, 怪物实例, 怪物索引, 当前楼层所有怪物列表);
    const 序列化状态 = serializeMonsterStatus(ports, 怪物实例);
    const 配置 = serializeMonsterAttributes(怪物实例, 仇恨目标标识);
    serializeMonsterTypeFields(ports, 怪物实例, 配置, 当前楼层所有怪物列表);
    const 掉落物序列化 = 怪物实例.掉落物
      ? Reflect.apply(ports.effects.getSerializeItem(ports.actor), undefined, [怪物实例.掉落物])
      : null;
    return {
      类名: 类名,
      怪物索引: 怪物索引,
      配置: 配置,
      掉落物: 掉落物序列化,
      状态效果: 序列化状态,
    };
  } catch (e) {
    ports.console.error(`序列化怪物 ${怪物实例?.类型} (${类名}) 失败:`, e);
    return null;
  }
}
export function restoreMonster(ports, 怪物数据, 全局物品实例映射, 当前楼层怪物映射) {
  if (!怪物数据 || !怪物数据.类名) return null;
  const 类构造器 = ports.constructors[怪物数据.类名];
  if (!类构造器 || typeof 类构造器 !== 'function') {
    ports.console.warn(`未找到怪物类构造器: ${怪物数据.类名}`);
    return null;
  }
  try {
    const 配置 = { ...怪物数据.配置 };
    const 掉落物实例 = restoreMonsterDrop(ports, 怪物数据, 全局物品实例映射);
    delete 配置.掉落物;
    const 实例 = new 类构造器(配置);
    实例.掉落物 = 掉落物实例;
    restoreMonsterAttributes(ports, 实例, 配置);
    restoreMonsterAppearance(ports, 实例, 配置);
    restoreMonsterTypeFields(ports, 实例, 配置, 全局物品实例映射);
    restoreMonsterReferences(ports, 实例, 怪物数据, 配置, 当前楼层怪物映射);
    return 实例;
  } catch (e) {
    ports.console.error(`恢复怪物 ${怪物数据.类名} 失败:`, e);
    return null;
  }
}
