import { generateMerchantInventory as generateMerchantInventoryRule } from '../features/npc/merchant-inventory.js';
import { generateExplorerDemand as generateExplorerDemandRule } from '../features/npc/explorer-demand.js';

function createPorts(runtime) {
  return {
    readItemPool: () => runtime.state.world.物品池,
    random: () => runtime.state.game.prng.call(void 0),
    createItem: (Type, configuration) => new Type(configuration),
  };
}

export function generateMerchantInventory(runtime, merchant, floor) {
  const base = createPorts(runtime);
  return generateMerchantInventoryRule(merchant, floor, {
    ...base,
    selectQuality: (weights) => runtime.rules.spawning.加权随机选择.call(void 0, weights),
    setInventory: (npc, inventory) => npc.自定义数据.set('库存', inventory),
    getInventory: (npc) => npc.自定义数据.get('库存'),
  });
}

export function generateExplorerDemand(runtime, explorer, floor) {
  const base = createPorts(runtime);
  return generateExplorerDemandRule(explorer, floor, {
    ...base,
    setDemand: (npc, demand) => npc.自定义数据.set('收购需求', demand),
    getDemand: (npc) => npc.自定义数据.get('收购需求'),
    getUpgradeFloor: (npc) => npc.自定义数据.get('商品层数'),
  });
}
