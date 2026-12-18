import { recordPredictedMove, sentMoveSeq } from './move-prediction.js';
import { runtimeDateNow } from './runtime-clock.js';
import { getLocalPlayerFieldSetter } from './player-context.js';
import { getLocalGameEventForRuntime } from './game-events.js';
import { getWarpGateUseForRuntime } from './item-warp-gate.js';
import { getLocalFenceInteractionForRuntime, isLocalFenceInteractionTarget, targetsFence } from './fences.js';
import { movementInputPosition } from '../features/rendering/movement-animation.js';
import { selectActorLanding } from './player-landing-selector.js';
import { getActorMovementSteps, moveActor } from '../features/player/actor-movement.js';
import { moveEditorActor, settleActorMovement } from '../features/player/movement-presentation.js';
import { movePlayer as enterPlayerMovement } from '../features/player/movement-entry.js';
import {
  awardMovementSequence,
  recordMovementSequenceDirection,
} from '../features/player/movement-sequence-reward.js';
import { getLocalActor } from './actor-directory.js';
import { markLocalIlluminationStale } from './lighting.js';
import { STATE_BUNDLE_CAPABILITY } from '../features/network/state-messages.js';
import { AUTO_MOVE_LIMIT_CAPABILITY } from '../features/network/action-parity.js';
import { sendNativeMove } from './network-local-movement.js';
import { stopNetworkAutoRoute } from './network-auto-route.js';

const localAdapters = new WeakMap();
const localEntryPorts = new WeakMap();

function localMovementTerrain(runtime) {
  const terrain = {};
  for (const [name, domain, key] of [
    ['dungeon', 'world', '地牢'],
    ['size', 'world', '地牢大小'],
    ['roomMap', 'world', '房间地图'],
    ['floor', 'world', '当前层数'],
    ['survivalChallenge', 'game', '生存挑战激活'],
  ])
    Object.defineProperty(terrain, name, { get: () => runtime.state[domain][key] });
  for (const [name, key] of [
    ['environments', '环境类型'],
    ['cellTypes', '单元格类型'],
    ['colors', '颜色表'],
  ])
    Object.defineProperty(terrain, name, { get: () => runtime.data[key] });
  return terrain;
}

function localMovementTypes(runtime) {
  const types = {};
  for (const [name, key] of [
    ['waterShoes', '水鞋'],
    ['horse', '马'],
    ['fence', '栅栏'],
    ['box', '推箱子箱子'],
    ['pressureSwitch', '压感开关'],
    ['boxGoal', '推箱子目标'],
    ['portal', '折跃门'],
    ['treasureRing', '寻宝戒指'],
  ])
    Object.defineProperty(types, name, { get: () => runtime.types[key] });
  return types;
}

function requireLocalMovementActor(runtime, actor) {
  if (actor == null) throw new TypeError('Movement sequence requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Movement sequence only has the existing local-player capability');
}

