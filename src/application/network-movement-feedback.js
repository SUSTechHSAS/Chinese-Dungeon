import { getLocalActor } from './actor-directory.js';
import { getWorldFloorEpoch, onWorldFloorEpochChange } from './world-floor-lifetime.js';
import { STATE_BUNDLE_CAPABILITY } from '../features/network/state-messages.js';
import { MOVE_FEEDBACK_CAPABILITY } from '../features/network/action-parity.js';

const controllers = new WeakMap();
const MAX_REQUESTS = 256;

function ready(runtime) {
  return (
    !runtime.disposed &&
    runtime.state.network?.联机模式 === true &&
    runtime.session?.ready !== false &&
    runtime.session?.protocol?.enabled === true &&
    runtime.session?.transport?.connected !== false &&
    runtime.session.hasCapability?.(STATE_BUNDLE_CAPABILITY) === true &&
    runtime.session.hasCapability?.(MOVE_FEEDBACK_CAPABILITY) === true
  );
}

function captureScope(runtime) {
  return {
    state: runtime.state,
    world: runtime.state.world,
    session: runtime.session,
    protocol: runtime.session.protocol,
    actor: getLocalActor(runtime),
    directory: runtime.players,
    playerId: runtime.state.network.本地玩家ID,
    floor: runtime.state.world.当前层数,
    mode: runtime.state.world.地牢生成方式,
    epoch: getWorldFloorEpoch(runtime),
  };
}

function currentScope(runtime, scope) {
  return (
    ready(runtime) &&
    runtime.state === scope.state &&
    runtime.state.world === scope.world &&
    runtime.session === scope.session &&
    runtime.session.protocol === scope.protocol &&
    getLocalActor(runtime) === scope.actor &&
    runtime.players === scope.directory &&
    runtime.state.network.本地玩家ID === scope.playerId &&
    runtime.state.world.当前层数 === scope.floor &&
    runtime.state.world.地牢生成方式 === scope.mode &&
    getWorldFloorEpoch(runtime) === scope.epoch
  );
}

function playFootsteps(runtime, steps) {
  try {
    // The original manager retains its own volume, mute and 50ms throttle.
    for (let step = 0; step < steps; step++) runtime.data.音效管理器?.播放音效('玩家移动');
  } catch (error) {
    runtime.platform.console?.warn?.('联机移动音效播放失败', error);
  }
}

/** Immediate footsteps for a shown move. Its later receipt can only play extra steps. */
export function playPredictedNetworkFootsteps(runtime, seq, steps) {
  const request = controllers.get(runtime)?.pending.get(seq);
  if (!request || request.previewed || !currentScope(runtime, request.scope)) return;
  request.previewed = steps;
  playFootsteps(runtime, steps);
}

/** Unpreviewed movement continues to play from the exact server MOVE receipt. */
export function installNetworkMovementFeedback(runtime) {
  if (controllers.has(runtime)) return;
  const controller = { pending: new Map(), disposed: false };
  controllers.set(runtime, controller);
  const off = [];
  const on = (event, listener) => {
    const stop = runtime.events?.on?.(event, listener);
    if (typeof stop === 'function') off.push(stop);
  };
  on('network:outgoing', ({ event, args } = {}) => {
    const action = args?.[0],
      protocol = runtime.session?.protocol;
    if (
      controller.disposed ||
      event !== 'playerAction' ||
      action?.type !== 'move' ||
      action.protocol !== 2 ||
      !ready(runtime) ||
      !Number.isSafeInteger(action.seq) ||
      action.seq <= 0 ||
      action.seq !== protocol.lastSeq ||
      protocol.isPending?.(action.seq) !== true
    )
      return;
    for (const [seq, request] of controller.pending)
      if (!currentScope(runtime, request.scope) || request.scope.protocol.knows?.(seq) !== true)
        controller.pending.delete(seq);
    if (controller.pending.size >= MAX_REQUESTS)
      controller.pending.delete(controller.pending.keys().next().value);
    controller.pending.set(action.seq, { action, scope: captureScope(runtime) });
  });
  const reject = (action) => {
    if (!action) return;
    const request = controller.pending.get(action.seq);
    if (request?.action === action) controller.pending.delete(action.seq);
  };
  on('network:dropped', ({ event, args } = {}) => {
    if (event === 'playerAction') reject(args?.[0]);
  });
  on('protocol:rejected', ({ action } = {}) => reject(action));
  on('network:incoming', ({ event, args } = {}) => {
    if (event !== 'actionAck') return;
    const receipt = args?.[0],
      request = controller.pending.get(receipt?.seq);
    if (!request) return;
    // GameSession emits this only after settling a known sequence on this connection.
    // Consume even a zero-step ACK once, so repeated receipts cannot become later footsteps.
    controller.pending.delete(receipt.seq);
    if (
      controller.disposed ||
      receipt.protocol !== 2 ||
      !currentScope(runtime, request.scope) ||
      request.scope.protocol.knows?.(receipt.seq) !== true ||
      request.scope.protocol.isPending?.(receipt.seq) !== false ||
      !Number.isSafeInteger(receipt.footsteps) ||
      receipt.footsteps < 1 ||
      receipt.footsteps > 512
    )
      return;
    playFootsteps(runtime, receipt.footsteps - (request.previewed ?? 0));
  });
  const retire = () => controller.pending.clear();
  for (const event of [
    'protocol:reset',
    'protocol:snapshot',
    'protocol:cancelled',
    'session:connecting',
    'session:disconnected',
  ])
    on(event, retire);
  on('protocol:gap', (data) => {
    if (data?.full !== false) retire();
  });
  off.push(onWorldFloorEpochChange(runtime, retire));
  runtime.onDispose?.(() => {
    controller.disposed = true;
    retire();
    for (const stop of off) stop();
  });
}
