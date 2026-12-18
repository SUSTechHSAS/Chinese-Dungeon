import { getLocalActor } from './actor-directory.js';
import { previewRoomEntries } from '../rendering/cell-visibility.js';
import { getTargetFence, targetsFence } from './fences.js';
import { FENCE_SWING_INTERVAL_MS } from '../features/world/fences.js';
import { runtimeDateNow } from './runtime-clock.js';
import { showNetworkInputFeedback, showNetworkFloorRequestFeedback } from './network-input-feedback.js';
import { playPredictedNetworkFootsteps } from './network-movement-feedback.js';
import { previewNetworkPickups } from './pickup-animation.js';
import { isNativeAiName } from '../features/network/ai-identity.js';
import { markLocalIlluminationStale } from './lighting.js';
import { displayedEquipmentPage } from './network-equipment-page.js';
import {
  MOVE_ROUTE_ORIGIN_CAPABILITY,
  NATIVE_MOVE_WINDOW,
  PARTY_WALK_THROUGH_CAPABILITY,
} from '../features/network/action-parity.js';
import { countActorIceSteps, getActorMovementSteps, limitStrideToBoard } from '../features/player/actor-movement.js';
import { isPositionAvailable } from '../features/world/item-placement.js';
import { canPushBoxAcross } from '../features/player/actor-movement-steps.js';
import {
  createMovementAnimation,
  PLAYER_MOVEMENT_MS,
  sampleMovementAnimation,
} from '../features/rendering/movement-animation.js';

const controllers = new WeakMap();
const MAX_MOVE_PREVIEWS = 128;
const samePoint = (a, b) => a?.x === b?.x && a?.y === b?.y;
const animationTarget = (animation) => ({ x: animation?.目标逻辑X, y: animation?.目标逻辑Y });
const heldStatus = new Set(['冻结', '牵制', '眩晕']);
const passiveFixtures = [
  '压感开关', '推箱子目标', '红蓝开关', '绿紫开关',
  '灌木丛', '火焰物品', '毒液物品', '烟雾',
  '炸弹', '药水弹',
];

function isPassiveMoveFixture(item, types) {
  if (item.自定义数据?.get('隐藏')) return false;
  return (
    item.类型 === '开关砖' ||
    passiveFixtures.some((name) => {
      const Type = types[name];
      return typeof Type === 'function' && Object.getPrototypeOf(item) === Type.prototype;
    })
  );
}

function cloneBoxCell(cell, changes) {
  return Object.assign(Object.create(Object.getPrototypeOf(cell)), cell, changes);
}

/** A plain push cannot finish a puzzle with a remaining uncovered goal. */
function boxCanChangePuzzle(world, roomId, getCell, Goal) {
  const room = world.房间列表?.find((entry) => entry.id === roomId);
  if (room?.类型 !== '隐藏推箱子房间' || room.解谜已完成) return false;
  if (typeof Goal === 'function') {
    for (let y = room.y; y < room.y + room.h; y++)
      for (let x = room.x; x < room.x + room.w; x++)
        if (getCell(x, y)?.关联物品 instanceof Goal) return false;
  }
  return true;
}

