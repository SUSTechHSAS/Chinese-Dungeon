/**
 * Shape checks for server → client messages. A message that does not match is rejected before it
 * reaches game state: v1535 applied whatever arrived, so e.g. a floorSwitch without 玩家 set the
 * player position to undefined and every later frame and load failed. Only fields a handler
 * dereferences unconditionally are required; optional fields must have the right type if present.
 */
import { STATE_EVENTS, validateStateMessage } from './state-messages.js';
import { isTradeMessage } from './trade-state.js';
import { isTeamRecoveryType, isTeamRecoveryView } from './team-recovery-state.js';
import { isPetManagementMessage } from './pet-management-state.js';
import { ITEM_INTERACTION_TYPES, isItemInteractionView } from './item-interaction-state.js';
import { isSessionError } from './session-errors.js';
import { isSessionProgress } from './session-progress.js';
import { isCharacterCreationRequest } from './character-creation.js';
import { isTimedMonsterReferenceList } from '../persistence/timed-monsters.js';

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isPoint = (value) => isObject(value) && Number.isFinite(value.x) && Number.isFinite(value.y);
const isCounter = (value) => Number.isSafeInteger(value) && value >= 0;
const optionalArray = (value) => value === undefined || value === null || Array.isArray(value);
const optionalArrayOf = (value, item) => optionalArray(value) && (value ?? []).every(item);
export const SESSION_RESUME_CAPABILITY = 'session-resume-v1';
const welcomeFields = ['protocol', 'resumeToken', 'playerId', 'lastSeq', 'resumed', 'graceMs'];

function validTeamRecoveryMessage(data) {
  try {
    if (!isObject(data)) return false;
    const prototype = Object.getPrototypeOf(data);
    if (prototype !== Object.prototype && prototype !== null) return false;
    const view = Object.create(null);
    for (const key of Reflect.ownKeys(data)) {
      const descriptor = Object.getOwnPropertyDescriptor(data, key);
      if (!descriptor || !Object.hasOwn(descriptor, 'value') || !descriptor.enumerable) return false;
      if (key === 'protocol') {
        if (descriptor.value !== 2) return false;
      } else if (key === 'rev' || key === 'ackSeq') {
        if (!isCounter(descriptor.value)) return false;
      } else Object.defineProperty(view, key, descriptor);
    }
    return isTeamRecoveryView(view);
  } catch {
    return false;
  }
}

/** Control data, never a world revision or acknowledgement envelope. */
function validSessionWelcome(data) {
  if (!isObject(data)) return false;
  const keys = Reflect.ownKeys(data);
  const fields = [
    ...welcomeFields,
    ...(Object.hasOwn(data, 'identityMode') ? ['identityMode'] : []),
    ...(Object.hasOwn(data, 'worldId') ? ['worldId'] : []),
  ];
  if (
    keys.length !== fields.length ||
    !keys.every((key) => fields.includes(key)) ||
    !fields.every((key) => {
      const descriptor = Object.getOwnPropertyDescriptor(data, key);
      return descriptor && Object.hasOwn(descriptor, 'value');
    })
  )
    return false;
  return (
    data.protocol === 2 &&
    (data.worldId === undefined ||
      (typeof data.worldId === 'string' && /^[a-zA-Z0-9-]{1,64}$/.test(data.worldId))) &&
    (!Object.hasOwn(data, 'identityMode') || data.identityMode === 'name') &&
    typeof data.resumeToken === 'string' &&
    /^[A-Za-z0-9_-]{43}$/.test(data.resumeToken) &&
    (data.playerId === null ||
      (typeof data.playerId === 'string' && data.playerId.length > 0 && data.playerId.length <= 256)) &&
    isCounter(data.lastSeq) &&
    typeof data.resumed === 'boolean' &&
    Number.isSafeInteger(data.graceMs) &&
    data.graceMs >= 1 &&
    data.graceMs <= 2147483647
  );
}

