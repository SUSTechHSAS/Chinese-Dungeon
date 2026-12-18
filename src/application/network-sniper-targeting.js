import { getItemOwner } from '../features/items/ownership.js';
import { projectVisibleSniperTarget } from '../ui/items/sniper-targeting.js';
import { markTargetHandler } from '../ui/items/target-indicator.js';
import { getLocalActor } from './actor-directory.js';
import { displayedEquipmentPage } from './network-equipment-page.js';

const active = new WeakMap();
const watched = new WeakSet();

export function isNetworkSniperItem(runtime, item) {
  const Type = runtime.types?.狙击金币枪;
  return typeof Type === 'function' && Object.getPrototypeOf(item) === Type.prototype;
}

export function isNetworkTranslocationItem(runtime, item) {
  const Type = runtime.types?.易位卷轴;
  return typeof Type === 'function' && Object.getPrototypeOf(item) === Type.prototype;
}

function notify(runtime, message, severity = '信息') {
  runtime.rules.notifications.显示通知.call(void 0, message, severity);
}

export function cancelNetworkSniperAim(runtime) {
  const record = active.get(runtime);
  if (!record) return;
  active.delete(runtime);
  if (record.actor.itemTargetHandler === record.click) record.actor.itemTargetHandler = null;
}

function watchLifetime(runtime) {
  if (watched.has(runtime)) return;
  watched.add(runtime);
  const off = ['protocol:reset', 'protocol:snapshot'].map((event) =>
    runtime.events?.on?.(event, () => cancelNetworkSniperAim(runtime)),
  );
  off.push(
    runtime.events?.on?.('protocol:state', ({ event, snapshot } = {}) => {
      if (snapshot || event === 'stateSnapshot') cancelNetworkSniperAim(runtime);
      else if (event === 'stateUpdate') refreshNetworkItemAim(runtime);
    }),
  );
  runtime.onDispose?.(() => {
    cancelNetworkSniperAim(runtime);
    for (const remove of off) if (typeof remove === 'function') remove();
    watched.delete(runtime);
  });
}

/** V2 selection is presentation only. The single complete useSniper intent is sent on click;
 * no local native use, target query, wallet, cooldown or durability calculation runs here.
 */
export function beginNetworkSniperAim(runtime, actor, item) {
  return beginNetworkItemAim(runtime, actor, item, false);
}

export function beginNetworkTranslocationAim(runtime, actor, item) {
  return beginNetworkItemAim(runtime, actor, item, true);
}

function beginNetworkItemAim(runtime, actor, item, translocation) {
  if (
    actor !== getLocalActor(runtime) ||
    !(translocation ? isNetworkTranslocationItem(runtime, item) : isNetworkSniperItem(runtime, item))
  )
    return false;
  if (translocation && item.自定义数据.get('静默回合') > 0) return false;
  if (actor.itemTargetHandler) {
    cancelNetworkSniperAim(runtime);
    actor.itemTargetHandler = null;
    notify(runtime, translocation ? '取消了易位目标选择。' : '取消了狙击模式。');
    return true;
  }
  const id = item.唯一标识;
  if (typeof id !== 'symbol' && typeof id !== 'string') return false;
  const record = {
    actor,
    translocation,
    id,
    owner: getItemOwner(item),
    Type: translocation ? runtime.types.易位卷轴 : runtime.types.狙击金币枪,
    session: runtime.session,
    protocol: runtime.session.protocol,
    world: runtime.state.world,
    floor: runtime.state.world.当前层数,
    slot: item.装备槽位,
    page: displayedEquipmentPage(runtime, actor),
    equipped: actor.equipment.get(item.装备槽位) === item,
    click: null,
    binding: null,
    dispatching: false,
    refreshRequested: false,
  };
  watchLifetime(runtime);
  active.set(runtime, record);
  if (!refreshNetworkItemAim(runtime)) return false;
  try {
    notify(
      runtime,
      translocation ? '请在地图上点击要交换位置的目标。' : '狙击模式开启：请点击一个目标怪物。',
    );
  } catch (error) {
    if (active.get(runtime) === record) cancelNetworkSniperAim(runtime);
    throw error;
  }
  return true;
}

/** Stable selection authority survives ordinary commits, not a different actor/item/slot/page,
 * logical floor, owner or session. Native methods, payment and target rules are never called. */