/** Read only geometry, equipment and visible occupancy. Landing and item callbacks stay on the host. */
function planNativeMove(runtime, actor, origin, { dx, dy, steps: limit, routeOrigin }, baseCells, onPickup) {
  const world = runtime.state.world;
  const tags = runtime.data?.单元格类型;
  const environments = runtime.data?.环境类型;
  const dungeon = world.地牢;
  const canMove = runtime.rules.movement?.检查移动可行性;
  const direction = runtime.rules.geometry?.getMoveDirection;
  const types = runtime.types ?? {};
  const { 水鞋: waterShoes, 马: horse, 推箱子箱子: Box, 推箱子目标: Goal } = types;
  if (
    (routeOrigin && !samePoint(origin, routeOrigin)) ||
    !tags ||
    !environments ||
    !dungeon?.[origin.y]?.[origin.x] ||
    typeof canMove !== 'function' ||
    typeof direction !== 'function' ||
    typeof waterShoes !== 'function' ||
    typeof horse !== 'function' ||
    actor.isTeleporting ||
    actor.isGrappling ||
    actor.isPlacingObstacle ||
    actor.statuses.some((status) => heldStatus.has(status.类型))
  )
    return null;

  const remote = runtime.state.network.其他玩家列表 ?? [];
  const partyWalkThrough = runtime.session?.hasCapability?.(PARTY_WALK_THROUGH_CAPABILITY);
  const canAnchorPush = runtime.session?.hasCapability?.(MOVE_ROUTE_ORIGIN_CAPABILITY);
  const size = world.地牢大小;
  let cells = baseCells;
  const getCell = (x, y) => dungeon[y]?.[x] && (cells?.get(y * size + x) ?? dungeon[y][x]);
  const edge = (x, y, nx, ny) => {
    const source = dungeon[y]?.[x];
    const target = dungeon[ny]?.[nx];
    if (!source || !target) return false;
    const heading = direction(x, y, nx, ny);
    return (
      (!source.isChallengeOneWay || source.oneWayAllowedDirection === heading) &&
      (!target.isOneWay ||
        (target.背景类型 !== tags.门 && target.背景类型 !== tags.上锁的门) ||
        target.oneWayAllowedDirection === heading) &&
      (partyWalkThrough ||
        !remote.some(
          (player) => player.x === nx && player.y === ny && player.暂离 !== true && !isNativeAiName(player.id),
        )) &&
      canMove(x, y, nx, ny)
    );
  };
  const page = displayedEquipmentPage(runtime, actor);
  const projectedActor = samePoint(origin, actor.position) && page === actor.equipmentPage
    ? actor
    : Object.create(actor, { position: { value: origin }, equipmentPage: { value: page } });
  const terrain = { dungeon, environments };
  const base = getActorMovementSteps(projectedActor, terrain, { waterShoes, horse });
  const slide =
    countActorIceSteps(projectedActor, dx, dy, false, false, terrain, { getCanMove: () => edge }) ?? 0;
  const steps = limitStrideToBoard(origin.x, origin.y, dx, dy, Math.min(base + slide, limit ?? 512), size);
  if (!Number.isSafeInteger(steps) || steps < 1) return null;

  let { x, y } = origin, rooms;
  const result = (partial = false) =>
    x === origin.x && y === origin.y ? null : { to: { x, y }, partial, cells, rooms };
  for (let index = 0; index < steps; index++) {
    const nx = x + dx,
      ny = y + dy;
    if (index === 0 && targetsFence(runtime, origin, dx, dy)) return null;
    if (!edge(x, y, nx, ny)) break;
    let cell = getCell(nx, ny);
    if (typeof Box === 'function' && cell.关联物品 instanceof Box) {
      const box = cell.关联物品;
      const boxX = nx + dx;
      const boxY = ny + dy;
      const destination = getCell(boxX, boxY);
      if (!canPushBoxAcross(cell, destination, dx, dy, types.压感开关, Goal)) break;
      const targetRoom = world.房间地图[boxY]?.[boxX];
      const open =
        destination &&
        isPositionAvailable(
          actor,
          {
            world: { dungeon, dungeonSize: world.地牢大小 },
            cellTypes: { room: tags.房间, corridor: tags.走廊, door: tags.门 },
            isPhysicalPet: (pet) => pet.是否已放置 === true && pet.层数 === world.当前层数,
            getCell,
          },
          boxX,
          boxY,
          false,
        );
      const occupiesBoxTarget = (body) => body.x === boxX && body.y === boxY;
      const occupied = remote.some(
        (player) =>
          player.暂离 !== true && (occupiesBoxTarget(player) || player.pets?.some(occupiesBoxTarget)),
      );
      if (!open || occupied) break;
      const ontoGoal = typeof Goal === 'function' && destination.关联物品 instanceof Goal;
      // Covered switches and other items can change more than these two cells.
      if (
        !canAnchorPush ||
        cell.关联怪物 ||
        box.自定义数据.get('被压物品') ||
        (destination.关联物品 && !ontoGoal) ||
        (!ontoGoal && boxCanChangePuzzle(world, targetRoom, getCell, Goal))
      ) {
        x = nx;
        y = ny;
        return result(true);
      }
      if (cells === baseCells) cells = new Map(baseCells);
      const vacant = cloneBoxCell(cell, {
        关联物品: null,
        类型: cell.类型 === tags.物品 ? null : cell.类型,
        颜色索引: runtime.data.颜色表?.length ?? cell.颜色索引,
      });
      cells.set(ny * size + nx, vacant);
      cells.set(
        boxY * size + boxX,
        cloneBoxCell(destination, {
          关联物品: ontoGoal ? null : box,
          类型: ontoGoal ? (destination.类型 === tags.物品 ? null : destination.类型) : tags.物品,
          颜色索引: cell.颜色索引,
        }),
      );
      // Both box and goal disappear on contact. Rewards and any changed geometry come from the host.
      if (ontoGoal) {
        x = nx;
        y = ny;
        return result(true);
      }
      cell = vacant;
    }
    const item = cell.关联物品;
    const ordinaryPickup =
      cell.类型 === tags.物品 &&
      item?.能否拾起 === true &&
      !item.是否隐藏 &&
      !item.是否为隐藏物品 &&
      !item.自定义数据?.get('隐藏');
    const stairs = cell.类型 === tags.楼梯上楼 || cell.类型 === tags.楼梯下楼;
    const room = world.房间地图[ny]?.[nx];
    if (!stairs && room != null && room !== -1 && !actor.visitedRooms.has(room))
      (rooms ??= new Set()).add(room);
    x = nx;
    y = ny;
    if (ordinaryPickup && !item.是否被丢弃) onPickup?.(cell);
    // The actor reaches the cell before the landing callback changes the floor or its status.
    // A walkable item can still open a portal, issue a prompt or settle a trap on landing.
    // The visible step is immediate, but later steps wait for that new geometry.
    if (
      stairs ||
      (item && !ordinaryPickup && !isPassiveMoveFixture(item, types)) ||
      (cell.环境 != null && [environments.岩浆, environments.药水水域].includes(cell.环境))
    )
      return result(true);
    // Seeing an ordinary room only reveals it and grants energy.
    if (
      index + 1 < steps &&
      room !== -1 &&
      room != null &&
      !actor.visitedRooms.has(room) &&
      world.房间列表?.find((entry) => entry.id === room)?.类型 !== '房间'
    )
      return result(true);
  }
  return result();
}

