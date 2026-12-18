import { getLocalActor } from './actor-directory.js';
import { getItemOwner } from '../features/items/ownership.js';
import { createNetworkWishingWellDialog } from '../ui/items/network-wishing-well.js';
import { createNetworkItemInteractionController } from './network-item-interaction-receipt.js';

const controller = createNetworkItemInteractionController({
  type: 'wishingWell',
  render: createNetworkWishingWellDialog,
  createContext: createWishContext,
  sameReceipt: (previous, next) =>
    ['type', 'sessionId', 'id', 'floor', 'x', 'y'].every((key) => previous[key] === next[key]) &&
    previous.items.length === next.items.length &&
    previous.items.every((item, index) => item.itemId === next.items[index].itemId),
  createAction: (receipt, accept) => {
    if (typeof accept !== 'boolean') return null;
    return accept
      ? { type: 'wishingWellTradeAction', sessionId: receipt.sessionId }
      : {
          type: 'confirmAction',
          action: 'wishingWell',
          data: Object.freeze({ sessionId: receipt.sessionId, accept: false }),
        };
  },
});

export function requestNetworkWish(runtime, actor) {
  if (!runtime.state.network?.联机模式) return null;
  if (controller.disposed(runtime) || runtime.session?.ready === false) return false;
  if (!runtime.session?.protocol?.enabled) return null;
  if (actor !== getLocalActor(runtime)) return false;
  return runtime.session.send('playerAction', { type: 'interact' }) !== false;
}

export function cancelNetworkWish(runtime) {
  controller.cancel(runtime);
}

export function refreshNetworkWish(runtime) {
  return controller.refresh(runtime);
}

export function hideNetworkWish(runtime) {
  return controller.hide(runtime);
}

function createWishContext(runtime) {
  const actor = getLocalActor(runtime),
    directory = runtime.players,
    world = runtime.state.world,
    types = runtime.types,
    session = runtime.session,
    protocol = session.protocol,
    origin = { ...actor.position };
  const Well = types.许愿井,
    Weapon = types.武器类,
    Armor = types.防御装备类;
  if (!directory || typeof Well !== 'function' || typeof Weapon !== 'function' || typeof Armor !== 'function')
    return null;
  const prototype = Well.prototype,
    interact = prototype.尝试互动,
    execute = prototype.执行许愿;
  if (typeof interact !== 'function' || typeof execute !== 'function') return null;
  const same = () => {
    try {
      return (
        runtime.players === directory &&
        directory.local === actor &&
        getLocalActor(runtime) === actor &&
        runtime.state.world === world &&
        runtime.types === types &&
        types.许愿井 === Well &&
        types.武器类 === Weapon &&
        types.防御装备类 === Armor &&
        runtime.session === session &&
        session.protocol === protocol &&
        protocol.enabled &&
        runtime.state.network?.联机模式
      );
    } catch {
      return false;
    }
  };
  const wellAt = (receipt) => world.地牢[receipt.y]?.[receipt.x]?.关联物品;
  const eligible = (receipt) => {
    const items = new Map(),
      equipped = new Set(actor.equipment.values());
    for (const item of actor.inventory.values()) items.set(String(item.唯一标识), item);
    return receipt.items.every((entry) => {
      const item = items.get(entry.itemId);
      return (
        item &&
        (getItemOwner(item) == null || getItemOwner(item) === actor) &&
        !item.已装备 &&
        !item.是否隐藏 &&
        !equipped.has(item) &&
        (item instanceof Weapon || item instanceof Armor)
      );
    });
  };
  const matches = (receipt) => {
    if (!same()) return false;
    const well = wellAt(receipt),
      owner = getItemOwner(well);
    return Boolean(
      well &&
        Well.prototype === prototype &&
        Object.getPrototypeOf(well) === prototype &&
        prototype.尝试互动 === interact &&
        prototype.执行许愿 === execute &&
        well.尝试互动 === interact &&
        well.执行许愿 === execute &&
        String(well.唯一标识) === receipt.id &&
        well.x === receipt.x &&
        well.y === receipt.y &&
        (owner == null || owner === actor) &&
        well.自定义数据 instanceof Map &&
        !well.自定义数据.get('已使用') &&
        world.当前层数 === receipt.floor &&
        actor.attributes.当前生命值 > 0 &&
        actor.attributes.允许移动 > 0 &&
        actor.position.x === origin.x &&
        actor.position.y === origin.y &&
        Math.abs(origin.x - receipt.x) + Math.abs(origin.y - receipt.y) <= 1 &&
        eligible(receipt),
    );
  };
  return {
    matches,
    bind(receipt) {
      const dungeon = world.地牢,
        row = dungeon?.[receipt.y],
        cell = row?.[receipt.x],
        well = cell?.关联物品,
        id = well?.唯一标识,
        itemData = well?.自定义数据,
        owner = getItemOwner(well),
        keys = ['position', 'attributes', 'inventory', 'equipment'],
        roots = keys.map((key) => actor[key]);
      const offered = new Map([...actor.inventory.values()].map((item) => [String(item.唯一标识), item]));
      const offerings = receipt.items.map((entry) => {
        const item = offered.get(entry.itemId);
        return { item, id: item?.唯一标识, data: item?.自定义数据, owner: getItemOwner(item) };
      });
      return () =>
        matches(receipt) &&
        world.地牢 === dungeon &&
        dungeon?.[receipt.y] === row &&
        row?.[receipt.x] === cell &&
        cell?.关联物品 === well &&
        well?.唯一标识 === id &&
        well?.自定义数据 === itemData &&
        getItemOwner(well) === owner &&
        keys.every((key, index) => actor[key] === roots[index]) &&
        offerings.every(
          (offering) =>
            actor.inventory.get(offering.id) === offering.item &&
            offering.item?.唯一标识 === offering.id &&
            offering.item?.自定义数据 === offering.data &&
            getItemOwner(offering.item) === offering.owner,
        );
    },
  };
}

export function openNetworkWish(runtime, input, render = createNetworkWishingWellDialog) {
  return controller.open(runtime, input, render);
}
