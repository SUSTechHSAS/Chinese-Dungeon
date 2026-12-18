import { getItemOwner, assertItemOwner } from '../features/items/ownership.js';
import { getActiveEquipment } from '../features/player/equipment-query.js';
import { applyEnchantment } from '../features/enchantments/application.js';
import { getEnchantmentCatalog } from '../features/enchantments/catalog.js';
import { isScrollMuted } from '../features/items/scroll-lifecycle.js';
import { runWorldActorScrollOperation, isExpiredScrollOperation } from './world-actor-scrolls.js';
import { translocateWorldActorScroll } from './world-actor-translocation.js';

const sessions = new WeakMap();
const sequences = new WeakMap();

function finish(session, refund = false) {
  if (sessions.get(session.actor) !== session) return;
  sessions.delete(session.actor);
  if (session.record.cancelInteraction === session.cancel) session.record.cancelInteraction = undefined;
  if (session.record.onRetire === session.cancel) session.record.onRetire = undefined;
  session.record.refreshInteraction = undefined;
  const { actor, attributes, inventory, equipment, active } = session;
  const samePrivateGraph =
    actor.attributes === attributes &&
    actor.inventory === inventory &&
    actor.equipment === equipment &&
    actor.activeScrolls === active;
  active.delete(session.item);
  if (session.locked) attributes.允许移动 = Math.max(0, attributes.允许移动 - 1);
  // Refund the actual receipt, once. Never inflate energy with the legacy configured-cost ratio.
  if (refund && !session.settled && samePrivateGraph && session.worldCurrent())
    attributes.当前能量值 = Math.min(100, attributes.当前能量值 + session.paid);
}

function matches(session) {
  if (sessions.get(session.actor) !== session) return false;
  try {
    session.context.check();
    const { actor, item } = session;
    const ready =
      actor.attributes.当前生命值 > 0 &&
      item.堆叠数量 > 0 &&
      actor.inventory.get(session.id) === item &&
      item.唯一标识 === session.id &&
      getActiveEquipment(actor).includes(item) &&
      item.已装备 === true &&
      (session.kind !== 'enchant' ||
        (Number.isSafeInteger(item.可用次数) &&
          item.可用次数 > 0 &&
          Number.isFinite(item.品质) &&
          item.品质 > 0));
    session.context.check();
    if (ready) return true;
  } catch (error) {
    if (!isExpiredScrollOperation(error)) throw error;
  }
  return false;
}

function current(session) {
  if (matches(session)) return true;
  finish(session);
  return false;
}

function view(session) {
  const { actor } = session;
  const equipment = getActiveEquipment(actor).filter(
    (entry) =>
      entry &&
      ['武器', '防御装备'].includes(entry.类型) &&
      session.choices.some((choice) => choice.allowedTypes.includes(entry.类型)) &&
      session.actor.inventory.get(entry.唯一标识) === entry,
  );
  const result = {
    type: 'scroll',
    kind: session.kind,
    sessionId: session.sessionId,
    id: session.id.toString(),
    title: session.item.名称,
    choices: session.choices.map((entry, index) => ({ index, name: entry.id })),
    selectedChoice: session.chosen ?? null,
    equipment: equipment.map((entry) => ({
      id: entry.唯一标识.toString(),
      name: entry.名称,
      type: entry.类型,
    })),
  };
  session.context.check();
  return result;
}

/** Plain, per-recipient UI data. The authority relays this using the existing openUI envelope. */
export function getWorldActorScrollInteraction(runtime, actor) {
  const session = sessions.get(actor);
  return session?.runtime === runtime && current(session) ? view(session) : null;
}

/** Snapshot projection only: native lifecycle sweeps, never a read, retire sessions and locks. */
export function peekWorldActorScrollInteraction(runtime, actor) {
  const session = sessions.get(actor);
  const publishable = () =>
    session?.runtime === runtime &&
    ['enchant', 'master'].includes(session.kind) &&
    !session.busy &&
    !session.record.busy &&
    !session.record.using &&
    !session.record.destroying &&
    matches(session);
  if (!publishable()) return null;
  const result = view(session);
  return publishable() ? result : null;
}

