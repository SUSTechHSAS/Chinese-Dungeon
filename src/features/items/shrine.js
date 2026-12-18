/**
 * Actor-owned shrine wishes and the shrine interaction workflow.
 * Effect definitions are runtime-free; callers provide actor capabilities explicitly.
 */
import { captureCleansingPriceSource, CLEANSING_PRICE_SOURCE } from './cleansing-permanent-buffs.js';
import { getItemOwner } from './ownership.js';
import { UPGRADE_HISTORY } from '../player/bonus-summary.js';

export const id = 'features/items/shrine';

const catalogs = new WeakMap(),
  running = new WeakSet(),
  spent = new WeakSet();
const catalogFields = ['id', '名称', '类型', '描述', 'apply', 'deapply'];
const actorRoots = ['inventory', 'equipment', 'permanentBuffs', 'initialAttributes', 'position'];
class StoppedShrineOperation extends Error {}
const stop = () => {
  throw new StoppedShrineOperation('Shrine execution lifetime or receipt changed');
};

export function isSpentShrine(item) {
  return spent.has(item);
}

export function isNativeShrineCatalog(catalog) {
  const records = catalogs.get(catalog);
  return (
    records != null &&
    catalog.length === 11 &&
    catalog.length === records.length &&
    records.every(
      (record, index) =>
        catalog[index] === record.effect &&
        catalogFields.every((key) => Object.is(record.effect[key], record[key])),
    )
  );
}

function serviceGuard(actor, services, phase) {
  const result = services?.guard?.(actor, phase);
  if (result === false) stop();
  if (result && typeof result.then === 'function') throw new TypeError('Shrine guards must be synchronous');
}

function expectedAttributes(actor) {
  const expected = { ...actor.initialAttributes };
  for (const key of Object.keys(actor.permanentBuffs)) {
    if (key === '已获得效果' || key === CLEANSING_PRICE_SOURCE || key === UPGRADE_HISTORY) continue;
    const value = actor.permanentBuffs[key];
    expected[key] =
      typeof expected[key] === 'number' && typeof value === 'number' ? (expected[key] || 0) + value : value;
  }
  expected.已获得神龛效果 = [...actor.permanentBuffs.已获得效果];
  return expected;
}

function isNativeRebuild(attributes, expected) {
  if (
    !attributes ||
    typeof attributes !== 'object' ||
    Object.keys(attributes).length !== Object.keys(expected).length
  )
    return false;
  return Object.keys(expected).every((key) =>
    key === '已获得神龛效果'
      ? Array.isArray(attributes[key]) &&
        attributes[key].length === expected[key].length &&
        attributes[key].every((id, index) => id === expected[key][index])
      : Object.is(attributes[key], expected[key]),
  );
}

function execution(actor, item, ports) {
  const roots = actorRoots.map((key) => actor[key]),
    data = item.自定义数据,
    id = item.唯一标识;
  let attributes = actor.attributes;
  const own = () => {
    if (
      actorRoots.some((key, index) => actor[key] !== roots[index]) ||
      actor.attributes !== attributes ||
      item.自定义数据 !== data ||
      item.唯一标识 !== id
    )
      stop();
  };
  const check = (phase) => {
    own();
    serviceGuard(actor, ports.effects, phase);
    own();
  };
  const commit = (effect, phase) => {
    own();
    if (ports.effects.commitEffect && ports.effects.commitEffect(actor, effect, phase) !== true) stop();
    check(phase === 'effect' ? 'effect-commit' : 'effect-id');
  };
  const rebuild = () => {
    check('before-buffs');
    const previous = attributes,
      expected = expectedAttributes(actor);
    own();
    const result = ports.effects.applyPermanentBuffs(actor);
    if (result === false) stop();
    if (actor.attributes !== previous) {
      const next = actor.attributes;
      // A host may explicitly receipt its own lock migration; merely having a guard
      // never relaxes the exact native rebuild check for legacy callers.
      if (
        !isNativeRebuild(next, expected) &&
        (typeof ports.effects.acceptAttributeRebuild !== 'function' ||
          ports.effects.acceptAttributeRebuild(actor, previous, next, expected) !== true)
      )
        stop();
      if (actor.attributes !== next) stop();
      attributes = next;
    }
    check('after-buffs');
  };
  return { check, commit, rebuild, data };
}

