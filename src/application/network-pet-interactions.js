import { getLocalActor } from './actor-directory.js';
import { getItemOwner } from '../features/items/ownership.js';
import { createNetworkPetDialog } from '../ui/items/network-pet-dialog.js';
import { validatePetEquipmentSlot } from '../features/pets/equipment.js';
import {
  PET_MANAGEMENT_CAPABILITY,
  isPetManagementReceipt,
  isLegacyPetManagementView,
  isPetManagementMessage,
} from '../features/network/pet-management-state.js';

const active = new WeakMap(),
  watched = new WeakSet();
const text = (value) => typeof value === 'string' && value.length > 0 && value.length <= 256;
const number = (value) => Number.isFinite(value) && value >= 0;
const label = (value) => typeof value === 'string';

function ready(runtime) {
  return (
    runtime.state.network.联机模式 && runtime.session?.protocol?.enabled && runtime.session.ready !== false
  );
}

function findPet(actor, id) {
  return [...actor.inventory.values(), ...actor.activePets].find((item) => item.唯一标识?.toString() === id);
}

function receiptCurrent(runtime, entry) {
  const actor = getLocalActor(runtime),
    pet = findPet(actor, entry.receipt.id);
  if (actor.attributes.允许移动 !== 1 || !(actor.attributes.当前生命值 > 0) || !pet) return false;
  const owner = getItemOwner(pet);
  if (owner != null && owner !== actor) return false;
  return pet.是否已放置
    ? pet.层数 === runtime.state.world.当前层数 &&
        actor.activePets.includes(pet) &&
        Math.abs(actor.position.x - pet.x) + Math.abs(actor.position.y - pet.y) <= 1
    : actor.inventory.get(pet.唯一标识) === pet;
}

function petItemView(item) {
  const durability = item?.自定义数据?.get?.('耐久');
  return {
    icon: label(item?.图标) ? item.图标 : '',
    color: item?.颜色表?.[item.颜色索引],
    durability: number(durability) ? durability : null,
  };
}

/** Private state has already been decoded/committed. This reads it; it never calls pet methods,
 * creates an item, binds ownership, or changes inventory, attributes, equipment or skill data. */
function deriveView(runtime, actor, pet, receipt) {
  const Pet = runtime.types?.宠物;
  if (typeof Pet !== 'function' || !(pet instanceof Pet) || !(pet.自定义数据 instanceof Map)) return null;
  const data = pet.自定义数据;
  const slots = Object.entries(data.get('装备') ?? {})
    .filter(([slot]) => !validatePetEquipmentSlot(pet, slot))
    .map(([slot, item]) => ({
      slot,
      ...petItemView(item),
      id: item?.唯一标识?.toString() ?? null,
      name: item?.名称 ?? null,
    }));
  const isType = (item, name) =>
    typeof runtime.types[name] === 'function' && item instanceof runtime.types[name];
  const equipment = [...actor.inventory.values()]
    .filter(
      (item) =>
        item &&
        !item.是否隐藏 &&
        (getItemOwner(item) == null || getItemOwner(item) === actor) &&
        (isType(item, '武器类') || isType(item, '防御装备类') || item.类型 === '饰品'),
    )
    .map((item) => ({
      ...petItemView(item),
      id: String(item.唯一标识),
      name: item.名称,
      type: isType(item, '武器类') ? '武器' : isType(item, '防御装备类') ? '防具' : '饰品',
    }));
  const skills = data.get('技能') ?? [];
  if (!Array.isArray(skills)) return null;
  const view = {
    type: 'pet',
    sessionId: receipt.sessionId,
    id: receipt.id,
    title: pet.名称,
    icon: label(pet.图标) ? pet.图标 : '',
    attack: number(data.get('基础攻击力')) ? data.get('基础攻击力') : null,
    defense: number(data.get('基础防御力')) ? data.get('基础防御力') : null,
    deployed: pet.是否已放置 === true,
    health: data.get('当前生命值'),
    maximumHealth: data.get('最大生命值'),
    level: data.get('等级'),
    experience: data.get('经验值'),
    requiredExperience: data.get('升级所需经验'),
    upgradeGold: data.get('升级所需金币'),
    dormant: data.get('休眠中') === true,
    slots,
    equipment,
    skills: skills.map((skill) => ({
      name: skill?.名称,
      level: skill?.等级,
      description: label(skill?.描述) ? skill.描述 : '',
    })),
  };
  // List/text sizes inherit the complete private-state budget. Only opaque wire identities keep
  // their shared 256-character bound; no independent accessory, label or candidate cap is added.
  if (
    !label(view.title) ||
    !['health', 'maximumHealth', 'level', 'experience', 'requiredExperience', 'upgradeGold'].every((key) =>
      number(view[key]),
    ) ||
    !slots.every((entry) =>
      entry.id === null ? entry.name === null : text(entry.id) && label(entry.name),
    ) ||
    !equipment.every((entry) => text(entry.id) && label(entry.name)) ||
    !view.skills.every((entry) => label(entry.name) && number(entry.level))
  )
    return null;
  return view;
}

