import { runtimeDateNow } from './runtime-clock.js';
import { getLocalActor } from './actor-directory.js';
import { getActiveEquipment } from '../features/player/equipment-query.js';
import { selectAdjacentRescueTarget } from '../features/network/rescue-target.js';
import { PARTY_WALK_THROUGH_CAPABILITY } from '../features/network/action-parity.js';
import { movementInputPosition } from '../features/rendering/movement-animation.js';
import { isLocalDungeonCellVisible } from './dungeon-visibility.js';
import { previewNetworkPickups } from './pickup-animation.js';
import { getWorldActorNavigation } from './world-actor-targeting.js';
import { displayedEquipmentPage } from './network-equipment-page.js';

const cues = new WeakMap();
const buttonCues = new WeakMap();
const itemActions = new Set(['useItem', 'equip', 'drop', 'fuseAdd']);
const neighbours = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];
const readyWeapon = (item) =>
  item?.类型 === '武器' && item.堆叠数量 > 0 && Number(item.自定义数据.get('冷却剩余')) === 0;

function addAttackCue(cue, origin, target) {
  const dx = target ? target.x - origin.x : 0;
  const dy = target ? target.y - origin.y : -1;
  cue.swing = Math.atan2(dy, dx);
}

function markFloorRequest(cue, target, seq) {
  cue.target = target;
  cue.seq = seq;
  cue.caption = '正在请求换层…';
  cue.until = cue.startedAt + 4500;
}

export function showNetworkFloorRequestFeedback(runtime, target, seq) {
  const cue = { type: 'interact', startedAt: runtimeDateNow(runtime) };
  markFloorRequest(cue, target, seq);
  cues.set(runtime, cue);
  runtime.rules.renderer?.绘制?.();
}

function weaponTarget(runtime, actor, origin, weapon) {
  // A wind-up only aims in the nearby visible direction. Actual targeting can go farther.
  const range = Math.min(8, weapon.最终攻击范围);
  if (!(range > 0)) return null;
  const paths = getWorldActorNavigation(runtime, actor).targets(1, range, origin).路径;
  const cell = paths?.[0]?.at(-1);
  return cell && isLocalDungeonCellVisible(runtime, cell.x, cell.y) ? cell : null;
}

function previewInteraction(runtime, actor, origin, action, cue) {
  const { world, network } = runtime.state;
  const { 单元格类型: cells, 环境类型: environment } = runtime.data;
  const current = world.地牢[origin.y]?.[origin.x];
  if (!current) return;
  const rescue = selectAdjacentRescueTarget(origin, network.其他玩家列表, {
    exceptId: network.本地玩家ID,
    allowSameCell: runtime.session?.hasCapability?.(PARTY_WALK_THROUGH_CAPABILITY),
    eligible: (player) => player.倒地 === true && !player.暂离,
  });
  if (rescue) {
    if (isLocalDungeonCellVisible(runtime, rescue.x, rescue.y)) cue.target = rescue;
    return;
  }
  if ([cells.楼梯下楼, cells.楼梯上楼].includes(current.类型)) {
    markFloorRequest(cue, origin, action.seq);
    return;
  }
  if (
    [environment.水, environment.草地].includes(current.环境) ||
    actor.activePets.some(
      (pet) => pet.是否已放置 && pet.层数 === world.当前层数 && pet.x === origin.x && pet.y === origin.y,
    )
  ) {
    cue.target = origin;
    return;
  }
  const visibleItem = (cell) => {
    const item = cell?.关联物品;
    return (
      item &&
      !item.是否为隐藏物品 &&
      !item.自定义数据?.get('隐藏') &&
      isLocalDungeonCellVisible(runtime, cell.x, cell.y)
    );
  };
  const select = (cell) => {
    cue.target = { x: cell.x, y: cell.y };
    previewNetworkPickups(runtime, actor, action.seq, [cell]);
  };
  if (visibleItem(current)) return select(current);
  for (const [dx, dy] of neighbours) {
    const x = origin.x + dx;
    const y = origin.y + dy;
    const cell = world.地牢[y]?.[x];
    if (cell?.背景类型 === cells.上锁的门 && isLocalDungeonCellVisible(runtime, x, y)) {
      cue.target = { x, y };
      return;
    }
    if (visibleItem(cell) && runtime.rules.movement.检查移动可行性(origin.x, origin.y, x, y))
      return select(cell);
  }
  for (const weapon of getActiveEquipment(actor, displayedEquipmentPage(runtime, actor))) {
    if (!readyWeapon(weapon) || !(weapon.自定义数据.get('攻击目标数') > 0)) continue;
    const target = weaponTarget(runtime, actor, origin, weapon);
    if (target) {
      addAttackCue(cue, origin, target);
      return;
    }
  }
}