export function previewNativeMove(runtime, actor, origin, intent) {
  const tail = controllers.get(runtime)?.moves.at(-1);
  const baseCells = samePoint(origin, tail?.to) ? tail?.cells : null;
  const move = planNativeMove(runtime, actor, origin, intent, baseCells);
  return move && !move.partial ? move.to : null;
}

/** Only the board rendering sees unconfirmed box locations. */
export function getNetworkMovementPreviewCells(runtime) {
  return controllers.get(runtime)?.moves.at(-1)?.cells;
}

function showMovement(runtime, actor, from, to, previous, waiting, correction = false) {
  const now = runtimeDateNow(runtime);
  const interval = runtime.state.input?.移动间隔;
  const duration = correction
    ? 70
    : Number.isFinite(interval) && interval > 0
      ? Math.min(PLAYER_MOVEMENT_MS, interval)
      : PLAYER_MOVEMENT_MS;
  actor.playerAnimation = {
    ...createMovementAnimation(from, to, now, {
      previous: correction ? null : previous,
      duration,
      followCorners: !correction,
    }),
    ...(waiting ? { 等待移动确认: true } : {}),
    持续时间: duration,
  };
}

function drawFrom(runtime, point, roomsChanged) {
  runtime.state.render.相机锁定 = false;
  markLocalIlluminationStale(runtime);
  const updateCamera = runtime.rules.camera?.更新视口;
  if (updateCamera) updateCamera(false, point.x, point.y);
  else runtime.rules.renderer?.绘制?.();
  if (roomsChanged) runtime.rules.minimap?.绘制小地图?.call(undefined);
}

