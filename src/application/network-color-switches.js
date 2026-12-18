import { getLocalActor } from './actor-directory.js';
import { getNativeColorSwitch } from './switch-mechanisms.js';
import { movementInputPosition } from '../features/rendering/movement-animation.js';

const pending = new WeakMap(),
  watched = new WeakSet();

export function cancelNetworkColorSwitch(runtime) {
  pending.delete(runtime);
}

/** A bare ACK is not switch state. Release only after a committed switch update includes this action. */
export function presentNetworkColorSwitch(runtime, message) {
  const entry = pending.get(runtime);
  if (!entry) return;
  if (
    runtime.session !== entry.session ||
    runtime.session.protocol !== entry.protocol ||
    runtime.state.world !== entry.world ||
    runtime.state.world.当前层数 !== entry.floor ||
    (message?.world?.开关 && Number.isSafeInteger(message.ackSeq) && message.ackSeq >= entry.seq)
  )
    pending.delete(runtime);
}

function watch(runtime) {
  if (watched.has(runtime)) return;
  watched.add(runtime);
  const off = ['protocol:reset', 'protocol:snapshot'].map((event) =>
    runtime.events.on(event, () => cancelNetworkColorSwitch(runtime)),
  );
  off.push(
    runtime.events.on('protocol:rejected', ({ seq }) => {
      if (pending.get(runtime)?.seq === seq) pending.delete(runtime);
    }),
  );
  runtime.onDispose?.(() => {
    pending.delete(runtime);
    for (const stop of off) stop?.();
    watched.delete(runtime);
  });
}

/** null selects generic/legacy interaction; false is a refused native switch request, not a fallback. */
export function requestNetworkColorSwitch(runtime, actor, item = null) {
  if (!runtime.state.network?.联机模式) return null;
  if (runtime.session?.ready === false) return false;
  if (!runtime.session?.protocol?.enabled) return null;
  if (actor !== getLocalActor(runtime)) return false;
  const world = runtime.state.world,
    position = movementInputPosition(actor);
  item ??= world.地牢[position.y]?.[position.x]?.关联物品;
  const kind = getNativeColorSwitch(runtime, item);
  if (!kind) return null;
  if (
    pending.has(runtime) ||
    !(actor.attributes.当前生命值 > 0) ||
    actor.attributes.允许移动 > 0 ||
    world.地牢[position.y]?.[position.x]?.关联物品 !== item ||
    item.x !== position.x ||
    item.y !== position.y ||
    item.唯一标识 == null ||
    !kind.colors.includes(world[kind.key]) ||
    item.自定义数据.get('耐久') === 0
  )
    return false;
  const session = runtime.session,
    protocol = session.protocol;
  const entry = { session, protocol, world, floor: world.当前层数, seq: protocol.lastSeq + 1 };
  pending.set(runtime, entry);
  watch(runtime);
  try {
    const sent =
      session.send('playerAction', {
        type: 'toggleSwitch',
        switchType: kind.type,
        id: String(item.唯一标识),
        x: item.x,
        y: item.y,
        floor: world.当前层数,
        expectedState: world[kind.key],
      }) !== false;
    if (sent) entry.seq = protocol.lastSeq;
    else if (pending.get(runtime) === entry) pending.delete(runtime);
    return sent;
  } catch (error) {
    if (pending.get(runtime) === entry) pending.delete(runtime);
    throw error;
  }
}