function showButtonCue(runtime) {
  const active = runtime.platform.document?.activeElement;
  if (!active?.matches?.('button, a, [role="button"]') || typeof active.animate !== 'function') return;
  buttonCues.get(runtime)?.cancel();
  buttonCues.set(
    runtime,
    active.animate(
      [
        { outline: '2px solid #FFD66B', outlineOffset: '2px' },
        { outline: '2px solid transparent', outlineOffset: '3px' },
      ],
      { duration: 180, easing: 'ease-out' },
    ),
  );
}

/** Show the submitted input itself before any game result comes back. */
export function showNetworkInputFeedback(runtime, action) {
  if (runtime.headless || runtime.disposed) return;
  const { type } = action;
  if (type !== 'move') showButtonCue(runtime);
  if (!['游戏中', '图鉴', '编辑器游玩'].includes(runtime.state.game.游戏状态)) return;
  const startedAt = runtimeDateNow(runtime);
  const cue = { type, startedAt, until: startedAt + (type === 'move' ? 105 : 160) };
  if (type === 'move') {
    cue.dx = action.dx;
    cue.dy = action.dy;
  } else if (type === 'useSniper' || type === 'useTranslocate') {
    cue.target = { x: action.targetX, y: action.targetY };
    if (type === 'useSniper') addAttackCue(cue, movementInputPosition(getLocalActor(runtime)), cue.target);
  } else if (type === 'ping' || type === 'placeItemAction' || type === 'toggleSwitch') {
    cue.target = { x: action.x, y: action.y };
  } else if (itemActions.has(type)) {
    const actor = getLocalActor(runtime);
    for (const item of actor.inventory.values()) {
      if (String(item.唯一标识) !== action.id) continue;
      cue.icon = item.显示图标 || item.图标;
      if (type === 'useItem' && readyWeapon(item)) {
        const origin = movementInputPosition(actor);
        addAttackCue(cue, origin, weaponTarget(runtime, actor, origin, item));
      }
      break;
    }
  } else if (type === 'interact') {
    const actor = getLocalActor(runtime);
    previewInteraction(runtime, actor, movementInputPosition(actor), action, cue);
  }
  cues.set(runtime, cue);
  runtime.rules.renderer?.绘制?.();
  if (cue.swing !== undefined) runtime.data.音效管理器?.播放音效('攻击挥空');
}

export function readNetworkInputFeedback(runtime) {
  return cues.get(runtime);
}

export function advanceNetworkInputFeedback(runtime, time) {
  const cue = cues.get(runtime);
  if (!cue) return false;
  if (time >= cue.until) return cues.delete(runtime);
  return cue.swing !== undefined;
}

export function installNetworkInputFeedback(runtime) {
  const clear = () => {
    buttonCues.get(runtime)?.cancel();
    buttonCues.delete(runtime);
    if (cues.delete(runtime) && !runtime.disposed) runtime.rules.renderer?.绘制?.();
  };
  const clearFloorRequest = (matches) => {
    const cue = cues.get(runtime);
    if (!cue?.caption || !matches(cue.seq)) return;
    cues.delete(runtime);
    runtime.rules.renderer?.绘制?.();
  };
  const off = [
    runtime.events?.on?.('network:submitted', ({ action }) => {
      if (action.type !== 'move' && action.type !== 'switchPage' && action.rest !== true)
        showNetworkInputFeedback(runtime, action);
    }),
    runtime.events?.on?.('network:incoming', ({ event, args: [packet] }) => {
      if (event === 'actionRejected' || (event === 'actionAck' && packet.deferred !== true))
        clearFloorRequest((seq) => seq === packet.seq);
    }),
    runtime.events?.on?.('protocol:state', ({ ackSeq }) => clearFloorRequest((seq) => seq <= ackSeq)),
    ...['protocol:reset', 'protocol:cancelled', 'protocol:snapshot', 'session:disconnected'].map((event) =>
      runtime.events?.on?.(event, clear),
    ),
  ];
  runtime.onDispose?.(() => {
    clear();
    for (const stop of off) stop?.();
  });
}