function rebasePreview(runtime, state, origin) {
  let cells = null;
  for (let index = 0; index < state.moves.length; index++) {
    const move = state.moves[index];
    const next = planNativeMove(runtime, state.actor, origin, move.intent, cells);
    if (!next) {
      // A later route leg with an invalid origin will be refused before moving its body.
      state.moves.length = index;
      break;
    }
    move.from = origin;
    move.to = next.to;
    move.partial = next.partial;
    move.rooms = next.rooms;
    cells = move.cells = next.cells;
    if (next.partial) {
      state.moves.length = index + 1;
      break;
    }
    origin = next.to;
  }
}

function presentationPoint(position, animation, now) {
  if (animation?.正在动画)
    return sampleMovementAnimation(animation, now, animation.持续时间 ?? PLAYER_MOVEMENT_MS) ?? position;
  return animation?.等待移动确认 ? animationTarget(animation) : position;
}

function updatePreviewRooms(state) {
  let rooms;
  for (const move of state.moves)
    if (move.rooms) for (const id of move.rooms) (rooms ??= new Set()).add(id);
  return previewRoomEntries(state.actor, rooms);
}

function updatePreview(runtime, state, animation, currentPosition) {
  const target = state.moves.at(-1)?.to ?? state.actor.position;
  const waiting = state.moves.length > 0;
  if (samePoint(animationTarget(animation), target)) {
    animation.等待移动确认 = waiting;
    state.actor.playerAnimation = animation;
    return { target, changed: false };
  }
  const displayed = presentationPoint(currentPosition, animation, runtimeDateNow(runtime));
  if (
    waiting &&
    animation?.正在动画 &&
    ((animation.目标逻辑X > animation.旧逻辑X && target.x < displayed.x - 0.02) ||
      (animation.目标逻辑X < animation.旧逻辑X && target.x > displayed.x + 0.02) ||
      (animation.目标逻辑Y > animation.旧逻辑Y && target.y < displayed.y - 0.02) ||
      (animation.目标逻辑Y < animation.旧逻辑Y && target.y > displayed.y + 0.02))
  ) {
    // A delayed authoritative frame can briefly trail an already painted path.
    // Keep the forward animation while later predictions are still pending.
    state.actor.playerAnimation = { ...animation, 等待移动确认: true };
    return { target: animationTarget(animation), changed: false };
  }
  if (Math.max(Math.abs(displayed.x - target.x), Math.abs(displayed.y - target.y)) <= 6)
    showMovement(runtime, state.actor, displayed, target, null, waiting, true);
  else {
    state.moves.length = 0;
    state.actor.playerAnimation = { 正在动画: false };
    return { target: state.actor.position, changed: true };
  }
  return { target, changed: true };
}

