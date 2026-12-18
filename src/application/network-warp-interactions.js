import { getLocalActor } from './actor-directory.js';
import { createNetworkWarpDialog } from '../ui/items/network-warp-dialog.js';
import { createNetworkItemInteractionController } from './network-item-interaction-receipt.js';

const targetShape = (target) =>
  target && typeof target === 'object'
    ? ['id', '类型', 'x', 'y', 'w', 'h'].map((key) => target[key])
    : target;
const sameTarget = (left, right) =>
  Array.isArray(left)
    ? Array.isArray(right) &&
      left.length === right.length &&
      left.every((value, index) => Object.is(value, right[index]))
    : Object.is(left, right);

function createWarpContext(runtime, firstReceipt) {
  const actor = getLocalActor(runtime),
    world = runtime.state.world,
    floor = world.当前层数;
  const portalAt = (receipt) => world.地牢?.[receipt.y]?.[receipt.x]?.关联物品;
  const firstPortal = portalAt(firstReceipt);
  if (
    !firstPortal ||
    Object.getPrototypeOf(firstPortal) !== runtime.types.折跃门?.prototype ||
    String(firstPortal.唯一标识) !== firstReceipt.id ||
    firstReceipt.floor !== floor ||
    actor.position.x !== firstReceipt.x ||
    actor.position.y !== firstReceipt.y
  )
    return null;
  let originalTarget;
  try {
    const shape = targetShape(firstPortal.自定义数据.get('目标房间'));
    originalTarget = Array.isArray(shape) ? Object.freeze(shape) : shape;
  } catch {
    return null;
  }
  const same = () =>
    getLocalActor(runtime) === actor && runtime.state.world === world && world.当前层数 === floor;
  const matches = (receipt) => {
    const portal = portalAt(receipt);
    return (
      same() &&
      portal &&
      Object.getPrototypeOf(portal) === runtime.types.折跃门?.prototype &&
      String(portal.唯一标识) === receipt.id &&
      receipt.floor === floor &&
      actor.position.x === receipt.x &&
      actor.position.y === receipt.y &&
      actor.attributes.当前生命值 > 0 &&
      actor.attributes.允许移动 > 0 &&
      sameTarget(originalTarget, targetShape(portal.自定义数据.get('目标房间')))
    );
  };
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
          portal = portalAt(receipt),
          position = actor.position,
          attributes = actor.attributes,
          Portal = runtime.types.折跃门,
          id = portal.唯一标识,
          itemData = portal.自定义数据,
          target = itemData.get('目标房间');
        // Each committed graph gets new immutable references. The original destination quote
        // stays in this context; neither a refresh nor an old callback can accept a new target.
        return () =>
          same() &&
          world.地牢 === dungeon &&
          actor.position === position &&
          actor.attributes === attributes &&
          runtime.types.折跃门 === Portal &&
          dungeon[receipt.y]?.[receipt.x]?.关联物品 === portal &&
          portal.唯一标识 === id &&
          portal.自定义数据 === itemData &&
          itemData.get('目标房间') === target &&
          matches(receipt);
      } catch {
        return null;
      }
    },
  });
}

const controller = createNetworkItemInteractionController({
  type: 'warpGate',
  render: createNetworkWarpDialog,
  createContext: createWarpContext,
});

export function cancelNetworkWarpDialog(runtime) {
  return controller.cancel(runtime);
}

/** A full snapshot hides display callbacks, not the host's still-owned receipt. */
export function hideNetworkWarpDialog(runtime) {
  return controller.hide(runtime);
}

/** Only committed authoritative state can bind a new native display graph. */
export function refreshNetworkWarpDialog(runtime) {
  return controller.refresh(runtime);
}

export function openNetworkWarpDialog(runtime, input, render = createNetworkWarpDialog) {
  return controller.open(runtime, input, render);
}
