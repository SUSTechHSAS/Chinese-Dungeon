import { prepareCleansingPermanentBuffs } from './cleansing-permanent-buffs.js';

/** The cleansing-stone workflow is actor-owned even though the object is world placed. */
function assertActor(actor, ports) {
  if (!actor || typeof ports.assertActor !== 'function')
    throw new TypeError('Cleansing stone operation requires an explicit actor');
  ports.assertActor(actor);
}

export function tryInteractCleansingStone(actor, item, ports) {
  assertActor(actor, ports);
  if (item.自定义数据.get('已使用')) {
    ports.effects.notify(actor, '石砚中的清水已经浑浊，失去了力量。', '信息');
    return false;
  }

  const current = ports.capture?.(actor, item, 'confirm') ?? (() => true);
  let pending = true;
  ports.effects.confirm(actor, '你确定要用这方石砚洗涤自身吗？<br>这会移除神龛和药水带来的负面效果', () => {
    if (!pending || !current()) return false;
    pending = false;
    return useCleansingStone(actor, item, ports);
  });
  return true;
}

export function useCleansingStone(actor, item, ports) {
  assertActor(actor, ports);
  if (item.自定义数据.get('已使用')) return false;

  const current = ports.capture?.(actor, item, 'use') ?? (() => true);
  let prepared;
  try {
    prepared = prepareCleansingPermanentBuffs(actor, ports.data.getShrineEffects());
  } catch (error) {
    if (error.code !== 'UNTRACKED_PRICE_CURSE') throw error;
    ports.effects.notify(actor, '旧记录缺少可核验的商店诅咒来源，暂时无法安全净化；石砚未消耗。', '错误');
    return false;
  }
  const { buffs, removedCurse } = prepared;
  if (!current()) return false;
  if (ports.effects.consumeStone) {
    if (ports.effects.consumeStone(actor, item) !== true) return false;
  } else item.自定义数据.set('已使用', true);
  if (!current()) return false;

  // Status-source removal may rely on the current attribute graph. Retire it before our one
  // native attribute rebuild; never replay blessings from the lossy set of effect IDs.
  for (const status of [...actor.statuses]) {
    if (!current()) return false;
    if (!['中毒', '缓慢', '腐蚀', '眩晕', '火焰', '恐惧', '牵制'].includes(status.类型)) continue;
    ports.effects.removeStatus(actor, status);
    if (!current()) return false;
  }
  if (ports.effects.commitPermanentBuffs) {
    if (ports.effects.commitPermanentBuffs(actor, buffs) !== true) return false;
  } else actor.permanentBuffs = buffs;
  ports.effects.applyPermanentBuffs(actor);
  if (!current()) return false;

  const color = ports.data.getColorTableLength();
  if (!current()) return false;
  item.效果描述 = '石砚中的清水已经浑浊，失去了力量。';
  item.颜色索引 = color;

  if (removedCurse) {
    ports.effects.notify(actor, '一阵清明流过全身，你感到了身上的诅咒之力已然消散。', '成功');
  } else {
    ports.effects.notify(actor, '清水洗涤了你的尘埃。', '信息');
  }
  if (!current()) return false;
  ports.effects.render(actor);
  return true;
}

/** A consent token is data, never a callback or authority to cleanse another player. */
export function isCleansingStoneView(data) {
  const text = (value, limit = 256) => typeof value === 'string' && value.length > 0 && value.length <= limit;
  if (!data || data.type !== 'cleansingStone' || !text(data.sessionId)) return false;
  if (data.closed === true) return true;
  return (
    text(data.id) &&
    Number.isSafeInteger(data.floor) &&
    Number.isSafeInteger(data.x) &&
    data.x >= 0 &&
    Number.isSafeInteger(data.y) &&
    data.y >= 0 &&
    text(data.title) &&
    text(data.message, 2048)
  );
}
