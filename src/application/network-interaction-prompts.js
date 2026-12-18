import { openNetworkReforgeForRuntime } from './reforging.js';
import { createWishingWellTradeAction, selectWishingWellItems } from '../features/network/player-prompts.js';
import { getLocalActor } from './actor-directory.js';
import { openLocalDebugTool } from './debug-tool.js';
import { openNetworkScrollDialog } from './network-scroll-interactions.js';
import { openNetworkPetDialog } from './network-pet-interactions.js';
import { openNetworkWarpDialog } from './network-warp-interactions.js';
import { openNetworkShopDialog } from './network-shop-interactions.js';
import { openNetworkUpgrade } from './network-upgrade.js';
import { openNetworkTeamRecovery } from './network-team-recovery.js';
import { isTeamRecoveryType } from '../features/network/team-recovery-state.js';
import { openNetworkWish } from './network-wishing-well.js';
import { openNetworkCleansingStone } from './network-cleansing-stone.js';
import { openNetworkShrine } from './network-shrine.js';
import { openNetworkAltar } from './network-altars.js';
import { openNetworkChallengeStone } from './network-challenge-stone.js';
import { openNetworkObstaclePlacement } from './network-item-placement.js';
import { showNetworkPlacementInstruction } from './network-ui-events.js';
import { createNetworkDialogueView } from '../ui/dialogue/network-dialogue.js';

const activeDialogues = new WeakMap(),
  dialogueWatches = new WeakMap(),
  closedDialogues = new WeakMap();
const dialogueCounter = (value) => Number.isSafeInteger(value) && value >= 0;
const dialogueText = (value, max) => typeof value === 'string' && value.length <= max;
const dialogueId = (value) => dialogueText(value, 256) && value.length > 0;

function dialogueFields(value, required, optional = []) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const keys = Reflect.ownKeys(value);
  return (
    required.every((key) => keys.includes(key)) &&
    keys.every(
      (key) =>
        (required.includes(key) || optional.includes(key)) &&
        Object.hasOwn(Object.getOwnPropertyDescriptor(value, key), 'value'),
    )
  );
}

function validDialogueView(value) {
  try {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
    if (Object.hasOwn(value, 'closed'))
      return (
        dialogueFields(value, ['type', 'sessionId', 'stepRevision', 'closed']) &&
        value.closed === true &&
        ['dialogue', 'feeNpc'].includes(value.type) &&
        dialogueId(value.sessionId) &&
        dialogueCounter(value.stepRevision)
      );
    return (
      dialogueFields(
        value,
        ['type', 'sessionId', 'stepRevision', 'title', 'text', 'mode', 'choices'],
        ['placeholder'],
      ) &&
      ['dialogue', 'feeNpc'].includes(value.type) &&
      dialogueId(value.sessionId) &&
      dialogueCounter(value.stepRevision) &&
      dialogueText(value.title, 1024) &&
      dialogueText(value.text, 16384) &&
      ['options', 'input', 'continue'].includes(value.mode) &&
      (!Object.hasOwn(value, 'placeholder') || dialogueText(value.placeholder, 1024)) &&
      Array.isArray(value.choices) &&
      value.choices.length <= 64 &&
      (value.mode === 'options' ? value.choices.length > 0 : value.choices.length === 0) &&
      [...value.choices].every(
        (choice) =>
          dialogueFields(choice, ['id', 'label']) &&
          dialogueId(choice.id) &&
          dialogueText(choice.label, 1024),
      ) &&
      new Set(value.choices.map((choice) => choice.id)).size === value.choices.length &&
      (value.type !== 'feeNpc' ||
        (value.mode === 'options' && value.choices.length === 1 && value.choices[0].id === 'accept'))
    );
  } catch {
    return false;
  }
}

function sameDialogueView(left, right) {
  return (
    ['type', 'sessionId', 'stepRevision', 'title', 'text', 'mode'].every((key) =>
      Object.is(left[key], right[key]),
    ) &&
    Object.hasOwn(left, 'placeholder') === Object.hasOwn(right, 'placeholder') &&
    left.placeholder === right.placeholder &&
    left.choices.length === right.choices.length &&
    left.choices.every(
      (choice, index) => choice.id === right.choices[index].id && choice.label === right.choices[index].label,
    )
  );
}

