import { closeSeedSearchWindow, openSeedSearchWindow } from '../ui/seed-search/window.js';
import { fillSeedSearchItemList } from '../ui/seed-search/item-list.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  return {
    get document() {
      return runtime.platform.document;
    },
    setSifting(value) {
      runtime.state.game.isSifting = value;
    },
    fillItemList() {
      return runtime.rules.seedSearch.填充筛选器物品列表.call(void 0);
    },
    get setTimeout() {
      return runtime.platform.setTimeout;
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function openSeedSearchWindowWithRuntime(runtime) {
  return openSeedSearchWindow(getPorts(runtime));
}

export function closeSeedSearchWindowWithRuntime(runtime) {
  return closeSeedSearchWindow(getPorts(runtime));
}

export function fillSeedSearchItemsWithRuntime(runtime) {
  const allItems = runtime.rules.catalog.获取所有可用的定义.call(void 0).items;
  return fillSeedSearchItemList(runtime.platform.document, allItems);
}
