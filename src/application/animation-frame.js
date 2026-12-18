import { REMOTE_MOVE_MS, liveChats, livePings } from '../features/network/party.js';
import { isPublicPetGliding } from '../features/network/pet-presence.js';
import {
  advanceCamera,
  advanceEntityAnimation,
  advancePlayerAnimation,
  cameraHasSettled,
  snapCameraToTarget,
  updateIntegerViewport,
} from '../features/rendering/frame-animation.js';
import { renderExplosionRanges, updateTrackedDomEffects } from '../ui/effects/animation-frame.js';
import { getLocalActor } from './actor-directory.js';
import { withMultiplayerPresentationBatch } from './presentation-batch.js';
import { withCanvasRectBatch } from '../ui/rendering/canvas-rect-batch.js';
import { isLocalDungeonCellVisible } from './dungeon-visibility.js';
import { advanceNetworkInputFeedback } from './network-input-feedback.js';
import { STATE_BUNDLE_CAPABILITY } from '../features/network/state-messages.js';
import { flushNetworkFrameRender } from './network-frame-render.js';
import { flushGameResize } from './resize.js';

const portsByRuntime = new WeakMap();
const partyWasGliding = new WeakMap();

function createAnimationFramePorts(runtime) {
  return {
    get actor() {
      return getLocalActor(runtime);
    },
    get clock() {
      return runtime.platform.window?.Date ?? Date;
    },
    get render() {
      return runtime.state.render;
    },
    get world() {
      return runtime.state.world;
    },
    get ui() {
      return runtime.state.ui;
    },
    get game() {
      return runtime.state.game;
    },
    get data() {
      return runtime.data;
    },
    get canvas() {
      return runtime.view.canvas;
    },
    get document() {
      return runtime.platform.document;
    },
    getExplosionColorRule() {
      return runtime.rules.renderer.获取爆炸颜色;
    },
    isEffectVisible(x, y) {
      return isLocalDungeonCellVisible(runtime, x, y);
    },
    schedule(callback, delay) {
      return runtime.platform.setTimeout.call(void 0, callback, delay);
    },
  };
}

function getAnimationFramePorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createAnimationFramePorts(runtime));
  return portsByRuntime.get(runtime);
}

function requestDraw(frame) {
  frame.needsDraw = true;
}

function advanceCameraFrame(runtime, ports, frame) {
  const movement = advanceCamera(ports);
  const currentTime = ports.clock.now();
  if (cameraHasSettled(movement)) {
    snapCameraToTarget(ports);
    if (movement.dx !== 0 || movement.dy !== 0) requestDraw(frame);
    runtime.rules.indicators.更新物体指示器.call(void 0);
  } else {
    requestDraw(frame);
  }
  return currentTime;
}

function displayQueuedCellEffects(runtime, ports) {
  const queue = ports.render.待显示格子特效队列;
  if (!queue.length) return updateTrackedDomEffects(ports);
  // Single-player attacks can also emit many paths into the same viewport in one frame.
  withCanvasRectBatch(ports.canvas, () => {
    for (let i = queue.length - 1; i >= 0; i--) {
      const effect = queue[i];
      runtime.rules.effects.显示格子特效.call(void 0, effect.路径, effect.颜色, effect.间隔);
    }
    ports.render.待显示格子特效队列 = [];
    updateTrackedDomEffects(ports);
  });
}

function networkAnimationViewport(runtime, render) {
  if (
    runtime.session?.hasCapability?.(STATE_BUNDLE_CAPABILITY) !== true ||
    runtime.state.network?.联机模式 !== true
  )
    return null;
  const { 当前相机X: x, 当前相机Y: y, 相机显示边长: size } = render;
  if (!(size > 0)) return null;
  // Cover a giant's two-cell footprint and the area just outside the camera.
  return (toX, toY, fromX = toX, fromY = toY) =>
    Math.max(toX, fromX) >= x - 2 &&
    Math.min(toX, fromX) < x + size + 2 &&
    Math.max(toY, fromY) >= y - 2 &&
    Math.min(toY, fromY) < y + size + 2;
}

function advanceMonsterAnimations(runtime, ports, currentTime, frame) {
  ports.world.所有怪物.forEach((monster) => {
    const animation = ports.world.怪物动画状态.get(monster);
    if (
      advanceEntityAnimation(animation, currentTime, () => ports.data.怪物移动动画时长) &&
      (!frame.onScreen || frame.onScreen(monster.x, monster.y, animation.旧逻辑X, animation.旧逻辑Y))
    )
      requestDraw(frame);
  });
}

function advanceActorAnimation(runtime, ports, currentTime, frame) {
  if (advancePlayerAnimation(ports.actor, currentTime)) requestDraw(frame);
}