function halveOwnedDurability(actor, services) {
  const roots = actorRoots.map((key) => actor[key]),
    attributes = actor.attributes;
  const current = (phase) => {
    if (actorRoots.some((key, index) => actor[key] !== roots[index]) || actor.attributes !== attributes)
      stop();
    serviceGuard(actor, services, phase);
    if (actorRoots.some((key, index) => actor[key] !== roots[index]) || actor.attributes !== attributes)
      stop();
  };
  current('before-durability');
  const visits = [],
    membership = new Map();
  for (const collection of [actor.inventory, actor.equipment]) {
    for (const [key, item] of collection) {
      visits.push(item);
      if (!membership.has(item)) membership.set(item, []);
      membership.get(item).push({ collection, key });
    }
  }
  current('before-durability');
  // v1535 visited a real equipped inventory item twice. This explicit identity fix halves
  // each actual object once; different objects or same-description Symbols remain independent.
  for (const item of new Set(visits)) {
    current('before-durability');
    if (!item) continue;
    const data = item.自定义数据;
    const present = () => {
      current('before-durability');
      const owner = getItemOwner(item);
      if (
        (owner != null && owner !== actor) ||
        item.自定义数据 !== data ||
        !membership.get(item).some(({ collection, key }) => collection.get(key) === item)
      )
        stop();
      current('before-durability');
    };
    present();
    if (!data) continue;
    const has = data.has('耐久');
    present();
    if (!has) continue;
    const unbreakable = data.get('不可破坏');
    present();
    if (unbreakable) continue;
    const previous = data.get('耐久');
    present();
    const next = Math.ceil(previous / 2);
    if (services?.commitDurability) {
      if (services.commitDurability(actor, item, previous, next) !== true) stop();
    } else data.set('耐久', next);
    current('after-durability');
    if (item.自定义数据 !== data || !Object.is(data.get('耐久'), next)) stop();
    current('after-durability');
  }
  services?.refreshEquipment?.(actor);
  current('after-equipment-refresh');
  services?.refreshInventory?.(actor);
  current('after-inventory-refresh');
}

function applyPermanentBuffs(actor, services) {
  services?.applyPermanentBuffs?.(actor);
}