function rememberClosedDialogue(runtime, sessionId, revision) {
  const closed = closedDialogues.get(runtime) ?? new Map();
  closed.delete(sessionId);
  closed.set(sessionId, revision);
  while (closed.size > 32) closed.delete(closed.keys().next().value);
  closedDialogues.set(runtime, closed);
}

/** Lifecycle cancellation is display-only. Only the host can unlock movement or settle rewards. */
export function cancelNetworkDialogueUI(runtime) {
  const entry = activeDialogues.get(runtime);
  if (!entry) return;
  activeDialogues.delete(runtime);
  entry.pending = null;
  entry.view?.remove();
}

function releaseDialoguePending(runtime, entry, pending) {
  if (activeDialogues.get(runtime) !== entry || entry.pending !== pending) return;
  entry.pending = null;
  entry.view?.pending(false);
  entry.view?.error();
}

function watchNetworkDialogue(runtime) {
  if (dialogueWatches.has(runtime)) return;
  const reset = () => {
    cancelNetworkDialogueUI(runtime);
    closedDialogues.delete(runtime);
  };
  const off = ['protocol:reset', 'protocol:snapshot', 'session:disconnected'].map((name) =>
    runtime.events?.on?.(name, reset),
  );
  off.push(
    runtime.events?.on?.('protocol:gap', ({ from } = {}) => {
      if (from === null) reset();
    }),
  );
  off.push(
    runtime.events?.on?.('network:outgoing', ({ event, args } = {}) => {
      const entry = activeDialogues.get(runtime),
        pending = entry?.pending,
        action = args?.[0];
      if (
        !pending?.sending ||
        pending.seq !== null ||
        event !== 'playerAction' ||
        action?.type !== 'confirmAction' ||
        action.action !== entry.data.type ||
        action.data !== pending.data ||
        action.seq !== pending.expectedSeq ||
        !dialogueCounter(action.seq) ||
        action.seq === 0
      )
        return;
      pending.seq = action.seq;
    }),
  );
  off.push(
    runtime.events?.on?.('protocol:rejected', ({ seq } = {}) => {
      const entry = activeDialogues.get(runtime),
        pending = entry?.pending;
      if (pending && dialogueCounter(seq) && seq === pending.seq)
        releaseDialoguePending(runtime, entry, pending);
    }),
  );
  dialogueWatches.set(runtime, off);
  runtime.onDispose?.(() => {
    try {
      reset();
    } finally {
      for (const stop of off) stop?.();
      dialogueWatches.delete(runtime);
    }
  });
}

function dialogueSelection(data, value) {
  try {
    if (dialogueFields(value, ['accept']) && value.accept === false) return { accept: false };
    if (data.mode === 'continue' && dialogueFields(value, [])) return {};
    if (
      data.mode === 'options' &&
      dialogueFields(value, ['choiceId']) &&
      data.choices.some((choice) => choice.id === value.choiceId)
    )
      return { choiceId: value.choiceId };
    if (data.mode === 'input' && dialogueFields(value, ['text']) && dialogueText(value.text, 4096))
      return { text: value.text.trim() };
  } catch {
    /* Invalid selections never become an action. */
  }
  return null;
}