const schemas = {
  characterCreation: isCharacterCreationRequest,
  sessionProgress: isSessionProgress,
  resyncRequired: (data) =>
    isObject(data) &&
    data.protocol === 2 &&
    typeof data.reason === 'string' &&
    data.reason.length > 0 &&
    data.reason.length <= 80,
  serverCapabilities: (data) =>
    isObject(data) &&
    data.protocol === 2 &&
    Array.isArray(data.capabilities) &&
    data.capabilities.length <= 32 &&
    data.capabilities.every((name) => typeof name === 'string' && name.length <= 80),
  initGame: (data) => isObject(data) && isObject(data.地图数据) && isPoint(data.玩家),
  floorSwitch: (data) =>
    isObject(data) && Number.isInteger(data.层数) && isObject(data.地图数据) && isPoint(data.玩家),
  forceClientFloorSwitch: (data) => isObject(data) && Number.isInteger(data.层数),
  worldUpdate: (data) =>
    isObject(data) &&
    Array.isArray(data.脏单元格) &&
    data.脏单元格.every((entry) => isPoint(entry) && isObject(entry.单元格)) &&
    Array.isArray(data.活跃怪物) &&
    Array.isArray(data.计时器物品) &&
    isTimedMonsterReferenceList(data.计时怪物引用, data.活跃怪物, data.计时器物品.length) &&
    optionalArrayOf(data.在线玩家, (entry) => isObject(entry) && entry.id != null) &&
    optionalArrayOf(data.怪物移动事件, (entry) => isObject(entry) && isPoint(entry.终点)) &&
    optionalArrayOf(data.格子特效事件, (entry) => isObject(entry) && Array.isArray(entry.路径)) &&
    optionalArrayOf(data.爆炸特效事件, (entry) => isObject(entry) && Array.isArray(entry.爆炸点列表)) &&
    optionalArray(data.活跃宠物) &&
    optionalArrayOf(data.宠物移动事件, (entry) => isObject(entry) && Number.isInteger(entry.索引)),
  selfUpdate: (data) =>
    isObject(data) &&
    (data.位置 === undefined || data.位置 === null || isPoint(data.位置)) &&
    (data.属性 === undefined || data.属性 === null || isObject(data.属性)) &&
    optionalArray(data.背包) &&
    optionalArray(data.装备) &&
    optionalArray(data.状态效果) &&
    (data.融合区 === undefined ||
      data.融合区 === null ||
      (isObject(data.融合区) && Array.isArray(data.融合区.物品))),
  playerMoved: (data) =>
    isObject(data) && data.id != null && Number.isFinite(data.x) && Number.isFinite(data.y),
  gridEffect: (data) => isObject(data) && Array.isArray(data.路径),
  startPlacement: (data) => isObject(data) && data.id != null,
  openConfirm: (data) => isObject(data),
  openUI: (data) =>
    isObject(data) &&
    typeof data.type === 'string' &&
    (data.type !== 'pet' || isPetManagementMessage(data)) &&
    (data.protocol !== 2 || !ITEM_INTERACTION_TYPES.includes(data.type) || isItemInteractionView(data)) &&
    (!isTeamRecoveryType(data.type) || validTeamRecoveryMessage(data)),
  notification: (data) =>
    isObject(data) &&
    (data.force === undefined || typeof data.force === 'boolean') &&
    (data.duration === undefined ||
      (Number.isFinite(data.duration) && data.duration >= 0 && data.duration <= 300000)),
  logging: (data) => isObject(data),
  gameover: (data) => data === undefined || data === null || isObject(data),
  actionAck: (data) =>
    isObject(data) &&
    isCounter(data.seq) &&
    data.seq > 0 &&
    (data.deferred === undefined || (data.deferred === true && isCounter(data.rev))) &&
    (data.footsteps === undefined || (isCounter(data.footsteps) && data.footsteps <= 512)),
  actionRejected: (data) =>
    isObject(data) &&
    isCounter(data.seq) &&
    data.seq > 0 &&
    typeof data.code === 'string' &&
    (data.message === undefined || typeof data.message === 'string'),
  // Protocol v2 party messages.
  ping: (data) => isPoint(data),
  emote: (data) => isObject(data) && typeof data.emote === 'string',
  tradeRequest: (data) =>
    data?.type === 'trade'
      ? isTradeMessage(data)
      : isObject(data) && data.offerId != null && optionalArray(data.物品),
  chat: (data) => isObject(data) && typeof data.text === 'string',
  requestHostFloor: (data) => data === undefined || data === null || isObject(data),
  roster: (data) =>
    isObject(data) &&
    Array.isArray(data.在线玩家) &&
    data.在线玩家.every((entry) => isObject(entry) && entry.id != null),
};

/** Returns null for an acceptable message, otherwise a short reason. */
export function validateServerMessage(event, data, stateValidation) {
  if (event === 'sessionError') return isSessionError(data) ? null : 'malformed sessionError message';
  if (event === 'sessionWelcome')
    return validSessionWelcome(data) ? null : 'malformed sessionWelcome message';
  if (STATE_EVENTS.has(event)) return validateStateMessage(event, data, stateValidation);
  if (event === 'openUI' && isObject(data)) {
    try {
      const descriptor = Object.getOwnPropertyDescriptor(data, 'type');
      if (descriptor && !Object.hasOwn(descriptor, 'value')) return 'malformed openUI message';
      if (descriptor?.value === 'pet')
        return isPetManagementMessage(data) ? null : 'malformed openUI message';
      if (isTeamRecoveryType(descriptor?.value))
        return validTeamRecoveryMessage(data) ? null : 'malformed openUI message';
      if (ITEM_INTERACTION_TYPES.includes(descriptor?.value)) {
        for (const key of ['protocol', 'rev', 'ackSeq']) {
          const metadata = Object.getOwnPropertyDescriptor(data, key);
          if (metadata && !Object.hasOwn(metadata, 'value')) return 'malformed openUI message';
        }
        if (Object.getOwnPropertyDescriptor(data, 'protocol')?.value === 2)
          return isItemInteractionView(data) ? null : 'malformed openUI message';
      }
    } catch {
      return 'malformed openUI message';
    }
  }
  if (isObject(data)) {
    for (const key of ['rev', 'ackSeq'])
      if (data[key] !== undefined && data[key] !== null && !isCounter(data[key]))
        return `malformed ${event} ${key}`;
    if (data.protocol !== undefined && (!isCounter(data.protocol) || data.protocol < 1))
      return `malformed ${event} protocol`;
  }
  const schema = schemas[event === 'resync' ? 'floorSwitch' : event];
  if (!schema) return null;
  return schema(data) ? null : `malformed ${event} message`;
}