// Older hosts authorize the exact lists in their receipt. Only enrich matching display fields.
function legacyPetPresentation(actor, pet, receipt) {
  const data = pet.自定义数据;
  if (!(data instanceof Map)) return receipt;
  const skills = data.get('技能');
  const slots = data.get('装备');
  const inventory = new Map();
  if (receipt.equipment.length) {
    for (const item of actor.inventory.values()) inventory.set(item?.唯一标识?.toString(), item);
  }
  return {
    ...receipt,
    icon: label(pet.图标) ? pet.图标 : '',
    attack: number(data.get('基础攻击力')) ? data.get('基础攻击力') : null,
    defense: number(data.get('基础防御力')) ? data.get('基础防御力') : null,
    slots: receipt.slots.map((entry) => {
      const item = slots?.[entry.slot];
      return entry.id && item?.唯一标识?.toString() === entry.id ? { ...entry, ...petItemView(item) } : entry;
    }),
    equipment: receipt.equipment.map((entry) => ({ ...entry, ...petItemView(inventory.get(entry.id)) })),
    skills: receipt.skills.map((entry) => {
      const skill =
        Array.isArray(skills) &&
        skills.find((skill) => skill?.名称 === entry.name && skill.等级 === entry.level);
      return label(skill?.描述) ? { ...entry, description: skill.描述 } : entry;
    }),
  };
}

function hide(entry) {
  const dialog = entry.dialog;
  entry.dialog = null;
  entry.binding = null;
  if (dialog?.getViewState) entry.viewState = dialog.getViewState();
  dialog?.remove();
}

export function cancelNetworkPetDialog(runtime) {
  const entry = active.get(runtime);
  if (!entry) return;
  active.delete(runtime);
  entry.pending = null;
  hide(entry);
}

function watch(runtime) {
  if (watched.has(runtime)) return;
  watched.add(runtime);
  const off = [
    runtime.events?.on?.('protocol:reset', () => cancelNetworkPetDialog(runtime)),
    runtime.events?.on?.('protocol:snapshot', () => {
      const entry = active.get(runtime);
      if (!entry) return;
      if (!entry.thin) cancelNetworkPetDialog(runtime);
      else {
        // Snapshot handlers have committed the graph, but session.ready can remain false until
        // the enclosing delivery finishes. Retain the receipt for the subsequent host openUI.
        hide(entry);
        refresh(runtime, entry);
      }
    }),
    runtime.events?.on?.('protocol:state', () => {
      const entry = active.get(runtime);
      if (!entry?.thin) return;
      // A committed full resync can prove that the host session is already gone even when its
      // matching closed packet was lost. This reads the owned lock; only the host changes it.
      refresh(runtime, entry);
    }),
    runtime.events?.on?.('network:outgoing', ({ event, args } = {}) => {
      const entry = active.get(runtime),
        pending = entry?.pending,
        action = args?.[0];
      if (
        !entry?.thin ||
        !pending?.sending ||
        pending.seq !== null ||
        pending.session !== runtime.session ||
        pending.protocol !== runtime.session.protocol ||
        event !== 'playerAction' ||
        action?.type !== 'confirmAction' ||
        action.action !== 'pet' ||
        action.data !== pending.data ||
        action.seq !== pending.expectedSeq ||
        !Number.isSafeInteger(action.seq) ||
        action.seq <= 0
      )
        return;
      pending.seq = action.seq;
      pending.action = action;
    }),
    runtime.events?.on?.('protocol:rejected', ({ seq, action } = {}) => {
      const entry = active.get(runtime),
        pending = entry?.pending;
      if (
        !entry?.thin ||
        !pending ||
        pending.session !== runtime.session ||
        pending.protocol !== runtime.session.protocol ||
        !Number.isSafeInteger(seq) ||
        seq <= 0 ||
        seq !== pending.seq ||
        action !== pending.action ||
        action?.data !== pending.data ||
        action.type !== 'confirmAction' ||
        action.action !== 'pet' ||
        pending.data.sessionId !== entry.receipt.sessionId
      )
        return;
      restoreRejected(runtime, entry, pending);
    }),
  ];
  runtime.onDispose?.(() => {
    cancelNetworkPetDialog(runtime);
    for (const fn of off) fn?.();
    watched.delete(runtime);
  });
}