export function getLocalMovementSequencePorts(runtime, actor) {
  requireLocalMovementActor(runtime, actor);
  return {
    assertActor: (selected) => requireLocalMovementActor(runtime, selected),
    shouldRecord: (selected) => {
      requireLocalMovementActor(runtime, selected);
      return (
        (!runtime.state.game.是否是自定义关卡 && runtime.state.game.游戏状态 !== '编辑器游玩') ||
        runtime.state.game.开发者模式
      );
    },
    getSequence: () => {
      requireLocalMovementActor(runtime, actor);
      return runtime.data.调试序列;
    },
    getMovementHistorySetter: (selected) => {
      requireLocalMovementActor(runtime, selected);
      return getLocalPlayerFieldSetter(runtime, 'movementHistory');
    },
    getRoomId: (selected) => {
      requireLocalMovementActor(runtime, selected);
      return runtime.state.world.房间地图[selected.position.y][selected.position.x];
    },
    getRewardTypes: () => {
      requireLocalMovementActor(runtime, actor);
      return [
        runtime.types.迅捷卷轴,
        runtime.types.秘银锁甲,
        runtime.types.跃迁卷轴,
        runtime.types.真言卷轴,
        runtime.types.调试工具,
        runtime.types.湮灭卷轴,
        runtime.types.贪婪卷轴,
        runtime.types.附魔卷轴,
        runtime.types.回旋镖,
        runtime.types.冰霜法杖,
        runtime.types.剧毒匕首,
        runtime.types.重力锤,
        runtime.types.闪电链法杖,
        runtime.types.大地猛击锤,
        runtime.types.穿云箭,
        runtime.types.荆棘鞭,
        runtime.types.能量药水,
        runtime.types.狂暴药水,
        runtime.types.神龟药水,
        runtime.types.治疗药水,
        runtime.types.透视药水,
        runtime.types.隐身药水,
        runtime.types.橡木法杖,
        runtime.types.金币手枪,
        runtime.types.寻宝戒指,
        runtime.types.炸弹,
        runtime.types.冰盾,
        runtime.types.重铸台,
        runtime.types.神秘商人,
        runtime.types.探险家,
        runtime.types.喷火枪,
        runtime.types.背包扩容祭坛,
        runtime.types.水母,
        runtime.types.金币,
      ];
    },
    getGoldType: () => {
      requireLocalMovementActor(runtime, actor);
      return runtime.types.金币;
    },
    getPlaceReward: () => {
      requireLocalMovementActor(runtime, actor);
      return runtime.rules.placement.放置物品到房间;
    },
    getRoom: (roomId) => {
      requireLocalMovementActor(runtime, actor);
      return runtime.state.world.房间列表[roomId];
    },
    wasAwarded: () => {
      requireLocalMovementActor(runtime, actor);
      return runtime.state.game.彩蛋3触发;
    },
    setAwarded: (value) => {
      requireLocalMovementActor(runtime, actor);
      runtime.state.game.彩蛋3触发 = value;
    },
    getNotify: () => {
      requireLocalMovementActor(runtime, actor);
      return runtime.rules.notifications.显示通知;
    },
  };
}

/** Private bridge: the legacy callbacks below still target only the local actor. */
function localMovementEffects(runtime) {
  return {
    getCanMove: () => runtime.rules.movement.检查移动可行性,
    getRandom: () => runtime.state.game.prng,
    getLog: () => runtime.rules.notifications.添加日志,
    getNotify: () => runtime.rules.notifications.显示通知,
    getSpendEnergy: () => runtime.rules.energy.扣除能量,
    getRebuildWalls: () => runtime.rules.rooms.生成墙壁,
    getPositionAvailable: () => runtime.rules.placement.位置是否可用,
    getCheckBoxPuzzle: () => runtime.rules.sokoban.检查推箱子解谜完成,
    getMoveDirection: () => runtime.rules.geometry.getMoveDirection,
    getLanding: (actor) => selectActorLanding(runtime, actor),
    getGameEvent: (actor) => getLocalGameEventForRuntime(runtime, actor),
    getDropItem: () => runtime.rules.inventory.处理丢弃物品,
    getItemName: (_actor, item) => item.获取名称,
    // Switch pulses can reach local-player targeting and equipment rules.
    getTriggerPressureSwitch: (_actor, pressureSwitch) => pressureSwitch.触发,
    getInteract: (actor, item) =>
      isLocalFenceInteractionTarget(runtime, item)
        ? getLocalFenceInteractionForRuntime(runtime, actor, item)
        : item.尝试互动,
    getConsumeScroll: (_actor, scroll) => scroll.消耗能量,
    getUsePortal: (actor, portal) => getWarpGateUseForRuntime(runtime, actor, portal),
    getActivateTreasure: (_actor, ring) => ring.尝试生成折跃门,
    playMovementSound: () => runtime.data.音效管理器.播放音效('玩家移动'),
  };
}