function install(runtime) {
  let state = controllers.get(runtime);
  if (state) return state;
  state = { moves: [], fenceSeq: null, lastFence: null, unpreviewedSeq: null, actor: getLocalActor(runtime) };
  controllers.set(runtime, state);
  const clear = () => {
    const roomsChanged = previewRoomEntries(state.actor, null);
    state.lastFence = null;
    state.fenceSeq = null;
    state.unpreviewedSeq = null;
    if (!state.moves.length) return;
    state.moves.length = 0;
    state.actor.playerAnimation = { 正在动画: false };
    drawFrom(runtime, state.actor.position, roomsChanged);
  };
  const off = ['protocol:reset', 'protocol:cancelled', 'session:disconnected'].map((event) =>
    runtime.events?.on?.(event, clear),
  );
  off.push(runtime.events?.on?.('protocol:gap', (data) => {
    if (data?.full !== false) clear();
  }));
  off.push(
    runtime.events?.on?.('protocol:rejected', ({ seq }) => {
      if (state.fenceSeq === seq) {
        state.fenceSeq = null;
        state.lastFence = null;
      }
      if (state.unpreviewedSeq === seq) state.unpreviewedSeq = null;
      const index = state.moves.findIndex((move) => move.seq === seq);
      if (index < 0) return;
      state.moves.splice(index, 1);
      rebasePreview(runtime, state, { ...state.actor.position });
      const result = updatePreview(runtime, state, state.actor.playerAnimation, state.actor.position);
      const roomsChanged = updatePreviewRooms(state);
      if (result.changed || roomsChanged) drawFrom(runtime, result.target, roomsChanged);
    }),
  );
  runtime.onDispose?.(() => {
    previewRoomEntries(state.actor, null);
    for (const stop of off) stop?.();
    controllers.delete(runtime);
  });
  return state;
}

export function canQueueNativeMove(runtime) {
  const protocol = runtime.session.protocol;
  const state = controllers.get(runtime);
  const moves = state?.moves;
  // Receipts can come ahead of the position. Keep the visual lead until a state frame consumes it.
  if (state?.unpreviewedSeq != null || moves?.at(-1)?.partial || moves?.length >= MAX_MOVE_PREVIEWS)
    return false;
  const pending = protocol.pendingTypeCount?.('move', NATIVE_MOVE_WINDOW) ?? 0;
  if (pending >= NATIVE_MOVE_WINDOW) return false;
  const predictedPending = moves?.reduce((count, move) => count + Number(protocol.isPending(move.seq)), 0) ?? 0;
  const working = state?.fenceSeq != null && protocol.isPending(state.fenceSeq);
  return pending === predictedPending + Number(working);
}