function advancePetAnimations(runtime, ports, currentTime, frame) {
  ports.actor.activePets.forEach((pet) => {
    if (!pet || !pet.是否已放置) return;

    const animation = ports.world.怪物动画状态.get(pet);
    if (
      advanceEntityAnimation(animation, currentTime, () => ports.data.怪物移动动画时长) &&
      (!frame.onScreen || frame.onScreen(pet.x, pet.y, animation.旧逻辑X, animation.旧逻辑Y))
    )
      requestDraw(frame);
  });
}

function processAutomaticTurn(runtime, ports, currentTime) {
  // A network client is a view, never a second realtime authority. The native Host owns
  // the automatic world cadence; mirroring it here duplicated monster/pet turns and made
  // peers appear to jitter or move ahead while their server frame was still in flight.
  if (runtime.session && runtime.state.network?.联机模式 === true) return;
  if (
    (ports.game.游戏状态 === '图鉴' ||
      ports.game.游戏状态 === '游戏中' ||
      ports.game.游戏状态 === '编辑器游玩') &&
    currentTime - ports.game.上次自动回合时间 >= ports.game.自动回合间隔 &&
    ports.render.切换动画
  ) {
    if (!ports.ui.死亡界面已显示 && ports.actor.attributes.允许移动 <= 0) {
      runtime.rules.turns.处理回合逻辑.call(void 0);
      ports.game.上次自动回合时间 = currentTime;
    }
  }
}

/** Online party: redraw while players or their public pets glide, or a ping is showing. */
function advancePartyAnimations(runtime, frame) {
  if (runtime.session?.protocol?.enabled !== true) {
    if (partyWasGliding.get(runtime)) requestDraw(frame);
    partyWasGliding.delete(runtime);
    return;
  }
  const now = runtime.platform.now();
  const gliding = (runtime.state.network.其他玩家列表 ?? []).some(
    (player) =>
      (now - (player.movedAt ?? -Infinity) < (player.glideMs ?? player.easeMs ?? REMOTE_MOVE_MS) &&
        (!frame.onScreen || frame.onScreen(player.x, player.y, player.fromX, player.fromY))) ||
      (player.pets ?? []).some((pet) => isPublicPetGliding(pet, now, frame.onScreen)),
  );
  const pings = runtime.party?.pings;
  const chats = runtime.party?.chats;
  // A frame is drawn while pings or chat bubbles show, and once more after the last one expires.
  const showing =
    (pings && pings.length > 0 && (runtime.party.pings = livePings(pings, now)).length >= 0) ||
    (chats && chats.length > 0 && (runtime.party.chats = liveChats(chats, now)).length >= 0);
  // The last frame at the target is required even after every glide has just expired.
  if (gliding || partyWasGliding.get(runtime) || showing) requestDraw(frame);
  partyWasGliding.set(runtime, gliding);
}

function scheduleNextFrame(runtime, ports) {
  if (ports.world.所有传送门.length > 0 && ports.game.游戏状态 !== '地图编辑器') {
    // Keep the legacy portal-state reads at this point in the frame.
  } else {
    // The legacy branch is intentionally empty.
  }
  runtime.platform.requestAnimationFrame.call(void 0, runtime.rules.renderLoop.动画帧);
}

function runFrame(runtime) {
  const ports = getAnimationFramePorts(runtime);
  if (!ports.render.动画帧运行过) {
    ports.render.动画帧运行过 = true;
    ports.game.已初始化--;
  }

  const frame = { needsDraw: flushGameResize(runtime) };
  const currentTime = advanceCameraFrame(runtime, ports, frame);
  frame.onScreen = networkAnimationViewport(runtime, ports.render);
  displayQueuedCellEffects(runtime, ports);
  advanceMonsterAnimations(runtime, ports, currentTime, frame);
  advanceActorAnimation(runtime, ports, currentTime, frame);
  if (advanceNetworkInputFeedback(runtime, currentTime)) requestDraw(frame);
  advancePetAnimations(runtime, ports, currentTime, frame);
  advancePartyAnimations(runtime, frame);
  renderExplosionRanges(ports);
  processAutomaticTurn(runtime, ports, currentTime);
  updateIntegerViewport(ports);
  // Advance every sprite first: an early camera/monster draw must not miss another sprite's final frame.
  if (frame.needsDraw) runtime.rules.renderer.绘制.call(void 0);
  flushNetworkFrameRender(runtime);
  scheduleNextFrame(runtime, ports);
}

export function runAnimationFrameWithRuntime(runtime) {
  return withMultiplayerPresentationBatch(runtime, () => runFrame(runtime));
}
