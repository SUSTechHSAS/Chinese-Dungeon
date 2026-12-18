import { getLocalActor } from './actor-directory.js';
import { isPlayerContext } from '../features/player/context.js';
import { createAltarDialog } from '../ui/items/altar-dialog.js';
import { getItemOwner } from '../features/items/ownership.js';
import { createNetworkItemInteractionController } from './network-item-interaction-receipt.js';

const mapGet = Map.prototype.get;
const nativeNames = ['祭坛类', '物品祭坛', '耐久祭坛', '背包扩容祭坛'];
const methodKeys = ['尝试互动', '当被攻击', '激活', '给予奖励'];
const privateFields = ['inventoryCapacity', 'equipmentCapacity', 'equipmentPage', 'equipmentPageSize'];
const paidConditions = new Set(['献祭生命', '物品献祭', '能量灌注']);

const controller = createNetworkItemInteractionController({
  type: 'altar',
  render: createAltarDialog,
  createContext: createAltarContext,
  sameReceipt: (previous, next) =>
    ['type', 'sessionId', 'id', 'floor', 'x', 'y', 'condition'].every((key) => previous[key] === next[key]),
});

/** Request the existing interaction only; payment, selection and rewards stay on the host. */
export function requestNetworkAltar(runtime, actor) {
  if (!runtime.state.network?.联机模式) return null;
  if (controller.disposed(runtime) || runtime.session?.ready === false) return false;
  if (!runtime.session?.protocol?.enabled) return null;
  if (!isPlayerContext(actor) || !runtime.players) return false;
  try {
    if (
      runtime.players.local !== actor ||
      actor !== getLocalActor(runtime) ||
      !(actor.attributes.当前生命值 > 0)
    )
      return false;
  } catch {
    return false;
  }
  return runtime.session.send('playerAction', { type: 'interact' }) !== false;
}

export function cancelNetworkAltar(runtime) {
  controller.cancel(runtime);
}

export function refreshNetworkAltar(runtime) {
  return controller.refresh(runtime);
}

export function hideNetworkAltar(runtime) {
  return controller.hide(runtime);
}

function unusedNativeData(data, condition) {
  if (!(data instanceof Map) || Object.getPrototypeOf(data) !== Map.prototype || data.get !== mapGet)
    return false;
  try {
    return mapGet.call(data, '已激活') === false && mapGet.call(data, '激活条件') === condition;
  } catch {
    return false;
  }
}

function createAltarContext(runtime, firstReceipt) {
  const directory = runtime.players;
  if (!directory) return null;
  let actor;
  try {
    actor = directory.local;
    if (!isPlayerContext(actor) || getLocalActor(runtime) !== actor) return null;
  } catch {
    return null;
  }
  const world = runtime.state.world,
    session = runtime.session,
    protocol = session.protocol,
    types = runtime.types,
    origin = { x: actor.position.x, y: actor.position.y };
  const altarAt = (receipt) => world?.地牢?.[receipt.y]?.[receipt.x]?.关联物品;
  const initial = altarAt(firstReceipt);
  const nativeName = nativeNames.find(
    (name) =>
      typeof types[name] === 'function' &&
      initial &&
      Object.getPrototypeOf(initial) === types[name].prototype,
  );
  if (!nativeName) return null;
  const Altar = types[nativeName],
    prototype = Altar.prototype;
  const methods = Object.freeze(Object.fromEntries(methodKeys.map((key) => [key, prototype[key]])));
  const same = () => {
    try {
      return (
        runtime.players === directory &&
        directory.local === actor &&
        getLocalActor(runtime) === actor &&
        runtime.state.world === world &&
        runtime.types === types &&
        runtime.session === session &&
        session.protocol === protocol &&
        protocol.enabled &&
        runtime.state.network?.联机模式
      );
    } catch {
      return false;
    }
  };
  const matches = (receipt) => {
    if (!same()) return false;
    const altar = altarAt(receipt),
      owner = getItemOwner(altar);
    return Boolean(
      altar &&
        paidConditions.has(receipt.condition) &&
        types[nativeName] === Altar &&
        Altar.prototype === prototype &&
        Object.getPrototypeOf(altar) === prototype &&
        methodKeys.every(
          (key) =>
            typeof methods[key] === 'function' &&
            prototype[key] === methods[key] &&
            altar[key] === methods[key],
        ) &&
        typeof altar.唯一标识 === 'symbol' &&
        String(altar.唯一标识) === receipt.id &&
        altar.x === receipt.x &&
        altar.y === receipt.y &&
        (owner == null || owner === actor) &&
        unusedNativeData(altar.自定义数据, receipt.condition) &&
        altar.类型 === '祭坛' &&
        altar.能否拾起 === false &&
        altar.是否正常物品 === false &&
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
        Math.abs(origin.x - receipt.x) + Math.abs(origin.y - receipt.y) <= 1,
    );
  };
  return {
    matches,
    bind(receipt) {
      const dungeon = world.地牢,
        row = dungeon?.[receipt.y],
        cell = row?.[receipt.x],
        altar = cell?.关联物品,
        id = altar?.唯一标识,
        itemData = altar?.自定义数据,
        owner = getItemOwner(altar),
        keys = [
          'position',
          'attributes',
          'inventory',
          'equipment',
          'statuses',
          'initialAttributes',
          'permanentBuffs',
        ],
        roots = keys.map((key) => actor[key]),
        privateValues = privateFields.map((field) => actor[field]);
      return () =>
        matches(receipt) &&
        world.地牢 === dungeon &&
        dungeon?.[receipt.y] === row &&
        row?.[receipt.x] === cell &&
        cell?.关联物品 === altar &&
        altar?.唯一标识 === id &&
        altar?.自定义数据 === itemData &&
        getItemOwner(altar) === owner &&
        keys.every((key, index) => actor[key] === roots[index]) &&
        privateFields.every((field, index) => Object.is(actor[field], privateValues[index]));
    },
  };
}

export function openNetworkAltar(runtime, input, render = createAltarDialog) {
  return controller.open(runtime, input, render);
}