function currentAimItem(runtime, record) {
  const { actor, session, protocol } = record;
  if (
    active.get(runtime) !== record ||
    actor !== getLocalActor(runtime) ||
    (record.click !== null && actor.itemTargetHandler !== record.click) ||
    !runtime.state.network.联机模式 ||
    runtime.session !== session ||
    session.protocol !== protocol ||
    !protocol.enabled ||
    session.ready === false ||
    runtime.state.world !== record.world ||
    record.world.当前层数 !== record.floor ||
    !(actor.attributes.当前生命值 > 0)
  )
    return null;
  const item = actor.inventory.get(record.id);
  if (
    !item ||
    item.唯一标识 !== record.id ||
    Object.getPrototypeOf(item) !== record.Type.prototype ||
    !(record.translocation
      ? isNetworkTranslocationItem(runtime, item)
      : isNetworkSniperItem(runtime, item)) ||
    getItemOwner(item) !== record.owner ||
    (record.owner != null && record.owner !== actor) ||
    item.装备槽位 !== record.slot ||
    !(item.堆叠数量 > 0) ||
    (record.translocation && item.自定义数据.get('静默回合') > 0) ||
    (record.equipped &&
      (displayedEquipmentPage(runtime, actor) !== record.page || actor.equipment.get(record.slot) !== item))
  )
    return null;
  return item;
}

function refreshNetworkItemAim(runtime) {
  const record = active.get(runtime);
  if (!record) return false;
  // A reentrant commit during send cannot arm a second shot. A refused send can rebind after its
  // original stack unwinds; a submitted shot still ends selection exactly as before.
  if (record.dispatching) {
    record.refreshRequested = true;
    return true;
  }
  const item = currentAimItem(runtime, record);
  if (!item) {
    cancelNetworkSniperAim(runtime);
    return false;
  }
  return bindNetworkItemAim(runtime, record, item);
}

function bindNetworkItemAim(runtime, record, item) {
  const { actor, translocation, session, protocol } = record;
  const world = runtime.state.world,
    dungeon = world.地牢;
  const inventory = actor.inventory,
    attributes = actor.attributes,
    data = item.自定义数据;
  const id = item.唯一标识,
    owner = getItemOwner(item),
    slot = item.装备槽位;
  const equipment = actor.equipment,
    page = displayedEquipmentPage(runtime, actor);
  const equipped = equipment.get(slot) === item;
  const view = {
    get canvas() {
      return runtime.view.canvas;
    },
    get cameraX() {
      return runtime.state.render.当前相机X ?? runtime.state.render.视口偏移X;
    },
    get cameraY() {
      return runtime.state.render.当前相机Y ?? runtime.state.render.视口偏移Y;
    },
    get cellSize() {
      return runtime.state.game.单元格大小;
    },
  };
  const binding = { click: null };
  const current = () =>
    active.get(runtime) === record &&
    record.binding === binding &&
    record.click === binding.click &&
    actor.itemTargetHandler === binding.click &&
    actor === getLocalActor(runtime) &&
    runtime.state.network.联机模式 &&
    runtime.session === session &&
    session.protocol === protocol &&
    protocol.enabled &&
    session.ready !== false &&
    runtime.state.world === world &&
    world.地牢 === dungeon &&
    world.当前层数 === record.floor &&
    actor.inventory === inventory &&
    inventory.get(id) === item &&
    item.唯一标识 === id &&
    item.自定义数据 === data &&
    actor.attributes === attributes &&
    attributes.当前生命值 > 0 &&
    getItemOwner(item) === owner &&
    (owner == null || owner === actor) &&
    Object.getPrototypeOf(item) === record.Type.prototype &&
    item.装备槽位 === slot &&
    (!equipped ||
      (actor.equipment === equipment &&
        displayedEquipmentPage(runtime, actor) === page &&
        equipment.get(slot) === item));
  const finish = () => {
    if (active.get(runtime) === record && record.binding === binding) cancelNetworkSniperAim(runtime);
  };
  binding.click = (clientX, clientY) => {
    if (active.get(runtime) !== record || record.binding !== binding || record.dispatching) return false;
    record.dispatching = true;
    try {
      if (!current()) {
        finish();
        return false;
      }
      const target = projectVisibleSniperTarget(view, clientX, clientY);
      if (!current()) {
        finish();
        return false;
      }
      const size = world.地牢大小;
      if (
        !target ||
        !Number.isSafeInteger(size) ||
        target.x < 0 ||
        target.y < 0 ||
        target.x >= size ||
        target.y >= size
      )
        return false;
      const sent =
        session.send('playerAction', {
          type: translocation ? 'useTranslocate' : 'useSniper',
          targetX: target.x,
          targetY: target.y,
          id: id.toString(),
          slot,
        }) !== false;
      // Backpressure can be retried, but a reentrant send/reset must never clear a newer selection.
      if (sent || (!current() && !record.refreshRequested)) finish();
      return sent;
    } catch (error) {
      finish();
      throw error;
    } finally {
      record.dispatching = false;
      if (active.get(runtime) === record && record.binding === binding && record.refreshRequested) {
        record.refreshRequested = false;
        refreshNetworkItemAim(runtime);
      }
    }
  };
  record.binding = binding;
  record.click = binding.click;
  actor.itemTargetHandler = markTargetHandler(binding.click, item);
  if (!current()) {
    finish();
    return false;
  }
  return true;
}
