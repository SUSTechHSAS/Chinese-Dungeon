import { getLocalActor } from './actor-directory.js';
import { isUpgradeView } from '../features/player/upgrade.js';
import { createAuthorityUpgradeView } from '../ui/player/upgrade.js';
import { cancelLocalPlayerUpgrade } from './player-upgrade.js';

const active = new WeakMap(),
  watched = new WeakSet(),
  disposed = new WeakSet();
const online = (runtime) =>
  runtime.disposed !== true &&
  !disposed.has(runtime) &&
  runtime.state.network?.联机模式 &&
  runtime.session?.protocol?.enabled;

export function cancelNetworkUpgrade(runtime, { immediate = false } = {}) {
  const entry = active.get(runtime);
  if (!entry) return;
  active.delete(runtime);
  entry.pending = null;
  entry.view?.remove({ immediate });
}

function releasePending(runtime, entry, pending) {
  if (active.get(runtime) !== entry || entry.pending !== pending) return;
  entry.pending = null;
  entry.view?.pending(false);
}

export function refreshNetworkUpgrade(runtime) {
  return active.get(runtime)?.refresh() ?? false;
}

export function openNetworkUpgrade(runtime, input, render = createAuthorityUpgradeView) {
  if (!isUpgradeView(input) || !online(runtime)) return false;
  if (input.closed === true) {
    const existing = active.get(runtime);
    if (existing?.data.phaseId !== input.phaseId || existing.data.sessionId !== input.sessionId) return false;
    cancelNetworkUpgrade(runtime);
    return true;
  }
  if (runtime.session.ready === false) return false;
  const actor = getLocalActor(runtime),
    session = runtime.session,
    protocol = session.protocol,
    world = runtime.state.world;
  const matches = () =>
    world === runtime.state.world &&
    world.当前层数 === input.floor &&
    actor.attributes.当前生命值 > 0 &&
    actor.attributes.允许移动 > 0;
  if (!matches()) return false;
  const data = structuredClone(input);
  let entry = active.get(runtime);
  if (
    entry &&
    entry.actor === actor &&
    entry.session === session &&
    entry.data.phaseId === data.phaseId &&
    entry.data.sessionId === data.sessionId
  ) {
    if (JSON.stringify(entry.data.choices) !== JSON.stringify(data.choices) || !entry.current()) return false;
    if (entry.data.selected !== null && data.selected !== entry.data.selected) return false;
    entry.data = data;
    // Another player's remaining update, or a duplicate unselected quote, cannot unlock our intent.
    if (data.selected !== null) entry.pending = null;
    entry.view?.update(data);
    if (!entry.current()) {
      if (active.get(runtime) === entry) cancelNetworkUpgrade(runtime);
      return false;
    }
    entry.view?.pending(entry.pending !== null);
    return true;
  }
  cancelNetworkUpgrade(runtime);
  cancelLocalPlayerUpgrade(runtime);
  entry = {
    actor,
    session,
    data,
    pending: null,
    view: null,
    attributes: actor.attributes,
    initial: actor.initialAttributes,
    permanent: actor.permanentBuffs,
  };
  active.set(runtime, entry);
  const same = () =>
    active.get(runtime) === entry &&
    getLocalActor(runtime) === actor &&
    runtime.session === session &&
    session.protocol === protocol &&
    online(runtime) &&
    session.ready !== false &&
    matches();
  entry.current = () =>
    same() &&
    actor.attributes === entry.attributes &&
    actor.initialAttributes === entry.initial &&
    actor.permanentBuffs === entry.permanent;
  entry.refresh = () => {
    if (!same()) {
      if (active.get(runtime) === entry) cancelNetworkUpgrade(runtime);
      return false;
    }
    entry.attributes = actor.attributes;
    entry.initial = actor.initialAttributes;
    entry.permanent = actor.permanentBuffs;
    return true;
  };
  if (!watched.has(runtime)) {
    watched.add(runtime);
    const off = ['protocol:reset', 'protocol:snapshot'].map((name) =>
      runtime.events.on(name, () => cancelNetworkUpgrade(runtime)),
    );
    off.push(
      runtime.events.on('network:outgoing', ({ event, args } = {}) => {
        const current = active.get(runtime);
        const pending = current?.pending,
          action = args?.[0];
        if (
          !pending?.sending ||
          pending.seq !== null ||
          event !== 'playerAction' ||
          action?.type !== 'finishUpgrade' ||
          action.sessionId !== pending.sessionId ||
          action.choiceId !== pending.choiceId ||
          action.seq !== pending.expectedSeq ||
          !Number.isSafeInteger(action.seq) ||
          action.seq < 1
        )
          return;
        // Capture the already-stamped intent before a synchronous transport rejection can arrive.
        pending.seq = action.seq;
      }),
      runtime.events.on('protocol:rejected', ({ seq } = {}) => {
        const current = active.get(runtime),
          pending = current?.pending;
        if (pending && Number.isSafeInteger(seq) && seq > 0 && pending.seq === seq)
          releasePending(runtime, current, pending);
      }),
    );
    runtime.onDispose?.(() => {
      disposed.add(runtime);
      cancelNetworkUpgrade(runtime, { immediate: true });
      for (const stop of off) stop?.();
      watched.delete(runtime);
    });
  }
  const choose = (choiceId) => {
    if (
      entry.pending ||
      entry.data.selected !== null ||
      !entry.data.choices.some((choice) => choice.choiceId === choiceId)
    )
      return false;
    if (!entry.current()) {
      if (active.get(runtime) === entry) cancelNetworkUpgrade(runtime);
      return false;
    }
    const pending = {
      seq: null,
      expectedSeq: null,
      sending: true,
      sessionId: entry.data.sessionId,
      choiceId,
    };
    entry.pending = pending;
    try {
      entry.view?.pending(true);
      const send = session.send;
      if (
        !entry.current() ||
        entry.pending !== pending ||
        entry.data.selected !== null ||
        typeof send !== 'function'
      ) {
        releasePending(runtime, entry, pending);
        if (!entry.current() && active.get(runtime) === entry) cancelNetworkUpgrade(runtime);
        return false;
      }
      pending.expectedSeq = protocol.lastSeq + 1;
      const sent =
        Reflect.apply(send, session, [
          'playerAction',
          { type: 'finishUpgrade', sessionId: pending.sessionId, choiceId },
        ]) !== false;
      pending.sending = false;
      if (!sent) releasePending(runtime, entry, pending);
      return sent;
    } catch (error) {
      pending.sending = false;
      releasePending(runtime, entry, pending);
      throw error;
    }
  };
  try {
    entry.view = render(
      runtime.platform.document,
      data,
      choose,
      (callback) => runtime.platform.requestAnimationFrame.call(void 0, callback),
      (callback, delay) => runtime.platform.setTimeout.call(void 0, callback, delay),
    );
    if (!entry.current()) {
      if (active.get(runtime) === entry) cancelNetworkUpgrade(runtime);
      else entry.view?.remove();
      return false;
    }
    if (entry.data !== data) entry.view?.update(entry.data);
    entry.view?.pending(entry.pending !== null);
    if (!entry.current()) {
      if (active.get(runtime) === entry) cancelNetworkUpgrade(runtime);
      else entry.view?.remove();
      return false;
    }
    return true;
  } catch (error) {
    if (active.get(runtime) === entry) cancelNetworkUpgrade(runtime);
    throw error;
  }
}
