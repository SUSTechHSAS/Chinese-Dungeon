export function reportInvalidItemClone(runtime, original) {
  return Reflect.apply(runtime.platform.console.error, runtime.platform.console, [
    '无法克隆无效的物品:',
    original,
  ]);
}

export function createItemIdentityWithRuntime(runtime) {
  return Symbol.for(Date.now().toString() + runtime.state.game.prng.call(void 0).toString());
}
