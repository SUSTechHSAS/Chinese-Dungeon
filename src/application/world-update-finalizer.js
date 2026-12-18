import { markLocalIlluminationStale } from './lighting.js';

export function finalizeLocalWorldUpdate(runtime, data) {
  if (data.随机数状态 !== undefined) {
    runtime.state.game.随机数状态 = data.随机数状态;
  }

  markLocalIlluminationStale(runtime);
  runtime.rules.renderer.绘制.call(void 0);
}
