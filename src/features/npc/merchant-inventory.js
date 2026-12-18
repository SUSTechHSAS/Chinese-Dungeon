import { flattenItemPool } from './item-pool.js';

/**
 * Merchant stock generation.  The merchant and explorer intentionally keep
 * separate strategies; only the live item-pool flattening is shared.
 */
export function generateMerchantInventory(npc, floor, ports) {
  if (!npc || !ports) throw new TypeError('Merchant generation ports are required');

  ports.setInventory(npc, []);
  const qualityWeights = [
    { 品质: 1, 权重: 50 - floor * 5 },
    { 品质: 2, 权重: 30 + floor * 3 },
    { 品质: 3, 权重: 15 + floor * 2 },
    { 品质: 4, 权重: 5 + floor * 1 },
  ].filter((weight) => weight.权重 > 0);

  for (let slot = 0; slot < 3; slot++) {
    let selected = false;
    let attempts = 0;
    while (!selected && attempts < 100) {
      const selectedQuality = ports.selectQuality(qualityWeights);
      if (selectedQuality) {
        const candidates = flattenItemPool(ports.readItemPool()).filter((item) => {
          const temporary = ports.createItem(item.类, { 库存物品: true });
          return item.品质 == selectedQuality.品质 && floor >= item.最小层 && temporary.类型 !== '工具';
        });

        if (candidates.length > 0) {
          const template = candidates[Math.floor(ports.random() * candidates.length)];
          const item = ports.createItem(template.类, {
            数量: 1,
            强化: ports.random() < Math.min(0.85, floor * 0.15),
            已解锁: true,
            品质: 2 + Math.floor(ports.random() * 4),
          });
          const inventory = ports.getInventory(npc);
          if (!inventory.some((existing) => existing.名称 === item.名称) && item.是否正常物品) {
            inventory.push(item);
            selected = true;
          }
        }
      }
      attempts++;
    }
  }
}
