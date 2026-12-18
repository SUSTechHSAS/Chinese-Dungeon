import { createBaseItemTooltip } from '../ui/items/base-item-tooltip.js';

function createPorts(runtime) {
  return {
    get 格式化Buff提示() {
      return runtime.rules.buffs.格式化Buff提示;
    },
    get 获取附魔描述() {
      return runtime.rules.descriptions.获取附魔描述;
    },
  };
}

export function getItemTooltipForRuntime(runtime, item) {
  return createBaseItemTooltip(item, createPorts(runtime));
}
