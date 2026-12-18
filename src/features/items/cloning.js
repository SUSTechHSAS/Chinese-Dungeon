import { createItemConfiguration } from './configuration.js';
import { copyItemContext } from './ownership.js';
import { createItemIdentityWithRuntime, reportInvalidItemClone } from '../../application/item-cloning.js';

/** Item copying and the legacy cloning bindings share one owner. */
export const id = 'features/items/cloning';

// Original statement 999, HTML line 64496
export function isObject(value) {
  return typeof value === 'object' && value !== null;
}

/**
 * Clone a data graph, retaining cycles and shared values. Map keys and functions
 * retain their identity, matching v1535; class instances become plain records.
 */
// Original statement 1000, HTML line 64506
export function deepClone(target) {
  const copies = new Map();
  function clone(value) {
    if (!isObject(value)) return value;
    if (copies.has(value)) return copies.get(value);

    let result;
    if (value instanceof Date) result = new Date(value);
    else if (value instanceof Map) result = new Map();
    else if (value instanceof Set) result = new Set();
    else result = Array.isArray(value) ? [] : {};
    copies.set(value, result);

    if (value instanceof Map) {
      value.forEach((entry, key) => result.set(key, clone(entry)));
    } else if (value instanceof Set) {
      value.forEach((entry) => result.add(clone(entry)));
    } else if (!(value instanceof Date)) {
      for (const key in value) {
        if (Object.hasOwn(value, key)) result[key] = clone(value[key]);
      }
    }
    return result;
  }
  return clone(target);
}

export function install($game) {
  $game.defineFunction('isObject', isObject);
  $game.defineFunction('deepClone', deepClone);

  // Original statement 655, HTML line 43720
  $game.defineFunction('克隆物品', function 克隆物品(原始物品, 附加配置 = {}) {
    if (!原始物品 || typeof 原始物品.constructor !== 'function') {
      reportInvalidItemClone($game, 原始物品);
      return 原始物品;
    }

    const 基础配置 = {
      ...createItemConfiguration(原始物品),
      阻碍怪物: 原始物品.阻碍怪物,
      数据: 原始物品.自定义数据 ? Object.fromEntries(原始物品.自定义数据) : {},
    };

    // Constructor overrides are shallow; the live state is copied below.
    const 最终配置 = { ...基础配置, ...附加配置 };
    if (基础配置.数据 && 附加配置.数据) {
      最终配置.数据 = { ...基础配置.数据, ...附加配置.数据 };
    }

    const 克隆实例 = new 原始物品.constructor(最终配置);
    copyItemContext(原始物品, 克隆实例);

    for (const 键 in 原始物品) {
      if (Object.hasOwnProperty.call(原始物品, 键)) {
        if (键 === '自定义数据' && 原始物品.自定义数据 instanceof Map) {
          克隆实例.自定义数据 = new Map(原始物品.自定义数据);
        } else {
          克隆实例[键] = 原始物品[键];
        }
      }
    }

    克隆实例.isActive = false;
    克隆实例.显示元素 = null;
    克隆实例.已装备 = false;
    克隆实例.装备槽位 = null;
    克隆实例.唯一标识 = createItemIdentityWithRuntime($game);

    return 克隆实例;
  });
}
