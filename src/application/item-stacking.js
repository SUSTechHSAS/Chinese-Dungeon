import { canStackItem, compareItemData } from '../features/items/stacking.js';

function createPorts(runtime) {
  return {
    get maximumStackCount() {
      return runtime.data.最大堆叠数;
    },
    get deepCompare() {
      return runtime.rules.input.深度比较;
    },
  };
}

export function canStackItemForRuntime(runtime, item, otherItem) {
  return canStackItem(item, otherItem, createPorts(runtime));
}

export function compareItemDataForRuntime(runtime, item, otherData) {
  return compareItemData(item, otherData, createPorts(runtime));
}