function localMovementPresentation(runtime) {
  return {
    moveCamera: (_actor, dx, dy) => {
      runtime.state.render.相机目标X += dx * runtime.state.editor.编辑器状态.相机速度;
      runtime.state.render.相机目标Y += dy * runtime.state.editor.编辑器状态.相机速度;
    },
    isOutsideBounds: (_actor, x, y) =>
      x < 0 || x >= runtime.state.world.地牢大小 || y < 0 || y >= runtime.state.world.地牢大小,
    captureAnimationSetter: (actor) => {
      if (actor !== getLocalActor(runtime))
        throw new TypeError('Movement actor is not local to this runtime');
      return getLocalPlayerFieldSetter(runtime, 'playerAnimation');
    },
    captureDistanceMapSetter: (actor) => {
      if (actor !== getLocalActor(runtime))
        throw new TypeError('Movement actor is not local to this runtime');
      return getLocalPlayerFieldSetter(runtime, 'distanceMap');
    },
    now: () => runtimeDateNow(runtime),
    drawMinimap: () => runtime.rules.minimap.绘制小地图.call(void 0),
    updateViewport: () => runtime.rules.camera.更新视口.call(void 0),
    getDistanceMapGenerator: () => runtime.rules.input.生成玩家距离图,
    isDefaultDungeon: () => runtime.state.world.地牢生成方式 === 'default',
    getSpecialRoomEntry: () => runtime.rules.weather.尝试进入特殊房间,
    isCameraTransitioning: () => runtime.state.render.切换动画,
    getTurnProcessor: () => runtime.rules.turns.处理回合逻辑,
  };
}

function recordLocalDirection(runtime, actor, { dx, dy }) {
  recordMovementSequenceDirection(actor, { dx, dy }, getLocalMovementSequencePorts(runtime, actor));
}

function finishRecordedMovement(runtime, actor, { dx, dy }) {
  awardMovementSequence(actor, getLocalMovementSequencePorts(runtime, actor));
  runtime.rules.camera.更新视口.call(void 0);
  markLocalIlluminationStale(runtime);
  if (runtime.state.world.当前天气效果.includes('诡魅')) {
    runtime.rules.weather.处理诡魅房间刷新.call(
      void 0,
      actor.position.x - dx,
      actor.position.y - dy,
      actor.position.x,
      actor.position.y,
    );
  }
}

function interruptLocalAutoMove(runtime, actor, movement) {
  if (
    runtime.state.game.isAutoMoving &&
    (actor.position.x !== movement.x || actor.position.y !== movement.y) &&
    runtime.state.game.游戏设置.自动移动可打断
  ) {
    runtime.state.game.moveQueue = [];
    runtime.state.game.isAutoMoving = false;
  }
}

function localMovementLifecycle(runtime) {
  return {
    releaseCamera: () => {
      runtime.state.render.相机锁定 = false;
    },
    cancelGrapple: (actor) => runtime.platform.clearTimeout.call(void 0, actor.grappleTimer),
    renderMissingCell: () => {
      runtime.rules.camera.更新视口.call(void 0);
      runtime.rules.renderer.绘制.call(void 0);
    },
    settleMovement: (actor, movement, travel) =>
      settleActorMovement(actor, movement, travel, localMovementPresentation(runtime)),
    recordDirection: (actor, movement) => recordLocalDirection(runtime, actor, movement),
    finishRecordedMovement: (actor, movement) => finishRecordedMovement(runtime, actor, movement),
    interruptAutoMove: (actor, movement) => interruptLocalAutoMove(runtime, actor, movement),
    redraw: () => {
      runtime.rules.canvas.更新界面状态.call(void 0);
      runtime.rules.renderer.绘制.call(void 0);
    },
  };
}

function localMovementAdapter(runtime) {
  if (!localAdapters.has(runtime)) {
    // Cache bindings, never actor fields, methods or settings: resets remain live.
    localAdapters.set(runtime, {
      terrain: localMovementTerrain(runtime),
      types: localMovementTypes(runtime),
      effects: localMovementEffects(runtime),
      lifecycle: localMovementLifecycle(runtime),
    });
  }
  return localAdapters.get(runtime);
}

