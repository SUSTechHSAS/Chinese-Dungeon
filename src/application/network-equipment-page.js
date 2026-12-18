import { getLocalActor } from './actor-directory.js';
import { nextEquipmentPage } from '../features/inventory/equipment-page.js';
import { STATE_BUNDLE_CAPABILITY } from '../features/network/state-messages.js';

const previews = new WeakMap();

function currentPreview(runtime, actor) {
  const preview = previews.get(runtime);
  return preview?.actor === actor && preview.session === runtime.session ? preview : undefined;
}

/** Slot rendering and input both read the displayed page. The actor still holds the committed page. */
export function displayedEquipmentPage(runtime, actor) {
  return currentPreview(runtime, actor)?.page ?? actor.equipmentPage;
}

function rebase(runtime, preview) {
  const { actor, requests } = preview;
  let page = actor.equipmentPage;
  for (const direction of requests.values()) page = nextEquipmentPage(actor, page, direction);
  preview.page = page;
  if (!requests.size) previews.delete(runtime);
}

export function requestNetworkEquipmentPage(runtime, actor, direction) {
  const session = runtime.session;
  if (session?.hasCapability?.(STATE_BUNDLE_CAPABILITY) !== true) return null;
  if (session.ready === false || (direction !== -1 && direction !== 1) || actor.attributes.允许移动 > 0)
    return false;
  const page = displayedEquipmentPage(runtime, actor);
  if (nextEquipmentPage(actor, page, direction) === page) return false;
  return session.send('playerAction', { type: 'switchPage', dir: direction }) !== false;
}

/** Reapply only later inputs before presenting the just-committed equipment state. */
export function commitNetworkEquipmentPage(runtime, actor, ackSeq, reset) {
  const preview = currentPreview(runtime, actor);
  if (!preview) return;
  if (reset) {
    previews.delete(runtime);
    return;
  }
  for (const seq of preview.requests.keys()) {
    if (!(seq <= ackSeq)) break;
    preview.requests.delete(seq);
  }
  rebase(runtime, preview);
}

export function installNetworkEquipmentPage(runtime, invalidateLight) {
  const refresh = () => {
    invalidateLight(runtime);
    runtime.rules.equipment?.更新装备显示?.();
    runtime.rules.renderer?.绘制?.();
  };
  const clear = () => {
    if (previews.delete(runtime) && !runtime.disposed) refresh();
  };
  const off = [
    runtime.events?.on?.('network:submitted', ({ action }) => {
      const session = runtime.session;
      if (action.type !== 'switchPage' || !session.protocol.isPending(action.seq)) return;
      const actor = getLocalActor(runtime);
      const before = displayedEquipmentPage(runtime, actor);
      const page = nextEquipmentPage(actor, before, action.dir);
      const preview = currentPreview(runtime, actor) ?? { actor, session, requests: new Map() };
      preview.requests.set(action.seq, action.dir);
      preview.page = page;
      previews.set(runtime, preview);
      if (page !== before) refresh();
    }),
    runtime.events?.on?.('protocol:rejected', ({ seq, action }) => {
      if (action?.type !== 'switchPage') return;
      const preview = currentPreview(runtime, getLocalActor(runtime));
      if (!preview?.requests.delete(seq)) return;
      const before = preview.page;
      rebase(runtime, preview);
      if (preview.page !== before) refresh();
    }),
    runtime.events?.on?.('protocol:gap', (data) => {
      if (data?.full !== false) clear();
    }),
    ...['protocol:reset', 'protocol:cancelled', 'session:disconnected'].map((event) =>
      runtime.events?.on?.(event, clear),
    ),
  ];
  runtime.onDispose?.(() => {
    previews.delete(runtime);
    for (const stop of off) stop?.();
  });
}