function makeEffectCatalog() {
  return [
    {
      id: '祝福_最大生命值',
      名称: '生命祝福',
      描述: '你的体魄变得更加强健，最大生命值永久提升了25点。',
      类型: '祝福',
      apply(actor, services) {
        actor.permanentBuffs.最大生命值加成 = (actor.permanentBuffs.最大生命值加成 || 0) + 25;
        applyPermanentBuffs(actor, services);
      },
      deapply(actor) {
        actor.permanentBuffs.最大生命值加成 = -actor.permanentBuffs.最大生命值加成;
      },
    },
    {
      id: '祝福_挖掘墙壁',
      名称: '开山之力',
      描述: '你获得了开山之力，现在可以挖掘墙壁了！',
      类型: '祝福',
      apply(actor, services) {
        actor.permanentBuffs.能挖掘墙壁 = true;
        applyPermanentBuffs(actor, services);
      },
    },
    {
      id: '祝福_永久攻击',
      名称: '战神之赐',
      描述: '武运昌隆！你的基础攻击力永久提升了2点。',
      类型: '祝福',
      apply(actor, services) {
        actor.permanentBuffs.攻击加成 = (actor.permanentBuffs.攻击加成 || 0) + 2;
        applyPermanentBuffs(actor, services);
      },
    },
    {
      id: '祝福_初始能量',
      名称: '启迪之心',
      描述: '你的心智变得更加敏锐，每层开始时都会获得额外的初始能量。',
      类型: '祝福',
      apply(actor, services) {
        actor.permanentBuffs.初始能量加成 = (actor.permanentBuffs.初始能量加成 || 0) + 20;
        applyPermanentBuffs(actor, services);
      },
    },
    {
      id: '祝福_装备耐久',
      名称: '工匠之魂',
      描述: '你的装备似乎变得更加坚固，所有装备的耐久度消耗降低25%。',
      类型: '祝福',
      apply(actor, services) {
        const current = actor.permanentBuffs.耐久消耗减免 || 0;
        actor.permanentBuffs.耐久消耗减免 = current + Math.pow(1 - current, 2) / 4;
        applyPermanentBuffs(actor, services);
      },
    },
    {
      id: '诅咒_随机掉落',
      名称: '失物之咒',
      描述: '你的口袋似乎有个破洞，移动时偶尔会随机掉落背包中的物品！',
      类型: '诅咒',
      apply(actor, services) {
        actor.permanentBuffs.随机掉落 = true;
        applyPermanentBuffs(actor, services);
      },
    },
    {
      id: '诅咒_挑战增加',
      名称: '好战之血',
      描述: '你变得更好战了，所有挑战房间的波数都将永久增加2波。',
      类型: '诅咒',
      apply(actor, services) {
        actor.permanentBuffs.挑战波数增加 = (actor.permanentBuffs.挑战波数增加 || 0) + 2;
        applyPermanentBuffs(actor, services);
      },
    },
    {
      id: '诅咒_怪物反伤',
      名称: '荆棘诅咒',
      描述: '你的攻击似乎会激怒地牢的意志，所有怪物现在都会反弹少量伤害给你。',
      类型: '诅咒',
      apply(actor, services) {
        actor.permanentBuffs.怪物反伤 = (actor.permanentBuffs.怪物反伤 || 0) + 1;
        applyPermanentBuffs(actor, services);
      },
    },
    {
      id: '诅咒_能量流失',
      名称: '遗忘之咒',
      描述: '你的精神不再集中，每回合都会缓慢流失少量能量。',
      类型: '诅咒',
      apply(actor, services) {
        actor.permanentBuffs.能量流失 = (actor.permanentBuffs.能量流失 || 0) + 0.2;
        applyPermanentBuffs(actor, services);
      },
    },
    {
      id: '诅咒_商店涨价',
      名称: '奸商之友',
      描述: '神秘商人们似乎达成了共识，他们所有商品的价格都上涨了。',
      类型: '诅咒',
      apply(actor, services) {
        captureCleansingPriceSource(actor);
        actor.permanentBuffs.商店价格倍率 = (actor.permanentBuffs.商店价格倍率 || 0.2) * 1.5;
        applyPermanentBuffs(actor, services);
      },
    },
    {
      id: '诅咒_耐久减半',
      名称: '腐朽之触',
      描述: '一股腐朽的力量侵蚀了你的装备，所有装备的耐久度立即减半！',
      类型: '诅咒',
      apply(actor, services) {
        halveOwnedDurability(actor, services);
      },
    },
  ];
}

export function createShrineEffects() {
  const catalog = makeEffectCatalog();
  catalogs.set(
    catalog,
    catalog.map((effect) => ({
      effect,
      ...Object.fromEntries(catalogFields.map((key) => [key, effect[key]])),
    })),
  );
  return catalog;
}

function assertActor(actor, ports) {
  if (!actor || typeof ports?.assertActor !== 'function')
    throw new TypeError('Shrine operation requires an explicit actor');
  ports.assertActor(actor);
}

function effectServices(actor, effect, ports, context) {
  let committed = false;
  const services = {
    guard: (selected, phase) => {
      if (selected !== actor) stop();
      context.check(phase);
    },
    applyPermanentBuffs: (selected) => {
      if (selected !== actor) stop();
      context.commit(effect, 'effect');
      committed = true;
      context.rebuild();
    },
    refreshEquipment: (selected) => {
      if (selected !== actor) stop();
      context.check('before-equipment-refresh');
      ports.effects.refreshEquipment(selected);
      context.check('after-equipment-refresh');
    },
    refreshInventory: (selected) => {
      if (selected !== actor) stop();
      context.check('before-inventory-refresh');
      ports.effects.refreshInventory(selected);
      context.check('after-inventory-refresh');
    },
    commitDurability: ports.effects.commitDurability
      ? (selected, item, previous, next) => {
          if (selected !== actor) stop();
          return ports.effects.commitDurability(selected, item, previous, next);
        }
      : undefined,
  };
  return {
    services,
    finish: () => {
      if (!committed) context.commit(effect, 'effect');
    },
  };
}