/** A committed host step is the entire client contract; no nodes, actions or item classes enter this view. */
export function openNetworkDialogueUI(runtime, input, render = createNetworkDialogueView) {
  if (
    !validDialogueView(input) ||
    runtime.disposed === true ||
    !runtime.state.network?.联机模式 ||
    !runtime.session?.protocol?.enabled
  )
    return false;
  const existing = activeDialogues.get(runtime);
  if (existing?.data.sessionId === input.sessionId && existing.data.type !== input.type) return false;
  if (input.closed === true) {
    if (existing?.data.sessionId === input.sessionId && input.stepRevision < existing.data.stepRevision)
      return false;
    rememberClosedDialogue(runtime, input.sessionId, input.stepRevision);
    if (existing && existing.data.sessionId !== input.sessionId) return false;
    cancelNetworkDialogueUI(runtime);
    return true;
  }
  if (runtime.session.ready === false || closedDialogues.get(runtime)?.has(input.sessionId)) return false;
  if (existing?.data.sessionId === input.sessionId) {
    if (input.stepRevision < existing.data.stepRevision) return false;
    if (input.stepRevision === existing.data.stepRevision) {
      if (!sameDialogueView(existing.data, input)) return false;
      if (existing.current()) return true;
      cancelNetworkDialogueUI(runtime);
      return false;
    }
  }
  const data = Object.freeze({
    type: input.type,
    sessionId: input.sessionId,
    stepRevision: input.stepRevision,
    title: input.title,
    text: input.text,
    mode: input.mode,
    choices: Object.freeze(
      input.choices.map((choice) => Object.freeze({ id: choice.id, label: choice.label })),
    ),
    ...(Object.hasOwn(input, 'placeholder') ? { placeholder: input.placeholder } : {}),
  });
  const session = runtime.session,
    protocol = session.protocol,
    actor = getLocalActor(runtime),
    world = runtime.state.world,
    directory = runtime.players;
  const floor = world?.当前层数,
    origin = { x: actor.position.x, y: actor.position.y };
  const entry = { data, view: null, pending: null };
  entry.current = () =>
    activeDialogues.get(runtime) === entry &&
    runtime.disposed !== true &&
    runtime.session === session &&
    session.protocol === protocol &&
    protocol.enabled &&
    session.ready !== false &&
    runtime.state.network?.联机模式 &&
    runtime.state.world === world &&
    runtime.players === directory &&
    getLocalActor(runtime) === actor &&
    world?.当前层数 === floor &&
    dialogueCounter(origin.x) &&
    dialogueCounter(origin.y) &&
    actor.position.x === origin.x &&
    actor.position.y === origin.y &&
    actor.attributes.当前生命值 > 0;
  if (existing && existing.data.sessionId !== data.sessionId)
    rememberClosedDialogue(runtime, existing.data.sessionId, existing.data.stepRevision);
  cancelNetworkDialogueUI(runtime);
  activeDialogues.set(runtime, entry);
  if (!entry.current()) {
    cancelNetworkDialogueUI(runtime);
    return false;
  }
  watchNetworkDialogue(runtime);
  const submit = (value) => {
    const selection = dialogueSelection(data, value);
    if (entry.pending || selection === null) return false;
    if (!entry.current()) {
      if (activeDialogues.get(runtime) === entry) cancelNetworkDialogueUI(runtime);
      return false;
    }
    const body = Object.freeze({ sessionId: data.sessionId, stepRevision: data.stepRevision, ...selection });
    const pending = { data: body, seq: null, expectedSeq: null, sending: true };
    entry.pending = pending;
    try {
      entry.view?.pending(true);
      const send = session.send;
      if (!entry.current() || typeof send !== 'function') {
        releaseDialoguePending(runtime, entry, pending);
        if (activeDialogues.get(runtime) === entry) cancelNetworkDialogueUI(runtime);
        return false;
      }
      pending.expectedSeq = protocol.lastSeq + 1;
      const sent =
        Reflect.apply(send, session, [
          'playerAction',
          { type: 'confirmAction', action: data.type, data: body },
        ]) !== false;
      pending.sending = false;
      if (!sent) releaseDialoguePending(runtime, entry, pending);
      if (!entry.current() && activeDialogues.get(runtime) === entry) cancelNetworkDialogueUI(runtime);
      return sent;
    } catch {
      pending.sending = false;
      releaseDialoguePending(runtime, entry, pending);
      return false;
    }
  };
  try {
    entry.view = render(runtime.platform.document, data, submit);
    if (!entry.current()) {
      if (activeDialogues.get(runtime) === entry) cancelNetworkDialogueUI(runtime);
      else entry.view?.remove();
      return false;
    }
    entry.view?.pending(entry.pending !== null);
    return true;
  } catch (error) {
    if (activeDialogues.get(runtime) === entry) cancelNetworkDialogueUI(runtime);
    else entry.view?.remove();
    throw error;
  }
}

