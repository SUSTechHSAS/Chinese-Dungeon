import { isItemInteractionView } from '../features/network/item-interaction-state.js';

const sameIdentity = (left, right) =>
  ['type', 'sessionId', 'id', 'floor', 'x', 'y'].every((key) => Object.is(left[key], right[key]));

function freezeReceipt(input) {
  const data = structuredClone(input);
  const freeze = (value) => {
    if (value && typeof value === 'object') {
      for (const child of Object.values(value)) freeze(child);
      Object.freeze(value);
    }
    return value;
  };
  return freeze(data);
}

/** A retained host receipt and an ephemeral display binding are deliberately different lifetimes.
 * Adapters read their native display graph; this controller never pays, unlocks or executes an item.
 */
export function createNetworkItemInteractionController({
  type,
  render,
  createContext,
  sameReceipt = sameIdentity,
  createAction = (receipt, accept) => ({
    type: 'confirmAction',
    action: type,
    data: Object.freeze({ sessionId: receipt.sessionId, accept }),
  }),
}) {
  const active = new WeakMap(),
    watched = new WeakSet(),
    disposed = new WeakSet(),
    openings = new WeakMap();

  const ready = (runtime) =>
    !disposed.has(runtime) &&
    runtime.state.network?.联机模式 &&
    runtime.session?.protocol?.enabled &&
    runtime.session.ready !== false;
  const sameSession = (runtime, entry) =>
    !disposed.has(runtime) &&
    runtime.state.network?.联机模式 &&
    runtime.session === entry.session &&
    runtime.session?.protocol === entry.protocol &&
    entry.protocol.enabled;
  const matches = (runtime, entry) => {
    try {
      return sameSession(runtime, entry) && entry.context.matches(entry.receipt);
    } catch {
      return false;
    }
  };
  function hideEntry(entry, mountToken = null) {
    const dialog = entry.dialog;
    entry.dialog = null;
    entry.binding = null;
    entry.mountToken = mountToken;
    dialog?.remove();
  }
  function cancel(runtime, opening = null) {
    openings.set(runtime, opening);
    const entry = active.get(runtime);
    if (!entry) return;
    active.delete(runtime);
    entry.pending = null;
    hideEntry(entry);
  }
  function hide(runtime) {
    openings.set(runtime, null);
    const entry = active.get(runtime);
    if (!entry) return;
    entry.awaitingReceipt = true;
    hideEntry(entry);
  }

  function commandMatches(command, packet) {
    if (!packet || packet.type !== command.type) return false;
    if (command.type === 'confirmAction')
      return packet.action === command.action && packet.data === command.data;
    return command.type === 'wishingWellTradeAction' && packet.sessionId === command.sessionId;
  }

  function watch(runtime) {
    if (watched.has(runtime)) return;
    watched.add(runtime);
    const off = [
      runtime.events?.on?.('protocol:reset', () => cancel(runtime)),
      runtime.events?.on?.('protocol:snapshot', () => hide(runtime)),
      runtime.events?.on?.('protocol:state', () => refresh(runtime)),
      runtime.events?.on?.('network:outgoing', ({ event, args } = {}) => {
        const pending = active.get(runtime)?.pending,
          packet = args?.[0];
        if (
          !pending?.sending ||
          pending.seq !== null ||
          event !== 'playerAction' ||
          pending.session !== runtime.session ||
          pending.protocol !== runtime.session?.protocol ||
          !Number.isSafeInteger(packet?.seq) ||
          packet.seq <= 0 ||
          packet.seq !== pending.expectedSeq ||
          !commandMatches(pending.command, packet)
        )
          return;
        pending.seq = packet.seq;
        pending.action = packet;
      }),
      runtime.events?.on?.('protocol:rejected', ({ seq, action } = {}) => {
        const entry = active.get(runtime),
          pending = entry?.pending;
        if (
          !pending ||
          pending.session !== runtime.session ||
          pending.protocol !== runtime.session?.protocol ||
          !Number.isSafeInteger(seq) ||
          seq <= 0 ||
          seq !== pending.seq ||
          action !== pending.action ||
          !commandMatches(pending.command, action) ||
          pending.sessionId !== entry.receipt.sessionId
        )
          return;
        restoreRejected(runtime, entry, pending);
      }),
    ];
    runtime.onDispose?.(() => {
      disposed.add(runtime);
      try {
        cancel(runtime);
      } finally {
        for (const stop of off) stop?.();
        watched.delete(runtime);
      }
    });
  }

  function restoreRejected(runtime, entry, pending) {
    if (active.get(runtime) !== entry || entry.pending !== pending) return;
    pending.rejected = true;
    entry.pending = null;
    entry.submitted = false;
    if (!matches(runtime, entry)) {
      if (active.get(runtime) === entry) cancel(runtime);
      return;
    }
    if (active.get(runtime) !== entry) return;
    if (ready(runtime) && !entry.awaitingReceipt) mount(runtime, entry);
    else {
      hideEntry(entry);
      if (!pending.resyncRequested) {
        pending.resyncRequested = true;
        pending.session.requestResync?.({ full: true, reason: 'ITEM_INTERACTION_ACTION_REJECTED' });
      }
    }
  }

  function submitter(runtime, entry, binding) {
    return (accept) => {
      if (
        typeof accept !== 'boolean' ||
        active.get(runtime) !== entry ||
        entry.binding !== binding ||
        entry.busy ||
        entry.submitted ||
        entry.pending ||
        entry.awaitingReceipt
      )
        return false;
      entry.busy = true;
      let pending = null;
      try {
        if (!binding.current()) {
          if (active.get(runtime) === entry && entry.binding === binding) hideEntry(entry);
          return false;
        }
        const send = entry.session.send;
        if (typeof send !== 'function' || !binding.current()) {
          if (active.get(runtime) === entry && entry.binding === binding) hideEntry(entry);
          return false;
        }
        const command = createAction(entry.receipt, accept);
        pending = {
          command,
          sessionId: entry.receipt.sessionId,
          seq: null,
          expectedSeq: entry.protocol.lastSeq + 1,
          action: null,
          session: entry.session,
          protocol: entry.protocol,
          sending: true,
          rejected: false,
          resyncRequested: false,
        };
        entry.pending = pending;
        const sent = Reflect.apply(send, entry.session, ['playerAction', command]) !== false;
        pending.sending = false;
        // Both rejection and explicit re-publication may happen within send. Its return owns
        // only this pending operation, never a recovered binding or a newer host receipt.
        if (active.get(runtime) === entry && entry.pending === pending && !pending.rejected) {
          if (sent) {
            entry.submitted = true;
            hideEntry(entry);
          } else {
            entry.pending = null;
            if (pending.refresh) refresh(runtime);
            else if (!binding.current() && entry.binding === binding) hideEntry(entry);
          }
        }
        return sent;
      } catch (error) {
        if (pending) {
          pending.sending = false;
          if (active.get(runtime) === entry && entry.pending === pending && !pending.rejected) {
            // Only failures before the transport issued a packet can safely retry immediately.
            if (pending.seq === null && ready(runtime) && !entry.awaitingReceipt) {
              entry.pending = null;
              if (pending.refresh) refresh(runtime);
              else if (!binding.current() && entry.binding === binding) hideEntry(entry);
            } else {
              entry.submitted = true;
              hideEntry(entry);
            }
          }
        } else if (active.get(runtime) === entry && entry.binding === binding) hideEntry(entry);
        throw error;
      } finally {
        entry.busy = false;
      }
    };
  }

  function mount(runtime, entry) {
    // Removing a native dialog restores focus and can synchronously reenter open/refresh.
    // Claim this display operation before that callback, never overwrite its newer mount.
    const mountToken = {};
    hideEntry(entry, mountToken);
    const ownsMount = () => active.get(runtime) === entry && entry.mountToken === mountToken;
    if (!ownsMount() || !ready(runtime) || entry.submitted || entry.pending || entry.awaitingReceipt)
      return false;
    if (!matches(runtime, entry)) {
      if (ownsMount()) cancel(runtime);
      return false;
    }
    if (!ownsMount()) return false;
    let identity;
    try {
      identity = entry.context.bind(entry.receipt);
    } catch {
      if (ownsMount()) hideEntry(entry);
      return false;
    }
    if (!ownsMount()) return false;
    const binding = { current: null, identity };
    if (typeof identity !== 'function') return false;
    entry.binding = binding;
    binding.current = () => {
      try {
        return (
          ownsMount() &&
          entry.binding === binding &&
          !entry.submitted &&
          !entry.pending &&
          !entry.awaitingReceipt &&
          ready(runtime) &&
          sameSession(runtime, entry) &&
          binding.identity() &&
          ownsMount() &&
          entry.binding === binding
        );
      } catch {
        return false;
      }
    };
    if (!binding.current()) {
      if (ownsMount()) hideEntry(entry);
      return false;
    }
    let dialog;
    try {
      dialog = entry.render(runtime.platform.document, entry.receipt, submitter(runtime, entry, binding));
      if (!binding.current()) {
        dialog?.remove();
        if (active.get(runtime) === entry && entry.binding === binding) hideEntry(entry);
        return false;
      }
      entry.dialog = dialog;
      return true;
    } catch (error) {
      dialog?.remove();
      if (active.get(runtime) === entry && entry.binding === binding) hideEntry(entry);
      throw error;
    }
  }

  function refresh(runtime) {
    const entry = active.get(runtime);
    if (!entry) return false;
    const token = entry.mountToken;
    const current = () => active.get(runtime) === entry && entry.mountToken === token;
    if (!matches(runtime, entry)) {
      if (current()) cancel(runtime);
      return false;
    }
    if (!current()) return false;
    // A synchronous update during send must not replace a choice before send reports backpressure.
    if (entry.pending?.sending && ready(runtime) && !entry.awaitingReceipt) {
      entry.pending.refresh = true;
      return true;
    }
    if (!ready(runtime) || entry.submitted || entry.pending || entry.awaitingReceipt) {
      hideEntry(entry);
      return false;
    }
    // Keep focus and scroll on this exact quote. A snapshot or a new receipt still retires the view.
    const binding = entry.binding;
    if (!binding) return mount(runtime, entry);
    if (binding.current()) return true;
    if (!current()) return false;
    let identity;
    try {
      identity = entry.context.bind(entry.receipt);
    } catch {
      if (current()) hideEntry(entry);
      return false;
    }
    if (!current()) return false;
    binding.identity = identity;
    if (binding.current()) return true;
    if (current()) hideEntry(entry);
    return false;
  }

  function open(runtime, input, nextRender = render) {
    if (
      !isItemInteractionView(input) ||
      input.type !== type ||
      disposed.has(runtime) ||
      !runtime.state.network?.联机模式 ||
      !runtime.session?.protocol?.enabled
    )
      return false;
    const opening = {};
    openings.set(runtime, opening);
    const previous = active.get(runtime);
    if (input.closed === true) {
      if (
        previous?.receipt.sessionId === input.sessionId &&
        (input.id === undefined || previous.receipt.id === input.id)
      ) {
        cancel(runtime);
        return true;
      }
      return false;
    }
    const receipt = freezeReceipt(input);
    let entry;
    if (
      previous?.receipt.sessionId === receipt.sessionId &&
      previous.session === runtime.session &&
      previous.protocol === runtime.session.protocol
    ) {
      if (!sameIdentity(previous.receipt, receipt) || !sameReceipt(previous.receipt, receipt)) return false;
      // Only a committed state refresh may authorize newer actor and world references.
      if (previous.binding && !previous.pending && !previous.binding.current()) return false;
      if (openings.get(runtime) !== opening) return false;
      entry = previous;
      entry.receipt = receipt;
      entry.pending = null;
      entry.submitted = false;
      entry.awaitingReceipt = false;
      if (nextRender !== render) entry.render = nextRender;
    } else {
      const context = createContext(runtime, receipt);
      if (!context || openings.get(runtime) !== opening) return false;
      cancel(runtime, opening);
      // An older dialog's focus restoration can open a different receipt synchronously.
      if (openings.get(runtime) !== opening) return false;
      entry = {
        receipt,
        context,
        render: nextRender,
        dialog: null,
        binding: null,
        busy: false,
        submitted: false,
        awaitingReceipt: false,
        pending: null,
        mountToken: null,
        session: runtime.session,
        protocol: runtime.session.protocol,
      };
      active.set(runtime, entry);
    }
    watch(runtime);
    return mount(runtime, entry);
  }

  return Object.freeze({ open, cancel, refresh, hide, disposed: (runtime) => disposed.has(runtime) });
}
