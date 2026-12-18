import { drawMonsterBuffEffects } from '../ui/monster-buff-display.js';

const localPorts = new WeakMap();

function getLocalMonsterBuffDisplayPorts(runtime) {
  if (!localPorts.has(runtime)) {
    localPorts.set(runtime, {
      getCtx: () => runtime.view.ctx,
      getCellSize: () => runtime.state.game.单元格大小,
    });
  }
  return localPorts.get(runtime);
}

export function drawLocalMonsterBuffEffects(runtime, monster, screenX, screenY) {
  drawMonsterBuffEffects(getLocalMonsterBuffDisplayPorts(runtime), monster, screenX, screenY);
}
