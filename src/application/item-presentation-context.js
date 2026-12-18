/** Live item presentation data used by entity accessors. */
export const id = 'application/item-presentation-context';

export function getItemColorTableForRuntime(runtime) {
  return runtime.data.颜色表;
}

export function getEffectColorTableForRuntime(runtime) {
  return runtime.data.效果颜色编号映射;
}

export function getItemColorNameForRuntime(runtime, index) {
  return runtime.data.颜色名表[index] || '未知';
}

export function getImmersivePortalColorIndexForRuntime(runtime, portalId) {
  return portalId % runtime.data.颜色表.length;
}
