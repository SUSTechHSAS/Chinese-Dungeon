import { getLocalPotionWaterEffect } from './potion-water.js';
import { getWarpGateUseForRuntime } from './item-warp-gate.js';
import { getLocalSignShowForRuntime } from './item-sign.js';
import { bindLocalTutorialPlayerReset } from './tutorial-session.js';
import { bindLocalFloorTransition } from './floor-transition.js';
import { createActorLandingEffects, resolveLandingCapabilityProvider } from './player-landing-selectors.js';
import { createActorVisionEffects, resolveVisionCapabilityProvider } from './player-vision-selectors.js';
import { hideTutorialSkipButton } from '../ui/tutorial/prompt.js';
import {
  createActorDialogueEffects,
  resolveDialogueCapabilityProvider,
} from './player-dialogue-selectors.js';
import { landPlayer } from '../features/player/actor-landing.js';
import { caveVisionRadius, revealPlayerVision } from '../features/player/vision.js';
import { getDialogueOverlayElement } from '../ui/dialogue/view.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';
import { isWorldActorPresent } from './world-actor-presence.js';
import { isWorldEnvironmentTarget } from './world-environment-targets.js';

const localAdapters = new WeakMap();

/** Private legacy bridge: these item/UI callbacks only target the local player. */
function localLandingPorts(runtime) {
  const world = {};
  for (const [name, domain, key] of [
    ['dungeon', 'world', '地牢'],
    ['roomMap', 'world', '房间地图'],
    ['rooms', 'world', '房间列表'],
    ['timers', 'world', '所有计时器'],
    ['monsters', 'world', '所有怪物'],
    ['floor', 'world', '当前层数'],
    ['generator', 'world', '地牢生成方式'],
    ['isTutorial', 'game', '是否为教程层'],
  ]) {
    Object.defineProperty(world, name, {
      get: () => runtime.state[domain][key],
      set: (value) => {
        runtime.state[domain][key] = value;
      },
    });
  }
  const data = {};
  for (const [name, key] of [
    ['environments', '环境类型'],
    ['materials', '材质'],
    ['cellTypes', '单元格类型'],
    ['effectColors', '效果颜色编号映射'],
    ['effectNames', '效果名称编号映射'],
  ]) {
    Object.defineProperty(data, name, { get: () => runtime.data[key] });
  }
  Object.defineProperty(data, 'initialEnergy', {
    get: () => runtime.state.game.自定义全局设置.初始能量值,
  });
  const types = {};
  for (const [name, key] of [
    ['waterShoes', '水鞋'],
    ['scroll', '卷轴类'],
    ['torch', '火把'],
    ['npc', '自定义NPC'],
    ['sign', '告示牌'],
    ['portal', '折跃门'],
  ]) {
    Object.defineProperty(types, name, { get: () => runtime.types[key] });
  }
  const effects = {
    getDamage: () => runtime.rules.combat.伤害玩家,
    getStatusEffect: () => runtime.types.状态效果,
    getLog: () => runtime.rules.notifications.添加日志,
    getNotify: () => runtime.rules.notifications.显示通知,
    getRandom: () => runtime.state.game.prng,
    getDestroyItem: () => runtime.rules.inventory.处理销毁物品,
    getRefreshEquipment: () => runtime.rules.equipment.更新装备显示,
    getPotionArea: (actor) => getLocalPotionWaterEffect(runtime, actor),
    getFailChallenge: () => runtime.rules.challenges.处理挑战失败,
    getResetPlayer: (actor) => bindLocalTutorialPlayerReset(runtime, actor),
    getSwitchFloor: (actor) => bindLocalFloorTransition(runtime, actor),
    getCollectItem: () => runtime.rules.inventory.尝试收集物品,
    getOneWayRoom: () => runtime.rules.turns.处理单向房间,
    getStartChallenge: () => runtime.rules.challenges.开始挑战,
    getUpdateVision: () => runtime.rules.turns.更新洞穴视野,
    getEnterSpecialRoom: () => runtime.rules.weather.尝试进入特殊房间,
    getRemoveStatus: (_actor, status) => status.移除状态,
    getNpcInteraction: (_actor, npc) => npc.尝试互动,
    getShowSign: (actor, sign) => getLocalSignShowForRuntime(runtime, actor, sign),
    getUseItem: (_actor, item) => item?.使用,
    getUsePortal: (actor, portal) => getWarpGateUseForRuntime(runtime, actor, portal),
    getItemName: (_actor, item) => item.获取名称,
    getMonsterHealthBar: (_actor, monster) => monster.绘制血条,
    isDialogueOpen: () => getDialogueOverlayElement(runtime.platform.document),
    hideTutorialSkip: () => hideTutorialSkipButton(runtime.platform.document),
    stopAutoMove: () => {
      runtime.state.game.moveQueue = [];
      runtime.state.game.isAutoMoving = false;
    },
    enterTutorialRoom: (_actor, roomId) => {
      runtime.state.game.教程阶段 = roomId;
      runtime.state.ui.教程提示已显示 = false;
      runtime.rules.tutorial.显示教程提示.call(void 0);
    },
  };
  return { world, data, types, effects };
}

export function landLocalPlayer(runtime, oldX, oldY, x, y, actor = null) {
  if (!localAdapters.has(runtime)) localAdapters.set(runtime, localLandingPorts(runtime));
  const local = getLocalActor(runtime);
  const targetActor = actor || local;
  const localPorts = localAdapters.get(runtime);
  if (targetActor === local) return landPlayer(targetActor, oldX, oldY, x, y, localPorts);

  const provider = resolveLandingCapabilityProvider(runtime, targetActor, local);
  const visionProvider = resolveVisionCapabilityProvider(runtime, targetActor, local);
  const dialogueProvider = resolveDialogueCapabilityProvider(runtime, targetActor, local);
  if (!provider || !visionProvider || !dialogueProvider) {
    runtime.platform?.console?.warn?.(
      `处理玩家着陆效果：拒绝把着陆结算给未装配完整能力的非本地玩家 ${String(targetActor?.id)}（需要 landing、vision 与 dialogue capability provider）`,
    );
    return false;
  }
  const visionEffects = createActorVisionEffects(targetActor, visionProvider);
  // Capture recognition before a damage callback can remove this native body.
  // Unregistered custom providers must not accidentally inherit native down rules.
  const nativeEnvironment = isWorldActor(runtime, targetActor)
    ? {
        canAddLandingStatus: (selected) =>
          selected === targetActor && isWorldEnvironmentTarget(runtime, targetActor),
        canReportEnvironmentContact: (selected) =>
          selected === targetActor &&
          isWorldActor(runtime, targetActor) &&
          isWorldActorPresent(runtime, targetActor),
      }
    : {};
  const updateVision = () => {
    if (runtime.state.world.地牢生成方式 !== 'cave' || runtime.state.game.游戏状态 === '地图编辑器') return;
    return revealPlayerVision(
      targetActor,
      {
        get size() {
          return runtime.state.world.地牢大小;
        },
      },
      visionEffects,
      caveVisionRadius,
    );
  };
  return landPlayer(targetActor, oldX, oldY, x, y, {
    world: localPorts.world,
    data: localPorts.data,
    types: localPorts.types,
    effects: {
      ...createActorLandingEffects(targetActor, provider),
      ...createActorDialogueEffects(targetActor, dialogueProvider),
      ...nativeEnvironment,
      // The warp-gate adapter confirms on the local screen and moves the local camera; another
      // player's gate use is not settled here.
      getUsePortal: () => () => false,
      getUpdateVision: () => updateVision,
    },
  });
}
