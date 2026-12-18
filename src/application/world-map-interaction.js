import { getLocalWorldMapContext } from './world-map-context.js';
import { selectActorLanding } from './player-landing-selector.js';
import { requestNetworkDeveloper } from './network-developer.js';

const localPorts = new WeakMap();

function interactionEffects(runtime) {
  return {
    getNotify: () => runtime.rules.notifications.显示通知,
    getCenter: () => runtime.rules.worldMap.居中大地图,
    getAddListeners: () => runtime.rules.worldMap.添加大地图事件监听,
    getRemoveListeners: () => runtime.rules.worldMap.移除大地图事件监听,
    getDrawLoop: () => runtime.rules.worldMap.绘制大地图循环,
    getDrawMap: () => runtime.rules.worldMap.绘制大地图,
    getUpdateFloorDisplay: () => runtime.rules.worldMap.更新大地图楼层显示,
    getRequestFrame: () => runtime.platform.requestAnimationFrame,
    getCancelFrame: () => runtime.platform.cancelAnimationFrame,
    getSetTimeout: () => runtime.platform.setTimeout,
    getClearTimeout: () => runtime.platform.clearTimeout,
    getToggleMarker: () => runtime.rules.worldMap.切换大地图标记模式,
    getToggleTeleport: () => runtime.rules.worldMap.切换大地图传送模式,
    getClose: () => runtime.rules.worldMap.关闭大地图,
    getDrawMinimap: () => runtime.rules.minimap.绘制小地图,
    getUpdateViewport: () => runtime.rules.camera.更新视口,
    getLand: (actor) => selectActorLanding(runtime, actor),
    getFailChallenge: () => runtime.rules.challenges.处理挑战失败,
    getIsPositionAvailable: () => runtime.rules.placement.位置是否可用,
    getPrompt: () => runtime.platform.prompt,
    getClickInfo: () => runtime.rules.worldMap.大地图点击信息,
    getDragStart: () => runtime.rules.worldMap.大地图拖拽开始,
    getDragMove: () => runtime.rules.worldMap.大地图拖拽移动,
    getDragEnd: () => runtime.rules.worldMap.大地图拖拽结束,
    getZoom: () => runtime.rules.worldMap.调整大地图缩放,
    getWheel: () => runtime.rules.worldMap.大地图滚轮缩放,
    getTouchStart: () => runtime.rules.worldMap.大地图触摸开始,
    getTouchMove: () => runtime.rules.worldMap.大地图触摸移动,
    getTouchEnd: () => runtime.rules.worldMap.大地图触摸结束,
    getHover: () => runtime.rules.worldMap.大地图悬停信息,
    getRender: () => runtime.rules.renderer.绘制,
  };
}

/** Local UI composition only; arbitrary actor operations supply their own capabilities. */
export function getLocalWorldMapInteractionPorts(runtime) {
  if (!localPorts.has(runtime))
    localPorts.set(
      runtime,
      Object.create(getLocalWorldMapContext(runtime), {
        effects: { value: interactionEffects(runtime) },
        document: { get: () => runtime.platform.document },
        window: { get: () => runtime.platform.window },
        dom: { get: () => runtime.dom },
        overlay: { get: () => runtime.view.大地图遮罩 },
        customLevel: { get: () => runtime.state.game.是否是自定义关卡 },
        customSettings: { get: () => runtime.state.game.自定义全局设置 },
        survivalChallenge: { get: () => runtime.state.game.生存挑战激活 },
        requestTeleport: {
          get: () =>
            runtime.state.network?.联机模式
              ? (x, y) => {
                  if (runtime.state.render.大地图状态.当前查看楼层 !== runtime.state.world.当前层数)
                    return false;
                  const sent = requestNetworkDeveloper(runtime, { command: 'teleport', x, y });
                  if (sent) runtime.rules.worldMap.关闭大地图.call(undefined);
                  return sent;
                }
              : undefined,
        },
        optionalGsap: { value: () => runtime.platform.optionalGlobal('gsap') },
        gsap: { get: () => runtime.platform.globals.gsap },
      }),
    );
  return localPorts.get(runtime);
}