function lifetime(runtime, actor, pet, data, entry, binding) {
  const session = runtime.session,
    protocol = session.protocol,
    world = runtime.state.world;
  const dungeon = world.地牢,
    floor = world.当前层数;
  const keys = [
    'inventory',
    'equipment',
    'attributes',
    'position',
    'activePets',
    'petStatuses',
    'activeScrolls',
  ];
  const values = keys.map((key) => actor[key]);
  const id = pet.唯一标识,
    itemData = pet.自定义数据,
    owner = getItemOwner(pet);
  return () =>
    active.get(runtime) === entry &&
    entry.binding === binding &&
    !entry.submitted &&
    actor === getLocalActor(runtime) &&
    runtime.state.network.联机模式 &&
    runtime.session === session &&
    session.protocol === protocol &&
    protocol.enabled &&
    session.ready !== false &&
    (!entry.thin || session.hasCapability?.(PET_MANAGEMENT_CAPABILITY) === true) &&
    (!entry.thin || actor.attributes.允许移动 === 1) &&
    runtime.state.world === world &&
    world.地牢 === dungeon &&
    world.当前层数 === floor &&
    (entry.thin || keys.every((key, i) => actor[key] === values[i])) &&
    actor.attributes.当前生命值 > 0 &&
    pet.唯一标识 === id &&
    pet.自定义数据 === itemData &&
    getItemOwner(pet) === owner &&
    (owner == null || owner === actor) &&
    (data.deployed
      ? pet.是否已放置 &&
        pet.层数 === floor &&
        actor.activePets.includes(pet) &&
        Math.abs(actor.position.x - pet.x) + Math.abs(actor.position.y - pet.y) <= 1
      : !pet.是否已放置 && actor.inventory.get(id) === pet);
}

function selection(data, value) {
  if (!value || typeof value !== 'object') return null;
  const command = value.cancel === true ? 'close' : value.command;
  if (['close', 'upgrade'].includes(command) || command === (data.deployed ? 'recall' : 'deploy'))
    return { sessionId: data.sessionId, command };
  const target = data.slots.find((entry) => entry.slot === value.slot);
  if (!target) return null;
  if (command === 'unequip' && target.id) return { sessionId: data.sessionId, command, slot: target.slot };
  const item = data.equipment.find((entry) => entry.id === value.itemId);
  const type = target.slot.startsWith('饰品') ? '饰品' : target.slot;
  return command === 'equip' && item?.type === type
    ? { sessionId: data.sessionId, command, slot: target.slot, itemId: item.id }
    : null;
}

function submitter(runtime, entry, data, current, binding) {
  const session = runtime.session;
  const finish = (submitted = false) => {
    if (active.get(runtime) !== entry || entry.binding !== binding) return;
    if (!entry.thin) cancelNetworkPetDialog(runtime);
    else {
      entry.submitted = submitted || entry.submitted;
      hide(entry);
    }
  };
  return (value) => {
    if (entry.busy || entry.submitted || entry.pending || entry.binding !== binding) return false;
    entry.busy = true;
    let pending = null;
    try {
      if (!current()) {
        finish();
        return false;
      }
      const payload = selection(data, value);
      if (!payload) return false;
      const send = session.send;
      if (!current() || typeof send !== 'function') {
        finish();
        return false;
      }
      const body = entry.thin ? Object.freeze(payload) : payload;
      if (entry.thin) {
        pending = {
          data: body,
          seq: null,
          expectedSeq: session.protocol.lastSeq + 1,
          action: null,
          session,
          protocol: session.protocol,
          sending: true,
          rejected: false,
          resyncRequested: false,
        };
        entry.pending = pending;
      }
      const sent =
        Reflect.apply(send, session, [
          'playerAction',
          { type: 'confirmAction', action: 'pet', data: body },
        ]) !== false;
      if (pending) {
        pending.sending = false;
        // A synchronous rejection, explicit host re-open or matching closure may already have
        // replaced this pending operation. The old send return cannot hide its recovered UI.
        if (active.get(runtime) === entry && entry.pending === pending && !pending.rejected) {
          if (sent) {
            entry.submitted = true;
            hide(entry);
          } else {
            entry.pending = null;
            if (!current()) refresh(runtime, entry);
          }
        }
      } else if (sent || !current()) finish(sent);
      return sent;
    } catch (error) {
      if (pending) {
        pending.sending = false;
        if (active.get(runtime) === entry && entry.pending === pending && !pending.rejected) {
          entry.submitted = true;
          hide(entry);
        }
      } else finish(true);
      throw error;
    } finally {
      entry.busy = false;
    }
  };
}

