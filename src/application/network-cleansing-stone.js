import { getLocalActor } from './actor-directory.js';
import { createCleansingStoneDialog } from '../ui/items/cleansing-stone-dialog.js';
import { createNetworkItemInteractionController } from './network-item-interaction-receipt.js';

const mapGet = Map.prototype.get;
const viewKeys = ['type', 'sessionId', 'id', 'floor', 'x', 'y', 'title', 'message'];

function unusedNativeData(data) {
  if (!(data instanceof Map) || Object.getPrototypeOf(data) !== Map.prototype || data.get !== mapGet)
    return false;
  try {
    return mapGet.call(data, '已使用') === false;
  } catch {
    return false;
  }
}

function createConsentContext(runtime, firstReceipt) {
  const actor = getLocalActor(runtime),
    directory = runtime.players,
    world = runtime.state.world,
    types = runtime.types,
    NativeType = types.洗身砚;
  const origin = Object.freeze({ x: actor.position.x, y: actor.position.y });
  const itemAt = (receipt) => world?.地牢?.[receipt.y]?.[receipt.x]?.关联物品;
  const same = () =>
    getLocalActor(runtime) === actor &&
    runtime.players === directory &&
    runtime.state.world === world &&
    runtime.types === types;
  const matchesItem = (receipt, item) =>
    same() &&
    item &&
    typeof NativeType === 'function' &&
    types.洗身砚 === NativeType &&
    Object.getPrototypeOf(item) === NativeType.prototype &&
    item.尝试互动 === NativeType.prototype.尝试互动 &&
    item.使用 === NativeType.prototype.使用 &&
    item.唯一标识 != null &&
    String(item.唯一标识) === receipt.id &&
    item.x === receipt.x &&
    item.y === receipt.y &&
    unusedNativeData(item.自定义数据) &&
    item.能否拾起 === false &&
    item.是否正常物品 === false &&
    world.当前层数 === receipt.floor &&
    actor.attributes.当前生命值 > 0 &&
    actor.attributes.允许移动 > 0 &&
    Number.isSafeInteger(origin.x) &&
    origin.x >= 0 &&
    Number.isSafeInteger(origin.y) &&
    origin.y >= 0 &&
    Boolean(world.地牢?.[origin.y]?.[origin.x]) &&
    actor.position.x === origin.x &&
    actor.position.y === origin.y &&
    Math.abs(origin.x - receipt.x) + Math.abs(origin.y - receipt.y) <= 1;
  const matches = (receipt) => matchesItem(receipt, itemAt(receipt));
  try {
    if (!matches(firstReceipt)) return null;
  } catch {
    return null;
  }
  return Object.freeze({
    matches,
    bind(receipt) {
      try {
        if (!matches(receipt)) return null;
        const dungeon = world.地牢,
          row = dungeon?.[receipt.y],
          cell = row?.[receipt.x],
          item = cell?.关联物品,
          id = item.唯一标识,
          itemData = item.自定义数据,
          position = actor.position,
          attributes = actor.attributes,
          inventory = actor.inventory,
          equipment = actor.equipment,
          statuses = actor.statuses,
          permanentBuffs = actor.permanentBuffs;
        // A new binding never overwrites the references captured by an older submit closure.
        return () =>
          same() &&
          world.地牢 === dungeon &&
          dungeon?.[receipt.y] === row &&
          row?.[receipt.x] === cell &&
          cell?.关联物品 === item &&
          item.唯一标识 === id &&
          item.自定义数据 === itemData &&
          actor.position === position &&
          actor.attributes === attributes &&
          actor.inventory === inventory &&
          actor.equipment === equipment &&
          actor.statuses === statuses &&
          actor.permanentBuffs === permanentBuffs &&
          matchesItem(receipt, item);
      } catch {
        return null;
      }
    },
  });
}

const controller = createNetworkItemInteractionController({
  type: 'cleansingStone',
  render: createCleansingStoneDialog,
  createContext: createConsentContext,
  sameReceipt: (previous, current) => viewKeys.every((key) => Object.is(previous[key], current[key])),
});

/** F requests native consent; it never executes a local permanent effect or payment. */
export function requestNetworkCleansingStone(runtime, actor) {
  if (!runtime.state.network?.联机模式) return null;
  if (controller.disposed(runtime) || runtime.session?.ready === false) return false;
  if (!runtime.session?.protocol?.enabled) return null;
  if (actor !== getLocalActor(runtime) || !(actor.attributes.当前生命值 > 0)) return false;
  return runtime.session.send('playerAction', { type: 'interact' }) !== false;
}

export function cancelNetworkCleansingStone(runtime) {
  return controller.cancel(runtime);
}

export function hideNetworkCleansingStone(runtime) {
  return controller.hide(runtime);
}

export function refreshNetworkCleansingStone(runtime) {
  return controller.refresh(runtime);
}

export function openNetworkCleansingStone(runtime, input, render = createCleansingStoneDialog) {
  return controller.open(runtime, input, render);
}