export function tryInteractShrine(actor, item, ports) {
  assertActor(actor, ports);
  if (isSpentShrine(item) || running.has(item) || item.自定义数据.get('已许愿')) {
    ports.effects.notify(actor, '神龛的回应已经结束，它陷入了沉寂。', '信息');
    return false;
  }

  const roots = actorRoots.map((key) => actor[key]),
    attributes = actor.attributes,
    data = item.自定义数据,
    id = item.唯一标识;
  let pending = true;
  ports.effects.confirm(
    actor,
    '你感觉到神龛正在呼唤你。你是否愿意献上你的一部分命运，来换取一个永久的祝福...或诅咒？',
    () => {
      if (
        !pending ||
        isSpentShrine(item) ||
        running.has(item) ||
        item.自定义数据 !== data ||
        item.唯一标识 !== id ||
        actorRoots.some((key, index) => actor[key] !== roots[index]) ||
        actor.attributes !== attributes
      )
        return false;
      pending = false;
      if (ports.effects.guard?.(actor, 'confirm') === false) return false;
      if (
        item.自定义数据 !== data ||
        actorRoots.some((key, index) => actor[key] !== roots[index]) ||
        actor.attributes !== attributes
      )
        return false;
      return ports.effects.executeWish(actor, item);
    },
  );
  return true;
}

export function executeShrineWish(actor, item, effectPool, ports) {
  assertActor(actor, ports);
  if (
    !item ||
    typeof item !== 'object' ||
    isSpentShrine(item) ||
    running.has(item) ||
    item.自定义数据.get('已许愿') ||
    !Array.isArray(effectPool) ||
    effectPool.length === 0 ||
    effectPool.length > 256
  )
    return false;
  running.add(item);
  try {
    const context = execution(actor, item, ports);
    context.check('before-random');
    const random = ports.effects.getRandom(actor);
    context.check('before-random');
    if (typeof random !== 'function') return false;
    const draw = Reflect.apply(random, void 0, []);
    context.check('after-random');
    if (!Number.isFinite(draw) || draw < 0 || draw >= 1) return false;
    const effect = effectPool[Math.floor(draw * effectPool.length)];
    if (!effect || typeof effect.apply !== 'function' || typeof effect.id !== 'string') return false;
    context.check('before-effect');
    spent.add(item);
    const scope = effectServices(actor, effect, ports, context);
    Reflect.apply(effect.apply, effect, [actor, scope.services]);
    scope.finish();
    context.check('after-effect');
    actor.permanentBuffs.已获得效果.add(effect.id);
    context.commit(effect, 'id');
    context.rebuild();
    context.check('before-wish');
    if (ports.effects.commitWish) {
      if (ports.effects.commitWish(actor, item) !== true) stop();
    } else context.data.set('已许愿', true);
    context.check('after-wish');
    if (context.data.get('已许愿') !== true) stop();
    context.check('after-wish');
    item.效果描述 = '神龛的力量已经与你的命运交织在了一起。';
    context.check('before-notify');
    const notificationType = effect.类型 === '祝福' ? '成功' : '错误';
    ports.effects.notify(
      actor,
      `你的命运改变了！获得了${effect.类型}：【${effect.名称}】`,
      notificationType,
      false,
      4000,
    );
    context.check('after-notify');
    ports.effects.log(actor, `【神龛】${effect.描述}`, notificationType);
    context.check('after-log');
    ports.effects.render(actor);
    context.check('after-render');
    return true;
  } catch (error) {
    if (error instanceof StoppedShrineOperation) return false;
    throw error;
  } finally {
    running.delete(item);
  }
}

/** Consent data only: no executable callback or authority is serialized. Floor zero is native. */
export function isShrineView(data) {
  const text = (value, limit = 256) => typeof value === 'string' && value.length > 0 && value.length <= limit;
  if (!data || data.type !== 'shrine' || !text(data.sessionId)) return false;
  if (data.closed === true) return true;
  return (
    text(data.id) &&
    Number.isSafeInteger(data.floor) &&
    data.floor >= 0 &&
    Number.isSafeInteger(data.x) &&
    data.x >= 0 &&
    Number.isSafeInteger(data.y) &&
    data.y >= 0 &&
    text(data.title) &&
    text(data.message, 2048)
  );
}
