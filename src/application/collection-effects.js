import { createCollectionEffectPlan } from '../features/inventory/collection-effects.js';
import {
  acquireCollectionEffectElement,
  displayCollectionEffect,
  displayManagedCollectionEffect,
  recycleCollectionEffectElement,
} from '../ui/inventory/collection-effects.js';

const portsByRuntime = new WeakMap();

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) {
    portsByRuntime.set(runtime, {
      data: {
        getCoinColor: () => runtime.data.颜色表[2],
      },
      icons: {
        getHTML: () => runtime.rules.icons.getIconHTML,
      },
      pool: {
        getFilterPool: () => runtime.data.收集特效池.滤镜,
        getTextPool: () => runtime.data.收集特效池.文本,
      },
      platform: {
        getDocument: () => runtime.platform.document,
      },
      dom: {
        on: (element, event, callback, options) => runtime.dom.on(element, event, callback, options),
        off: (element, event, callback, options) => runtime.dom.off(element, event, callback, options),
      },
      rules: {
        getAcquireElement: () => runtime.rules.inventory.获取收集特效元素,
        getRecycleElement: () => runtime.rules.inventory.回收收集特效元素,
      },
    });
  }
  return portsByRuntime.get(runtime);
}

export function acquireLocalCollectionEffectElement(runtime, type) {
  return acquireCollectionEffectElement(getPorts(runtime), type);
}

export function recycleLocalCollectionEffectElement(runtime, element, type) {
  return recycleCollectionEffectElement(getPorts(runtime), element, type);
}

export function showLocalCollectionEffect(runtime, item, useChineseChannel) {
  const ports = getPorts(runtime);
  const plan = createCollectionEffectPlan(ports, item, useChineseChannel);
  return displayCollectionEffect(ports, plan);
}

/** Reuse the ordinary icon/channel/color/pool/CSS plan without retaining a native source. */
export function showManagedCollectionEffect(runtime, item, useChineseChannel, options) {
  const ports = getPorts(runtime);
  const plan = createCollectionEffectPlan(ports, item, useChineseChannel);
  return displayManagedCollectionEffect(ports, plan, options);
}