export function cancelWorldActorScrollInteraction(runtime, actor) {
  const session = sessions.get(actor);
  if (session?.runtime === runtime) finish(session, current(session));
}

export function beginWorldActorScrollInteraction(runtime, item, kind) {
  if (!['enchant', 'master', 'translocate'].includes(kind)) return false;
  return runWorldActorScrollOperation(item, runtime, 'use', (context) => {
    const { actor, ports, record, frame } = context;
    const existing = sessions.get(actor);
    if (existing && current(existing)) return false;
    if (isScrollMuted(actor, item, ports.effects)) return false;
    if (kind === 'translocate' && ports.world.survivalChallenge) return false;
    let choices = [];
    if (kind === 'enchant') {
      const catalog = getEnchantmentCatalog(item);
      // Old cactus drops changed the native effect but left its random label.
      // Resolve the registered effect, as the save codec does, not a display name.
      const entry = catalog.entries.find(
        (entry) =>
          item.附魔效果 === item[entry.id] && item[entry.id] === runtime.types.附魔卷轴.prototype[entry.id],
      );
      if (
        !entry ||
        item.附魔效果 !== item[entry.id] ||
        !Number.isSafeInteger(item.可用次数) ||
        !(item.可用次数 > 0) ||
        !Number.isFinite(item.品质) ||
        !(item.品质 > 0)
      )
        return false;
      choices = [entry];
      item.当前附魔效果名 = entry.id;
    } else if (kind === 'master') {
      const catalog = runtime.types.附魔卷轴.enchantmentCatalog;
      const options = item.自定义数据.get('附魔选项');
      if (!Array.isArray(options) || options.length !== 3) return false;
      choices = options.map((option) => catalog.get(option.效果函数名));
      if (choices.some((entry) => !entry) || new Set(choices.map((entry) => entry.id)).size !== 3)
        return false;
    }
    context.check();
    const sequence = (sequences.get(runtime) ?? 0) + 1;
    if (!Number.isSafeInteger(sequence) || sequence < 1) return false;
    const before = actor.attributes.当前能量值;
    if (kind !== 'enchant' && !item.消耗能量()) return false;
    context.check();
    sequences.set(runtime, sequence);
    const session = {
      runtime,
      actor,
      item,
      kind,
      context,
      record,
      choices,
      id: item.唯一标识,
      sessionId: `scroll:${sequence.toString(36)}`,
      attributes: actor.attributes,
      inventory: actor.inventory,
      equipment: actor.equipment,
      active: actor.activeScrolls,
      paid: before - actor.attributes.当前能量值,
      locked: kind !== 'translocate',
      worldCurrent: frame.current,
      busy: false,
      settled: false,
    };
    session.cancel = () => finish(session, true);
    sessions.set(actor, session);
    record.cancelInteraction = session.cancel;
    record.onRetire = session.cancel;
    record.refreshInteraction = () => current(session);
    if (session.locked) actor.attributes.允许移动 += 1;
    // Pending dialogs are not passive scroll effects and must not incur movement-step fees.
    actor.activeScrolls.delete(item);
    runtime.events?.emit?.('actor:interaction', { id: actor.id, data: view(session) });
    context.check();
    return current(session);
  });
}

function selectedEquipment(session, id) {
  if (typeof id !== 'string' || id.length > 256) return null;
  const { actor } = session;
  return (
    getActiveEquipment(actor).find(
      (entry) =>
        entry && entry.唯一标识?.toString() === id && session.actor.inventory.get(entry.唯一标识) === entry,
    ) ?? null
  );
}