// A legacy connection may reuse the same session object. Pin the transport and protocol too.
function requestConfirmation(runtime, message, build, options = {}, valid = () => true) {
  const session = runtime.session,
    protocol = session?.protocol,
    socket = session?.transport?.socket;
  const enabled = protocol?.enabled;
  const current = () =>
    !runtime.disposed &&
    runtime.state.network?.联机模式 === true &&
    session &&
    runtime.session === session &&
    session.ready !== false &&
    session.protocol === protocol &&
    protocol?.enabled === enabled &&
    session.transport?.socket === socket &&
    typeof session.send === 'function';
  if (!current()) return false;
  let submitted = false,
    command;
  runtime.rules.confirmation.显示自定义确认对话框.call(
    void 0,
    message,
    () => {
      if (submitted || !current() || !valid()) return false;
      submitted = true;
      try {
        command ??= build();
        if (!command || !current() || !valid() || session.send('playerAction', command) === false) {
          submitted = false;
          return false;
        }
        return true;
      } catch {
        submitted = false;
        return false;
      }
    },
    { title: '确认操作', ...options, request: true },
  );
  return true;
}

export function showNetworkConfirmation(runtime, input) {
  let request;
  try {
    if (
      !dialogueFields(input, ['msg', 'action'], ['data', 'rev']) ||
      !dialogueText(input.msg, 4096) ||
      !dialogueId(input.action)
    )
      return false;
    request = runtime.session?.protocol?.enabled ? structuredClone(input) : input;
  } catch {
    return false;
  }
  return requestConfirmation(runtime, input.msg, () =>
    dialogueId(request.action) ? { type: 'confirmAction', action: request.action, data: request.data } : null,
  );
}

export function showNetworkInteractionUI(runtime, data) {
  if (data.type === 'developer') return openLocalDebugTool(runtime);
  if (isTeamRecoveryType(data.type)) return openNetworkTeamRecovery(runtime, data);
  if (data.type === 'dialogue' || data.type === 'feeNpc') return openNetworkDialogueUI(runtime, data);
  if (data.type === 'cleansingStone') return openNetworkCleansingStone(runtime, data);
  if (data.type === 'shrine') return openNetworkShrine(runtime, data);
  if (data.type === 'altar') return openNetworkAltar(runtime, data);
  if (data.type === 'challengeStone') return openNetworkChallengeStone(runtime, data);
  if (data.type === 'placement') {
    const accepted = openNetworkObstaclePlacement(runtime, data);
    if (accepted && !data.closed) showNetworkPlacementInstruction(runtime);
    return accepted;
  }
  if (data.type === 'upgrade') return openNetworkUpgrade(runtime, data);
  if (data.type === 'shop') {
    return openNetworkShopDialog(runtime, data);
  } else if (data.type === 'warpGate') {
    return openNetworkWarpDialog(runtime, data);
  } else if (data.type === 'pet') {
    return openNetworkPetDialog(runtime, data);
  } else if (data.type === 'scroll') {
    return openNetworkScrollDialog(runtime, data);
  } else if (data.type === 'reforge') {
    openNetworkReforgeForRuntime(runtime, data);
  } else if (data.type === 'wishingWell') {
    if (runtime.state.network?.联机模式 && runtime.session?.ready === false) return false;
    if (runtime.session?.protocol?.enabled) return openNetworkWish(runtime, data);
    const actor = getLocalActor(runtime);
    const inventory = actor.inventory;
    const items = selectWishingWellItems(actor, {
      getWeaponType: () => runtime.types.武器类,
      getArmorType: () => runtime.types.防御装备类,
    });
    if (items.length === 0) {
      runtime.rules.notifications.显示通知.call(void 0, '没有可投入的装备', '错误');
      return;
    }
    return requestConfirmation(
      runtime,
      '投入一件随机闲置装备许愿？',
      () => createWishingWellTradeAction(items, data, () => runtime.platform.globals.Math.random()),
      {
        title: '向许愿井祈愿',
        kind: 'wish',
        items: items.map((item) => ({ icon: item.图标 ?? '', name: item.名称 ?? '未命名装备' })),
      },
      () => {
        if (getLocalActor(runtime) !== actor || actor.inventory !== inventory) return false;
        const present = new Set(inventory.values());
        return items.every((item) => present.has(item) && !item.已装备 && !item.是否隐藏);
      },
    );
  }
}
