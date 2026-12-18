/** Merchant prices are actor-specific; explorer acquisition keeps its own sale formula. */
export function calculateMerchantPrice(actor, merchant, item, ports) {
  if (!actor || typeof actor !== 'object') throw new TypeError('Merchant quote actor is required');
  if (!ports || typeof ports.getPriceMultiplier !== 'function' || typeof ports.random !== 'function')
    throw new TypeError('Merchant quote ports are required');

  const basePrice =
    item.品质 * 20 +
    (item.强化 ? 20 : 0) +
    Math.floor(ports.random() * 15) -
    merchant.自定义数据.get('商品层数') * 2;
  const multiplier = ports.getPriceMultiplier(actor) || 1;
  return Math.max(30, Math.floor(basePrice * multiplier));
}

export function calculateAcquisitionPrice(item, requirement, ports) {
  if (!ports || typeof ports.isScroll !== 'function' || typeof ports.isPet !== 'function')
    throw new TypeError('Acquisition quote ports are required');

  let basePrice = (item.品质 * 20 + (requirement.强化需求 ? 15 : 0)) * 0.8;

  if (item.强化 && (!requirement.强化需求 || requirement.强化需求)) {
    basePrice += 10;
  } else if (!item.强化 && requirement.强化需求) {
    return 0;
  }

  if (item.自定义数据?.has('耐久') && item.自定义数据?.has('原耐久')) {
    const durabilityRatio = item.自定义数据.get('耐久') / item.自定义数据.get('原耐久');
    basePrice *= 0.5 + durabilityRatio * 0.5;
  }

  if (item.自定义数据?.has('附魔')) {
    const enchantments = item.自定义数据.get('附魔') || [];
    const enchantmentCount = enchantments.length;
    const enchantmentLevels = (item.自定义数据.get('附魔') || []).reduce(
      (sum, enchantment) => sum + enchantment.等级,
      0,
    );
    basePrice += enchantmentCount * 2 + enchantmentLevels * 1.5;
  }

  if (ports.isScroll(item) && item.自定义数据?.get('已解锁')) basePrice *= 1.3;

  if (ports.isPet(item) && item.自定义数据?.has('等级')) basePrice += item.自定义数据.get('等级') * 3;

  return Math.max(1, Math.floor(basePrice * (0.9 + ports.random() * 0.2)));
}