function enchant(session, payload, context) {
  const { runtime, actor, item } = session;
  const choice = session.kind === 'master' ? payload.choice : 0;
  if (!Number.isSafeInteger(choice) || !session.choices[choice]) return { used: false };
  const equipment = selectedEquipment(session, payload.equipmentId);
  if (!equipment) return { used: false };
  if (!session.choices[choice].allowedTypes.includes(equipment.类型))
    return { used: false, code: 'ENCHANTMENT_TARGET_TYPE', message: '该附魔不适用于所选装备类型。' };
  assertItemOwner(actor, equipment);
  const data = equipment.自定义数据,
    id = equipment.唯一标识;
  const check = () => {
    context.check();
    if (
      !current(session) ||
      equipment.自定义数据 !== data ||
      equipment.唯一标识 !== id ||
      actor.inventory.get(id) !== equipment ||
      !getActiveEquipment(actor).includes(equipment)
    )
      throw new Error('Enchantment selection changed during application');
    assertItemOwner(actor, equipment);
  };
  const definition = session.choices[choice];
  const level = session.kind === 'master' ? 4 : item.品质;
  if (data.get('附魔')?.some((effect) => effect.种类 === definition.id && effect.等级 >= level))
    return {
      used: false,
      code: 'ENCHANTMENT_LEVEL',
      message: '装备已有同级或更高级的相同附魔，卷轴不会消耗。',
    };
  let source = item;
  if (session.kind === 'master') {
    if (session.chosen !== undefined && session.chosen !== choice) return { used: false };
    // Construct the native temporary scroll (and retain its PRNG consumption), without a DOM.
    if (!session.temporary) {
      source = new runtime.types.附魔卷轴({ 品质: 4, 已解锁: true });
      check();
      source.自定义数据.set('能量消耗', 0);
      source.附魔效果 = source[definition.id];
      source.当前附魔效果名 = definition.id;
      session.temporary = source;
      session.chosen = choice;
    } else source = session.temporary;
  }
  const used = applyEnchantment(source, equipment, definition.id, definition.allowedTypes, () => {}, {
    check,
    consume: () => session.kind === 'master' || item.消耗能量(),
  });
  check();
  if (!used)
    return {
      used: false,
      code: 'ENCHANTMENT_UNAVAILABLE',
      message: '附魔未完成，请检查能量或卷轴是否受环境限制。',
    };
  session.settled = true;
  if (session.kind === 'enchant') item.可用次数--;
  const destroy = session.kind === 'master' || item.可用次数 <= 0;
  finish(session);
  if (destroy) context.ports.effects.getDestroy(actor)(session.id, true);
  return { used: true };
}

/** One actor/session/selection. Duplicate, stale, foreign and reentrant confirmations are refused. */
export function confirmWorldActorScrollInteraction(runtime, actor, sessionId, payload = {}) {
  const session = sessions.get(actor);
  if (
    !session ||
    session.runtime !== runtime ||
    session.sessionId !== sessionId ||
    session.busy ||
    !payload ||
    typeof payload !== 'object' ||
    !current(session)
  )
    return { used: false };
  session.busy = true;
  try {
    if (payload.cancel === true) {
      finish(session, true);
      return { used: false, cancelled: true };
    }
    const result = runWorldActorScrollOperation(session.item, runtime, 'interaction', (context) =>
      session.kind === 'translocate'
        ? translocateWorldActorScroll(session, payload, context, finish)
        : enchant(session, payload, context),
    );
    if (!result?.used && current(session))
      runtime.events?.emit?.('actor:interaction', { id: actor.id, data: view(session) });
    return result || { used: false };
  } catch (error) {
    finish(session);
    throw error;
  } finally {
    session.busy = false;
  }
}

/** V2 sends one complete target intent, with no speculative client payment or position write. */
export function useWorldActorTranslocation(runtime, actor, item, x, y, nearby = false) {
  if (
    getItemOwner(item) !== actor ||
    Object.getPrototypeOf(item) !== runtime.types.易位卷轴?.prototype ||
    (sessions.has(actor) && current(sessions.get(actor)))
  )
    return { used: false };
  if (!beginWorldActorScrollInteraction(runtime, item, 'translocate')) return { used: false };
  const session = sessions.get(actor);
  session.nearby = nearby;
  return confirmWorldActorScrollInteraction(runtime, actor, session.sessionId, {
    targetX: x,
    targetY: y,
  });
}
