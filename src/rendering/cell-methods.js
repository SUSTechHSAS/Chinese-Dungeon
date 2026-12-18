const methodNames = new Set(['绘制', '绘制物品', '获取物品颜色']);
const registeredMethods = new WeakMap();

/** Register exact compatibility methods, not cells or their ownership. */
export function registerCellViewMethods(Type, implementations) {
  const entries = [];
  for (const method of methodNames) {
    const original = Type.prototype[method];
    const implementation = implementations[method];
    if (typeof original !== 'function' || typeof implementation !== 'function') {
      throw new TypeError(`Cell view registration requires callable ${method} methods`);
    }
    entries.push([method, original, implementation]);
  }
  for (const [method, original, implementation] of entries) {
    let methods = registeredMethods.get(original);
    if (!methods) registeredMethods.set(original, (methods = new Map()));
    methods.set(method, implementation);
  }
  return Type;
}

/** Each viewer chooses its ports and explicitly authorizes unknown overrides, if any. */
export function createCellViewDispatcher(ports, invokeUnknown) {
  if (invokeUnknown !== undefined && typeof invokeUnknown !== 'function') {
    throw new TypeError('Unknown cell view capability must be a function');
  }
  return (cell, method, ...args) => {
    if (!methodNames.has(method)) throw new TypeError(`Unsupported cell view method: ${String(method)}`);
    const selected = cell[method];
    const implementation = registeredMethods.get(selected)?.get(method);
    if (implementation) return implementation(ports, cell, ...args);
    if (invokeUnknown) return invokeUnknown(selected, cell, args);
    throw new TypeError(`Unregistered cell view method: ${method}`);
  };
}
