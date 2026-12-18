import { getArrowIcon } from '../features/items/arrow-icon.js';

export function getArrowIconWithRuntime(runtime, item) {
  return getArrowIcon(item, {
    icons: {
      getArrow(direction) {
        return runtime.state.render.图标映射[`箭头${direction}`];
      },
    },
  });
}
