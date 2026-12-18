import { getLocalActor } from './actor-directory.js';
import { isPlayerContext } from '../features/player/context.js';
import { getItemOwner } from '../features/items/ownership.js';
import { isChallengeStoneConfirmData } from '../features/network/item-interaction-state.js';
import { createNetworkChallengeStoneView } from '../ui/items/network-challenge-stone.js';
import { createNetworkItemInteractionController } from './network-item-interaction-receipt.js';
import { hasNativePlayerAuthority, isNativePlayerInputBlocked } from './network-player-lifecycle.js';

const mapGet = Map.prototype.get;
const phases = Object.freeze({ confirm: 0, active: 1, result: 2 });
const methodKeys = ['尝试互动', '开始生存挑战', '刷新生存挑战下一波', '发放奖励'];
const controller = createNetworkItemInteractionController({
  type: 'challengeStone',
  render: renderChallenge,
  createContext: createChallengeContext,
  sameReceipt: (previous, next) => {
    if (next.stepRevision < previous.stepRevision || phases[next.phase] < phases[previous.phase])
      return false;
    return (
      next.stepRevision !== previous.stepRevision ||
      ['phase', 'wave', 'title', 'message'].every((key) => Object.is(previous[key], next[key]))
    );
  },
  createAction: (receipt, accept) => {
    if (receipt.phase === 'active' || (receipt.phase === 'result' && accept !== true))
      throw new TypeError('This challenge phase has no gameplay confirmation');
    const data = Object.freeze({ sessionId: receipt.sessionId, stepRevision: receipt.stepRevision, accept });
    if (!isChallengeStoneConfirmData(data)) throw new TypeError('Invalid challenge-stone intention');
    return { type: 'confirmAction', action: 'challengeStone', data };
  },
});

function renderChallenge(document, receipt, submit, render = createNetworkChallengeStoneView) {
  return render(document, receipt, (accept) => {
    if (receipt.phase === 'active' || (receipt.phase === 'result' && accept !== true)) return false;
    return submit(accept);
  });
}

/** Source selection, arena generation and rewards remain Host-owned; the client requests only F. */
export function requestNetworkChallengeStone(runtime, actor = getLocalActor(runtime)) {
  if (!runtime.state.network?.联机模式) return null;
  if (runtime.disposed || controller.disposed(runtime) || runtime.session?.ready === false) return false;
  if (!hasNativePlayerAuthority(runtime)) return null;
  if (isNativePlayerInputBlocked(runtime)) return false;
  try {
    if (
      !isPlayerContext(actor) ||
      runtime.players?.local !== actor ||
      getLocalActor(runtime) !== actor ||
      !(actor.attributes.当前生命值 > 0)
    )
      return false;
  } catch {
    return false;
  }
  return runtime.session.send('playerAction', { type: 'interact' }) !== false;
}

function createChallengeContext(runtime) {
  const directory = runtime.players;
  let actor;
  try {
    actor = directory?.local;
    if (!hasNativePlayerAuthority(runtime) || !isPlayerContext(actor) || getLocalActor(runtime) !== actor)
      return null;
  } catch {
    return null;
  }
  const world = runtime.state.world,
    state = runtime.state,
    session = runtime.session;
  const protocol = session.protocol,
    types = runtime.types,
    Type = types.挑战石碑;
  if (typeof Type !== 'function') return null;
  const prototype = Type.prototype;
  const methods = Object.freeze(Object.fromEntries(methodKeys.map((key) => [key, prototype[key]])));
  const origin = { x: actor.position.x, y: actor.position.y };
  const sourceAt = (receipt) => world.地牢?.[receipt.y]?.[receipt.x]?.关联物品;
  const same = () => {
    try {
      return (
        !runtime.disposed &&
        runtime.state === state &&
        runtime.state.world === world &&
        runtime.players === directory &&
        directory.local === actor &&
        getLocalActor(runtime) === actor &&
        runtime.types === types &&
        types.挑战石碑 === Type &&
        Type.prototype === prototype &&
        runtime.session === session &&
        session.protocol === protocol &&
        hasNativePlayerAuthority(runtime)
      );
    } catch {
      return false;
    }
  };
  const matches = (receipt) => {
    if (!same()) return false;
    // Only the radius-25 ring is cleared; the distance-zero source remains.
    // Active/result is authoritative display data, not permission to rerun that
    // source or require the owner's old position/HP for a display-only receipt.
    if (receipt.phase === 'result') return true;
    if (world.当前层数 !== receipt.floor) return false;
    if (receipt.phase === 'active') return true;
    const source = sourceAt(receipt),
      data = source?.自定义数据;
    const owner = source && getItemOwner(source);
    return Boolean(
      source &&
        Object.getPrototypeOf(source) === prototype &&
        methodKeys.every(
          (key) =>
            typeof methods[key] === 'function' &&
            prototype[key] === methods[key] &&
            source[key] === methods[key],
        ) &&
        typeof source.唯一标识 === 'symbol' &&
        String(source.唯一标识) === receipt.id &&
        source.x === receipt.x &&
        source.y === receipt.y &&
        source.类型 === '地形' &&
        source.能否拾起 === false &&
        source.是否正常物品 === false &&
        (owner == null || owner === actor) &&
        data instanceof Map &&
        Object.getPrototypeOf(data) === Map.prototype &&
        data.get === mapGet &&
        mapGet.call(data, '已激活') === false &&
        actor.attributes.当前生命值 > 0 &&
        actor.position.x === origin.x &&
        actor.position.y === origin.y &&
        Math.abs(origin.x - receipt.x) + Math.abs(origin.y - receipt.y) <= 1,
    );
  };
  return {
    matches,
    bind(receipt) {
      const dungeon = world.地牢;
      if (receipt.phase !== 'confirm')
        return () => matches(receipt) && (receipt.phase === 'result' || world.地牢 === dungeon);
      const row = dungeon?.[receipt.y],
        cell = row?.[receipt.x],
        source = cell?.关联物品;
      const data = source?.自定义数据,
        id = source?.唯一标识,
        owner = source && getItemOwner(source);
      const fields = ['position', 'attributes', 'inventory', 'equipment', 'statuses'];
      const roots = fields.map((key) => actor[key]);
      return () =>
        matches(receipt) &&
        world.地牢 === dungeon &&
        dungeon?.[receipt.y] === row &&
        row?.[receipt.x] === cell &&
        cell?.关联物品 === source &&
        source?.自定义数据 === data &&
        source?.唯一标识 === id &&
        getItemOwner(source) === owner &&
        fields.every((key, index) => actor[key] === roots[index]);
    },
  };
}

export function openNetworkChallengeStone(runtime, input, render = createNetworkChallengeStoneView) {
  return controller.open(runtime, input, (document, receipt, submit) =>
    renderChallenge(document, receipt, submit, render),
  );
}
export const refreshNetworkChallengeStone = (runtime) => controller.refresh(runtime);
export const hideNetworkChallengeStone = (runtime) => controller.hide(runtime);
export const cancelNetworkChallengeStone = (runtime) => controller.cancel(runtime);
