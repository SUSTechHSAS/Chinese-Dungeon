import { runtimeDateNow } from './runtime-clock.js';

import { processCustomLevelDeath } from '../features/player/custom-level-death.js';
import { setDeathMarkerDisplayActive } from '../ui/player/death-markers.js';
import { getLocalActor } from './actor-directory.js';

function localPorts(runtime) {
  return {
    queryDeathLocations: () =>
      runtime.platform.globals.supabase
        .from('death_locations')
        .select('x, y')
        .eq('level_id', runtime.state.game.当前关卡ID),
    getViewportLeft: () => runtime.state.render.视口偏移X,
    getViewportTop: () => runtime.state.render.视口偏移Y,
    getViewportRight: () => runtime.state.render.视口偏移X + runtime.state.render.相机显示边长,
    getViewportBottom: () => runtime.state.render.视口偏移Y + runtime.state.render.相机显示边长,
    uploadDeathLocation: (actor) =>
      runtime.platform.globals.supabase
        .from('death_locations')
        .insert([
          {
            level_id: runtime.state.game.当前关卡ID,
            x: actor.position.x,
            y: actor.position.y,
          },
        ])
        .then(({ error }) => {
          if (error) runtime.platform.console.error('上传死亡位置失败:', error);
        }),
    recordFailureLocation: (actor) =>
      runtime.platform.globals.supabase
        .from('death_locations')
        .insert([
          {
            level_id: runtime.state.game.当前关卡ID,
            x: actor.position.x,
            y: actor.position.y,
          },
        ])
        .then(),
    setDeathDisplayActive: (active) => setDeathMarkerDisplayActive(runtime.platform.document, active),
    setDeathMarkers: (markers) => {
      runtime.state.game.待绘制死亡标记 = markers;
    },
    now: () => runtimeDateNow(runtime),
    random: () => runtime.platform.globals.Math.random(),
    draw: () => runtime.rules.renderer.绘制.call(runtime.compat.thisValue(void 0)),
    requestFrame: (callback) =>
      runtime.platform.requestAnimationFrame.call(runtime.compat.thisValue(void 0), callback),
    showDeathPanel: (reason) =>
      runtime.rules.lifecycle.显示死亡界面.call(runtime.compat.thisValue(void 0), reason),
    logError: (error) => runtime.platform.console.error('处理创意关卡死亡事件时出错:', error),
  };
}

export function runLocalCustomLevelDeath(runtime, reason) {
  const actor = getLocalActor(runtime);
  return processCustomLevelDeath(actor, localPorts(runtime), reason);
}
