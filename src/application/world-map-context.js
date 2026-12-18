import { getLocalActor } from './actor-directory.js';

const localContexts = new WeakMap();

/** Shared map observer/session identity; no DOM document or downstream commands. */
export function getLocalWorldMapContext(runtime) {
  if (!localContexts.has(runtime))
    localContexts.set(runtime, {
      actor: getLocalActor(runtime),
      get state() {
        return runtime.state.render.大地图状态;
      },
      get world() {
        return runtime.state.world;
      },
      get markers() {
        return runtime.state.render.地图标记;
      },
      get mode() {
        return runtime.state.game.游戏状态;
      },
      get developer() {
        return runtime.state.game.开发者模式;
      },
      get container() {
        return runtime.view.大地图画布容器;
      },
    });
  return localContexts.get(runtime);
}
