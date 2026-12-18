import { restoreEnchantmentSelection } from '../enchantments/catalog.js';

/** Decode one v1 item record while retaining shared symbol identity. */
let fallbackIdentityCount = 0;

export function restoreItem(ports, 物品数据, 全局物品标识映射) {
  if (!物品数据 || !物品数据.类名) return null;
  const 类构造器 = ports.constructors[物品数据.类名];
  if (!类构造器 || typeof 类构造器 !== 'function') {
    ports.console.warn(`未找到物品类构造器: ${物品数据.类名}`);
    return null;
  }
  try {
    const 配置 = { ...物品数据.配置 };
    const 标识符串 = 物品数据.唯一标识符串;
    let 唯一标识 = 全局物品标识映射.get(标识符串);

    if (!唯一标识) {
      if (标识符串 && 标识符串.startsWith('Symbol(')) {
        const description = 标识符串.slice(7, -1);
        唯一标识 = Symbol.for(description);
        全局物品标识映射.set(标识符串, 唯一标识);
      } else {
        // v1535 minted Symbol.for(class + timestamp) and cached it under the missing key, so every
        // later item without an ID (and same-class items in the same millisecond) shared one
        // identity and overwrote each other in the inventory. Each fallback is now unique.
        ports.console.warn('物品缺少有效唯一标识符串，生成新Symbol:', 物品数据);
        唯一标识 = Symbol.for(`恢复_${物品数据.类名}_${ports.now()}_${++fallbackIdentityCount}`);
      }
    }

    if (配置.数据) {
      配置.数据 = new Map(Object.entries(配置.数据));
    } else {
      配置.数据 = new Map();
    }

    const 实例 = new 类构造器({ ...配置, 唯一标识: 唯一标识 });

    // Several native constructors use a fixed default name. The saved authoritative name
    // (including editor customization) must survive both private hydration and cold restore.
    if (typeof 配置.名称 === 'string') 实例.名称 = 配置.名称;
    实例.自定义数据 = 配置.数据;
    实例.是否隐藏 = 配置.是否隐藏;
    实例.堆叠数量 = 配置.数量;
    实例.图标 = 配置.图标;
    实例.材质 = 配置.材质;
    实例.唯一标识 = 唯一标识;
    实例.已装备 = 配置.已装备 ?? false;
    // The native ranged-seed constructor deliberately ignores arbitrary config spreads.
    // Its explicit serialized enhancement must nevertheless survive self/checkpoint restore.
    if (
      物品数据.类名 === '远射种子' &&
      Object.getPrototypeOf(实例) === 类构造器.prototype &&
      typeof 配置.强化 === 'boolean'
    )
      实例.强化 = 配置.强化;
    // Triggered native thorns expire through a different original branch.
    // A cold/full decode must not reset them to the constructor's untriggered
    // default; older records that lack this scalar keep their original default.
    if (
      物品数据.类名 === '荆棘丛' &&
      Object.getPrototypeOf(实例) === 类构造器.prototype &&
      Object.hasOwn(配置, '发挥效果')
    ) {
      if (typeof 配置.发挥效果 !== 'boolean') throw new TypeError('Invalid native thorn trigger state');
      实例.发挥效果 = 配置.发挥效果;
    }

    if (实例 instanceof ports.types.武器类) {
      实例.自定义数据.set('冷却剩余', 配置.数据.get('冷却剩余') ?? 0);
    }
    ports.effects.restorePresentation(实例);
    if (实例 instanceof ports.types.附魔卷轴) {
      实例.可用次数 = 配置.数据.get('可用次数') ?? 1;
      const 效果名 = 配置.数据.get('附魔效果名');
      if (!restoreEnchantmentSelection(实例, 效果名)) {
        ports.console.warn(`无法恢复附魔卷轴效果: ${效果名}`);
      } else {
        // The saved scroll's own name, text and colour describe the effect just restored; a scroll
        // made for one effect (仙人掌怪物's 荆棘附魔卷轴) came back as a generic one on every load
        // (bugfix audit save-roundtrip-fields). Older records without them keep the derived ones.
        实例.名称 = 配置.名称 ?? 实例.名称;
        实例.效果描述 = 配置.效果描述 ?? 实例.效果描述;
        实例.颜色索引 = 配置.颜色索引 ?? 实例.颜色索引;
      }
    }

    if (实例 instanceof ports.types.刷怪笼) {
      实例.临时生成物标识列表 = 配置.数据.get('当前生成物标识列表') || [];
    }
    ports.effects.restoreTrapPresentation(实例);
    实例.x = 配置.x ?? null;
    实例.y = 配置.y ?? null;
    实例.是否被丢弃 = 配置.是否被丢弃 ?? false;

    return 实例;
  } catch (e) {
    ports.console.error(`恢复物品 ${物品数据.类名} 失败:`, e);
    return null;
  }
}