/** Begin visual feedback in the input task, with a short lead over confirmed world state. */
export function sendNativeMove(runtime, intent) {
  const session = runtime.session;
  const protocol = session.protocol;
  if (typeof protocol.pendingTypeCount !== 'function') return session.send('playerAction', intent) !== false;
  if (!canQueueNativeMove(runtime)) {
    if (!intent.routeOrigin) showNetworkInputFeedback(runtime, intent);
    return false;
  }
  const actor = getLocalActor(runtime);
  const state = install(runtime);
  const tail = state.moves.at(-1);
  const from = { ...(tail?.to ?? actor.position) };
  if (intent.routeOrigin && !samePoint(from, intent.routeOrigin)) return false;
  const seq = protocol.lastSeq + 1;
  const world = runtime.state.world;
  const floor = world.当前层数;
  const dungeon = world.地牢;
  // Bumping a fence always works from the current tile, even on the last swing.
  // One such request may be outstanding without holding up a step in another direction.
  const fence = !tail?.cells && getTargetFence(runtime, from, intent.dx, intent.dy);
  let work;
  if (fence) {
    if (state.fenceSeq != null) return false;
    // A fresh state frame can replace the object while a held key still targets the same fence.
    const { dx, dy } = intent;
    const id = fence.唯一标识 ?? fence;
    const now = runtimeDateNow(runtime);
    const last = state.lastFence;
    if (last && last.floor === floor && last.id === id && last.dx === dx && last.dy === dy &&
        samePoint(last.from, from) && now >= last.now && now - last.now < FENCE_SWING_INTERVAL_MS)
      return false;
    work = { floor, from, dx, dy, id, now };
  }
  const pickups = [];
  let preview;
  try {
    preview = planNativeMove(runtime, actor, from, intent, tail?.cells, (cell) => pickups.push(cell));
  } catch (error) {
    runtime.platform.console?.warn?.('联机移动预览失败', error);
  }
  if (!preview && runtime.state.input?.长按移动 === true && !actor.isGrappling &&
      !actor.statuses.some((status) => heldStatus.has(status.类型))) {
    const x = from.x + intent.dx;
    const y = from.y + intent.dy;
    const next = dungeon[y]?.[x];
    // Fences and digging can make progress without immediately moving the actor.
    if (!next ||
        (!next.关联物品 && !next.关联怪物 && !actor.attributes.能挖掘墙壁 &&
          runtime.rules.movement?.检查移动可行性?.(from.x, from.y, x, y) === false))
      return false;
  }
  // A push queued behind a move depends on reaching the predicted cell first.
  const action =
    !intent.routeOrigin && tail && (tail.cells || preview?.cells)
      ? { ...intent, steps: intent.steps ?? 512, routeOrigin: from }
      : intent;
  const sent = session.send('playerAction', action) !== false;
  if (
    !sent ||
    runtime.session !== session ||
    runtime.state.world !== world ||
    world.当前层数 !== floor ||
    world.地牢 !== dungeon ||
    protocol.lastSeq !== seq ||
    !protocol.isPending(seq)
  )
    return sent;
  try {
    if (!preview) {
      if (work) {
        state.fenceSeq = seq;
        state.lastFence = work;
      } else state.unpreviewedSeq = seq;
      showNetworkInputFeedback(runtime, intent);
      return sent;
    }
    const { to, partial, cells } = preview;
    showMovement(runtime, actor, from, to, actor.playerAnimation, true);
    state.moves.push({ seq, from, to, intent: action, partial, cells, rooms: preview.rooms });
    drawFrom(runtime, to, updatePreviewRooms(state));
    const cell = world.地牢[to.y]?.[to.x];
    const tags = runtime.data.单元格类型;
    if (partial && cell && [tags.楼梯下楼, tags.楼梯上楼].includes(cell.类型))
      showNetworkFloorRequestFeedback(runtime, to, seq);
    playPredictedNetworkFootsteps(runtime, seq, Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y)));
    previewNetworkPickups(runtime, actor, seq, pickups);
  } catch (error) {
    runtime.platform.console?.warn?.('联机移动预览失败', error);
  }
  return sent;
}

/** Keep the same glide on a match, even if an intermediate ACK trails the next local step. */
export function reconcileNativeMoveView(runtime, prepared, before, ackSeq, reset) {
  const state = controllers.get(runtime);
  if (!state) return false;
  if (reset || (state.fenceSeq != null && state.fenceSeq <= ackSeq)) state.fenceSeq = null;
  if (reset || (state.unpreviewedSeq !== null && state.unpreviewedSeq <= ackSeq))
    state.unpreviewedSeq = null;
  if (reset) {
    prepared.previewRoomsChanged = previewRoomEntries(state.actor, null);
    state.lastFence = null;
    state.moves.length = 0;
    return false;
  }
  if (!state.moves.length) return false;
  const actor = before.actor;
  let expected = state.moves[0].from;
  let projectedAck = false;
  while (state.moves[0]?.seq <= ackSeq) {
    const move = state.moves.shift();
    expected = move.to;
    projectedAck ||= Boolean(move.cells);
  }
  if (
    !samePoint(expected, actor.position) ||
    (state.moves.at(-1)?.cells && (projectedAck || prepared.worldChanged))
  )
    rebasePreview(runtime, state, { ...actor.position });
  const result = updatePreview(runtime, state, before.playerAnimation, before.position);
  prepared.previewRoomsChanged = updatePreviewRooms(state);
  if (state.moves.length || result.changed) prepared.visualMoveTarget = result.target;
  prepared.previewCameraMatched = !result.changed;
  prepared.previewCameraCorrection = result.changed;
  return true;
}
