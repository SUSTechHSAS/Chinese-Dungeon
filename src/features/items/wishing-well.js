/**
 * Actor-aware wishing-well interaction and reward settlement.
 * The world object remains shared; inventory and confirmation capabilities are explicit.
 */
export const id = 'features/items/wishing-well';
const activeWells = new WeakMap();

function assertActor(actor, ports) {
  if (!actor || typeof ports?.assertActor !== 'function')
    throw new TypeError('Wishing well operation requires an explicit actor');
  ports.assertActor(actor);
}

export function selectWishingWellOfferings(actor, ports) {
  return [...actor.inventory.values()].filter((item) => {
    ports.inventory.assertOwner(actor, item);
    return !item.已装备 && !item.是否隐藏 && ports.types.isEquipment(item);
  });
}

function randomValue(actor, ports) {
  const value = Reflect.apply(ports.effects.getRandom(actor), void 0, []);
  if (!Number.isFinite(value) || value < 0 || value >= 1)
    throw new RangeError('Invalid wishing-well random value');
  return value;
}

/** Pin the confirmation's original graph, not just the array of item objects. */
export function captureWishingWellOfferings(actor, well, offerings, ports) {
  const inventory = actor.inventory,
    equipment = actor.equipment,
    attributes = actor.attributes,
    position = actor.position,
    origin = { ...position },
    data = well.自定义数据,
    id = well.唯一标识;
  const extra = ports.capture?.(actor, well) ?? (() => true);
  return () => {
    if (
      !(
        actor.inventory === inventory &&
        actor.equipment === equipment &&
        actor.attributes === attributes &&
        actor.position === position &&
        position.x === origin.x &&
        position.y === origin.y &&
        well.自定义数据 === data &&
        well.唯一标识 === id &&
        extra() &&
        Array.isArray(offerings) &&
        offerings.length > 0 &&
        new Set(offerings).size === offerings.length
      )
    )
      return false;
    const equipped = new Set(equipment?.values() ?? []);
    return offerings.every((item) => {
      ports.inventory.assertOwner(actor, item);
      return (
        item &&
        inventory.get(item.唯一标识) === item &&
        !item.已装备 &&
        !item.是否隐藏 &&
        ports.types.isEquipment(item) &&
        !equipped.has(item)
      );
    });
  };
}

const text = (value) => typeof value === 'string' && value.length > 0 && value.length <= 256;
export function isWishingWellView(data) {
  if (data?.type !== 'wishingWell' || !text(data.sessionId)) return false;
  if (data.closed === true) return true;
  return (
    text(data.id) &&
    text(data.title) &&
    typeof data.message === 'string' &&
    data.message.length <= 1000 &&
    Number.isSafeInteger(data.floor) &&
    Number.isSafeInteger(data.x) &&
    data.x >= 0 &&
    Number.isSafeInteger(data.y) &&
    data.y >= 0 &&
    Array.isArray(data.items) &&
    data.items.length > 0 &&
    data.items.length <= 4096 &&
    data.items.every(
      (item) =>
        text(item?.itemId) && text(item.name) && typeof item.icon === 'string' && item.icon.length <= 64,
    ) &&
    new Set(data.items.map((item) => item.itemId)).size === data.items.length
  );
}

export function tryInteractWishingWell(actor, item, ports) {
  assertActor(actor, ports);
  if (item.自定义数据.get('已使用')) {
    ports.effects.notify(actor, '井水已经干涸了。', '信息');
    return false;
  }

  const offerings = selectWishingWellOfferings(actor, ports);
  if (offerings.length === 0) {
    ports.effects.notify(actor, '背包里没有闲置的装备可以投入！', '错误');
    return false;
  }

  const current = captureWishingWellOfferings(actor, item, offerings, ports);
  let pending = true;
  ports.effects.confirm(
    actor,
    '你确定要向井中投入一件随机装备吗？<br>它可能变得更强，也可能永远消失。',
    () => {
      if (!pending) return false;
      pending = false;
      return current() ? ports.effects.executeWish(actor, item, offerings) : false;
    },
    offerings,
  );
  return true;
}

export function executeWishingWell(actor, item, offerings, ports) {
  assertActor(actor, ports);
  if (item.自定义数据.get('已使用') || activeWells.has(item)) return { used: false, code: 'WELL_USED' };
  const current = captureWishingWellOfferings(actor, item, offerings, ports);
  if (!current()) return { used: false, code: 'STALE_OFFERING' };
  const data = item.自定义数据,
    oldUsed = data.get('已使用'),
    description = item.效果描述;
  let transaction = null,
    delivered = false,
    committed = false;
  const restore = () => {
    const restored = transaction ? transaction.rollback() : !delivered && current();
    if (restored && item.自定义数据 === data) {
      data.set('已使用', oldUsed);
      item.效果描述 = description;
    }
  };
  activeWells.set(item, true);
  try {
    const offering = offerings[Math.floor(randomValue(actor, ports) * offerings.length)];
    if (!current()) return { used: false, code: 'STALE_OFFERING' };
    const offeringId = String(offering.唯一标识);
    transaction = ports.beginSettlement?.(actor, item, offering) ?? null;
    const settlement = transaction?.ports ?? ports;
    data.set('已使用', true);
    item.效果描述 = '一口干枯的井。';
    const won = randomValue(actor, settlement) < 0.6;
    if (won) {
      const reward = settlement.inventory.clone(actor, offering);
      reward.强化 = true;
      if (reward.自定义数据.has('基础攻击力'))
        reward.自定义数据.set('基础攻击力', reward.自定义数据.get('基础攻击力') + 2);
      if (reward.自定义数据.has('防御力'))
        reward.自定义数据.set('防御力', reward.自定义数据.get('防御力') + 1);
      if (settlement.inventory.collect(actor, reward, true)) {
        delivered = true;
        settlement.effects.notify(actor, `井水泛起金光！${reward.获取名称()} 浮了上来！`, '成功');
      } else if (settlement.inventory.place(actor, reward, actor.position.x, actor.position.y)) {
        delivered = true;
        settlement.effects.notify(actor, `背包已满，${reward.获取名称()} 掉在了地上！`, '成功');
      } else {
        restore();
        return { used: false, code: 'NO_REWARD_SPACE' };
      }
      settlement.effects.planCellEffect(actor, [{ x: item.x, y: item.y }], 'FFD700');
    } else {
      settlement.effects.notify(actor, '井水溅起一阵水花，然后归于平静...', '错误');
      settlement.effects.planCellEffect(actor, [{ x: item.x, y: item.y }], '555555');
    }
    if (
      settlement.inventory.destroy(actor, offering.唯一标识, true) === false ||
      transaction?.commit() === false
    ) {
      restore();
      return { used: false, code: 'DISPOSAL_REFUSED' };
    }
    committed = true;
    settlement.effects.render(actor);
    return { used: true, won, offeringId, ...(transaction?.receipt?.() ?? {}) };
  } catch (error) {
    if (!committed) restore();
    throw error;
  } finally {
    activeWells.delete(item);
  }
}
