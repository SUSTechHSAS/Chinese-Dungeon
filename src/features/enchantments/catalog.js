/** Ordered enchantment identities. Names are also legacy method/save identifiers. */
export function createEnchantmentCatalog(definitions) {
  const byId = Object.create(null);
  const entries = definitions.map(({ id, allowedTypes }) => {
    if (typeof id !== 'string' || !id || Object.hasOwn(byId, id)) {
      throw new TypeError(`Invalid or duplicate enchantment: ${id}`);
    }
    const entry = Object.freeze({ id, allowedTypes: Object.freeze([...allowedTypes]) });
    byId[id] = entry;
    return entry;
  });
  return Object.freeze({
    entries: Object.freeze(entries),
    get: (id) => byId[id],
  });
}

export const enchantmentCatalog = createEnchantmentCatalog([
  { id: '火焰附魔', allowedTypes: ['武器', '防御装备'] },
  { id: '保护附魔', allowedTypes: ['防御装备'] },
  { id: '耐久附魔', allowedTypes: ['武器', '防御装备'] },
  { id: '锋利附魔', allowedTypes: ['武器'] },
  { id: '爆炸保护附魔', allowedTypes: ['防御装备'] },
  { id: '连锁附魔', allowedTypes: ['武器'] },
  { id: '荆棘附魔', allowedTypes: ['防御装备'] },
  { id: '连发附魔', allowedTypes: ['武器'] },
]);

/** Install real, named prototype methods, not bound per-instance callbacks. */
export function installEnchantmentMethods(Type, catalog = enchantmentCatalog) {
  Object.defineProperty(Type, 'enchantmentCatalog', { value: catalog, configurable: true });
  for (const { id, allowedTypes } of catalog.entries) {
    const methods = {
      [id](装备) {
        // Callers may override 添加附魔 and mutate the received list, as before.
        return this.添加附魔(装备, id, [...allowedTypes]);
      },
    };
    Object.defineProperty(Type.prototype, id, {
      value: methods[id],
      writable: true,
      configurable: true,
    });
  }
}

export function getEnchantmentCatalog(scroll) {
  return scroll.constructor.enchantmentCatalog ?? enchantmentCatalog;
}

export function createEnchantmentPools(scroll, catalog = getEnchantmentCatalog(scroll)) {
  return {
    effects: catalog.entries.map(({ id }) => scroll[id]),
    names: catalog.entries.map(({ id }) => id),
  };
}

export function enchantmentDescription(name) {
  return '为装备附加' + name + '(附魔等级由品质决定，只能附魔装备栏内物品)';
}

/** Resolve through the instance pools: custom/replaced methods remain save-compatible. */
export function restoreEnchantmentSelection(scroll, name) {
  const index = scroll.效果名.indexOf(name);
  if (index === -1) return false;
  scroll.附魔效果 = scroll.附魔池[index];
  scroll.当前附魔效果名 = scroll.效果名[index];
  scroll.效果描述 = enchantmentDescription(scroll.当前附魔效果名);
  return true;
}