function restoreRejected(runtime, entry, pending) {
  if (active.get(runtime) !== entry || entry.pending !== pending) return;
  pending.rejected = true;
  entry.pending = null;
  entry.submitted = false;
  if (!receiptCurrent(runtime, entry)) {
    cancelNetworkPetDialog(runtime);
    return;
  }
  if (ready(runtime)) mount(runtime, entry);
  else {
    hide(entry);
    if (!pending.resyncRequested) {
      pending.resyncRequested = true;
      pending.session.requestResync?.({ full: true, reason: 'PET_ACTION_REJECTED' });
    }
  }
}

function mount(runtime, entry) {
  if (!ready(runtime) || entry.submitted || active.get(runtime) !== entry) {
    hide(entry);
    return false;
  }
  if (entry.thin && !receiptCurrent(runtime, entry)) {
    cancelNetworkPetDialog(runtime);
    return false;
  }
  const actor = getLocalActor(runtime),
    pet = findPet(actor, entry.receipt.id);
  if (!pet) {
    if (active.get(runtime) === entry) cancelNetworkPetDialog(runtime);
    return false;
  }
  const data = entry.thin ? deriveView(runtime, actor, pet, entry.receipt) : entry.receipt;
  if (!data) {
    if (active.get(runtime) === entry) cancelNetworkPetDialog(runtime);
    return false;
  }
  const viewKey = JSON.stringify(data),
    reuse = entry.dialog && entry.viewKey === viewKey;
  if (!reuse) hide(entry);
  const binding = reuse ? entry.binding : { current: null };
  entry.binding = binding;
  binding.current = lifetime(runtime, actor, pet, data, entry, binding);
  if (!binding.current()) {
    hide(entry);
    return false;
  }
  if (reuse) return true;
  let dialog;
  try {
    dialog = entry.render(
      runtime.platform.document,
      entry.thin ? data : legacyPetPresentation(actor, pet, data),
      submitter(runtime, entry, data, () => binding.current(), binding),
      {
        isCurrent: () => binding.current(),
        viewState: entry.viewState,
        animate: !entry.everMounted,
      },
    );
    if (!binding.current()) {
      dialog?.remove();
      if (active.get(runtime) === entry && entry.binding === binding) hide(entry);
      return false;
    }
    entry.dialog = dialog;
    entry.viewKey = viewKey;
    entry.everMounted = true;
  } catch (error) {
    dialog?.remove();
    if (active.get(runtime) === entry && entry.binding === binding) {
      if (entry.thin) hide(entry);
      else cancelNetworkPetDialog(runtime);
    }
    throw error;
  }
  return true;
}

function refresh(runtime, entry) {
  if (active.get(runtime) !== entry) return;
  if (entry.submitted || !ready(runtime)) {
    if (entry.thin && !receiptCurrent(runtime, entry)) cancelNetworkPetDialog(runtime);
    else hide(entry);
  } else if (entry.thin || !entry.binding?.current()) mount(runtime, entry);
}

/** V2 only: never call native pet methods or alter local gold, equipment, rosters or movement locks. */
export function openNetworkPetDialog(runtime, data, render = createNetworkPetDialog) {
  const thin = isPetManagementReceipt(data);
  const legacyClosed = !thin && isPetManagementMessage(data) && data.closed === true;
  if (!thin && !legacyClosed && !isLegacyPetManagementView(data)) return false;
  if (!runtime.state.network.联机模式 || !runtime.session?.protocol?.enabled) return false;
  if (thin && runtime.session.hasCapability?.(PET_MANAGEMENT_CAPABILITY) !== true) return false;
  const previous = active.get(runtime);
  if ((thin || legacyClosed) && data.closed === true) {
    if (previous?.receipt.sessionId === data.sessionId && previous.receipt.id === data.id)
      cancelNetworkPetDialog(runtime);
    return true;
  }
  if (!thin && (!ready(runtime) || !findPet(getLocalActor(runtime), data.id))) return false;
  let entry;
  if (thin && previous?.thin && previous.receipt.sessionId === data.sessionId) {
    if (previous.receipt.id !== data.id) return false;
    entry = previous;
    entry.pending = null;
    entry.submitted = false; // Explicit host re-publication permits retry; ordinary state never does.
    if (render !== createNetworkPetDialog) entry.render = render;
  } else {
    cancelNetworkPetDialog(runtime);
    entry = {
      dialog: null,
      binding: null,
      busy: false,
      submitted: false,
      pending: null,
      thin,
      render,
      receipt: thin ? Object.freeze({ ...data }) : data,
      viewState: {},
    };
    active.set(runtime, entry);
  }
  watch(runtime);
  const opened = mount(runtime, entry);
  if (!opened && !thin && active.get(runtime) === entry) {
    cancelNetworkPetDialog(runtime);
    return false;
  }
  return opened;
}
