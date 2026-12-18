import { showProfessionSelectionWithRuntime } from './game-setup-selection.js';
import { isCharacterCreationRequest } from '../features/network/character-creation.js';
import { closeNetworkDialogForRuntime } from './network-dialog.js';

const entries = new WeakMap(),
  watched = new WeakSet();
export function showNetworkProfession(runtime, data) {
  if (!isCharacterCreationRequest(data) || data.connectionId !== runtime.session.transport?.socket?.id)
    return false;
  const old = entries.get(runtime);
  if (old?.id === data.requestId) return true;
  old?.view.remove();
  const session = runtime.session,
    socket = session.transport.socket;
  const current = () =>
    entries.get(runtime) === entry &&
    runtime.session === session &&
    session.transport.socket === socket &&
    socket.connected;
  const entry = { id: data.requestId, view: null };
  entries.set(runtime, entry);
  const cancel = () => {
    if (entries.get(runtime) !== entry) return;
    entry.view?.remove();
    entries.delete(runtime);
    closeNetworkDialogForRuntime(runtime);
    // A server save switch may reconnect an already-playing socket without a lobby attempt.
    if (runtime.session === session && session.transport.socket === socket && socket.connected)
      session.disconnect();
  };
  entry.view = showProfessionSelectionWithRuntime(runtime, {
    onConfirm: (profession) =>
      current() &&
      session.send('chooseProfession', { protocol: 2, requestId: data.requestId, profession }) !== false,
    onCancel: cancel,
  });
  if (!watched.has(runtime)) {
    watched.add(runtime);
    const clear = () => {
      entries.get(runtime)?.view.remove();
      entries.delete(runtime);
    };
    const off = ['session:connecting', 'session:disconnected', 'protocol:reset'].map((event) =>
      runtime.events.on(event, clear),
    );
    off.push(
      runtime.events.on('network:game-setup', () => {
        entries.get(runtime)?.view.hide();
        entries.delete(runtime);
      }),
    );
    runtime.session.on('disconnect', clear);
    runtime.onDispose?.(() => {
      clear();
      off.forEach((stop) => stop());
    });
  }
  return true;
}
