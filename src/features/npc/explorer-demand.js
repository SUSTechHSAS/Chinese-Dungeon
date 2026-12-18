import { flattenItemPool } from './item-pool.js';

/** Explorer acquisition-demand generation; its retry and upgrade rules stay distinct. */
export function generateExplorerDemand(npc, floor, ports) {
  if (!npc || !ports) throw new TypeError('Explorer generation ports are required');

  ports.setDemand(npc, []);
  const demandCount = 9 + Math.floor(ports.random() * 4);
  const available = flattenItemPool(ports.readItemPool()).filter((template) => {
    if (template.类.name !== '探险家') {
      const temporary = ports.createItem(template.类, { 库存物品: true });
      return (
        temporary.是否正常物品 &&
        temporary.类型 !== '钥匙' &&
        temporary.类型 !== '金币' &&
        temporary.类型 !== 'NPC' &&
        temporary.类型 !== '祭坛' &&
        temporary.类型 !== '工具' &&
        temporary.类型 !== '折跃门'
      );
    }
  });

  if (available.length === 0) return;

  const selectedNames = new Set();
  for (let index = 0; index < demandCount; index++) {
    let attempts = 0;
    while (attempts < 50) {
      const template = available[Math.floor(ports.random() * available.length)];
      const temporary = ports.createItem(template.类, {});
      if (selectedNames.has(temporary.名称)) {
        attempts++;
        continue;
      }

      const upgradeRequired = template.品质 >= 3 && ports.random() < 0.3 + ports.getUpgradeFloor(npc) * 0.05;
      ports.getDemand(npc).push({
        名称: temporary.名称,
        强化需求: upgradeRequired,
        图标: temporary.图标,
        颜色索引: temporary.颜色索引,
        类名: template.类.name,
      });
      selectedNames.add(temporary.名称);
      break;
    }
  }
}