function createLocalMovementEntryPorts(runtime) {
  // The legacy relay runs the local rules. Native bundles predict presentation only.
  let sentSeq = null;
  return {
    getGameMode: () => runtime.state.game.游戏状态,
    moveEditor: (actor, dx, dy) => moveEditorActor(actor, dx, dy, localMovementPresentation(runtime)),
    now: () => runtimeDateNow(runtime),
    targetsFence: (actor, dx, dy) => targetsFence(runtime, movementInputPosition(actor), dx, dy),
    getLastMoveTime: () => runtime.state.input.上次移动,
    getMovementSpeed: () => runtime.state.game.游戏设置.移动速度,
    setLastMoveTime: (time) => {
      runtime.state.input.上次移动 = time;
    },
    isOnline: () => runtime.state.network.联机模式,
    isReady: () => runtime.session?.ready !== false,
    isAuthoritative: () =>
      runtime.session?.protocol?.enabled === true &&
      runtime.session?.hasCapability?.(STATE_BUNDLE_CAPABILITY) === true,
    canLimitAutoMovement: () => runtime.session?.hasCapability?.(AUTO_MOVE_LIMIT_CAPABILITY) === true,
    sendMovement: (dx, dy, intentOnly = false, maxSteps = undefined) => {
      sentSeq = null;
      if (intentOnly) {
        if (maxSteps === undefined) stopNetworkAutoRoute(runtime);
        return sendNativeMove(runtime, {
          type: 'move',
          dx: Math.sign(dx),
          dy: Math.sign(dy),
          ...(maxSteps !== undefined && runtime.session.hasCapability?.(AUTO_MOVE_LIMIT_CAPABILITY)
            ? { steps: maxSteps }
            : {}),
        });
      }
      const sent = runtime.session.send('playerAction', { type: 'move', dx, dy });
      sentSeq = sentMoveSeq(runtime, sent);
      return sent;
    },
    moveActor: (actor, dx, dy, remainingSteps, maxSteps) => {
      const seq = sentSeq;
      sentSeq = null;
      const before = seq === null ? null : { x: actor.position.x, y: actor.position.y };
      const { terrain, types, effects, lifecycle } = localMovementAdapter(runtime);
      const result = moveActor(actor, dx, dy, remainingSteps, terrain, types, effects, lifecycle, maxSteps);
      if (before) recordPredictedMove(runtime, seq, actor.position.x - before.x, actor.position.y - before.y);
      return result;
    },
  };
}

function getLocalMovementEntryPorts(runtime) {
  if (!localEntryPorts.has(runtime)) localEntryPorts.set(runtime, createLocalMovementEntryPorts(runtime));
  return localEntryPorts.get(runtime);
}

export function getLocalMovementSteps(runtime) {
  const { terrain, types } = localMovementAdapter(runtime);
  return getActorMovementSteps(getLocalActor(runtime), terrain, types);
}

export function movePlayerWithRuntime(runtime, actor, dx, dy, cooldown, remainingSteps, options = undefined) {
  const localActor = getLocalActor(runtime);
  if (actor == null) throw new TypeError('Player movement requires an explicit actor');
  if (actor !== localActor)
    throw new TypeError('Player movement only has the existing local-player capability');
  return enterPlayerMovement(
    actor,
    dx,
    dy,
    cooldown,
    remainingSteps,
    getLocalMovementEntryPorts(runtime),
    options,
  );
}

/** Keep this synchronous: the registered async legacy function owns Promise timing. */
export function moveLocalPlayer(runtime, dx, dy, cooldown, remainingSteps, options = undefined) {
  return movePlayerWithRuntime(runtime, getLocalActor(runtime), dx, dy, cooldown, remainingSteps, options);
}
