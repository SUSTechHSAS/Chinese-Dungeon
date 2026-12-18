export const id = 'features/items/cleansing-permanent-buffs';
export const CLEANSING_PRICE_SOURCE = '神龛价格来源';

const priceCurse = '诅咒_商店涨价';
const curseFields = Object.freeze({
  诅咒_随机掉落: '随机掉落',
  诅咒_挑战增加: '挑战波数增加',
  诅咒_怪物反伤: '怪物反伤',
  诅咒_能量流失: '能量流失',
  诅咒_商店涨价: '商店价格倍率',
  诅咒_耐久减半: null,
});
const priceFields = ['version', 'complete', 'initialPrice', 'permanentPrice'];

function priceRecord(value) {
  if (
    !value ||
    typeof value !== 'object' ||
    ![Object.prototype, null].includes(Object.getPrototypeOf(value)) ||
    Object.keys(value).length !== priceFields.length
  )
    return null;
  const descriptors = Object.getOwnPropertyDescriptors(value);
  if (priceFields.some((key) => !descriptors[key] || !Object.hasOwn(descriptors[key], 'value'))) return null;
  const record = Object.fromEntries(priceFields.map((key) => [key, descriptors[key].value]));
  if (
    record.version !== 1 ||
    typeof record.complete !== 'boolean' ||
    !Number.isFinite(record.initialPrice) ||
    !Number.isFinite(record.permanentPrice) ||
    !Number.isFinite(record.initialPrice + record.permanentPrice)
  )
    return null;
  return record;
}

function incompletePrice(actor) {
  const initialPrice = actor.initialAttributes?.商店价格倍率,
    permanentPrice = actor.permanentBuffs.商店价格倍率 ?? 0;
  // These finite placeholders carry no reconstruction authority: complete:false must always
  // refuse cleansing, including a legacy curse whose lawful price contribution is unknown.
  return {
    version: 1,
    complete: false,
    initialPrice: Number.isFinite(initialPrice) ? initialPrice : 0,
    permanentPrice: Number.isFinite(permanentPrice) ? permanentPrice : 0,
  };
}

/** Capture the lawful price before the native curse changes its aggregate permanent amount.
 * Further curses retain that baseline; a pre-existing untracked curse is never reverse guessed.
 */
export function captureCleansingPriceSource(actor) {
  const permanent = actor.permanentBuffs,
    initialPrice = actor.initialAttributes?.商店价格倍率;
  if (Object.hasOwn(permanent, CLEANSING_PRICE_SOURCE)) {
    const previous = priceRecord(permanent[CLEANSING_PRICE_SOURCE]);
    permanent[CLEANSING_PRICE_SOURCE] =
      previous && Object.is(previous.initialPrice, initialPrice) ? previous : incompletePrice(actor);
    return;
  }
  const permanentPrice = permanent.商店价格倍率 ?? 0;
  const complete =
    permanent.已获得效果 instanceof Set &&
    !permanent.已获得效果.has(priceCurse) &&
    Number.isFinite(initialPrice) &&
    Number.isFinite(permanentPrice) &&
    Number.isFinite(initialPrice + permanentPrice);
  permanent[CLEANSING_PRICE_SOURCE] = complete
    ? { version: 1, complete: true, initialPrice, permanentPrice }
    : incompletePrice(actor);
}

/** The actual native greed action changes price by 0.8. Preserve its separate lawful amount
 * after normal upgrade gains are recorded; never change the native aggregate or invent history.
 */
export function updateCleansingPriceSourceAfterUpgrade(actor, talent, beforePrice) {
  const permanent = actor.permanentBuffs;
  if (!Object.hasOwn(permanent, CLEANSING_PRICE_SOURCE)) return;
  const previous = priceRecord(permanent[CLEANSING_PRICE_SOURCE]);
  if (!previous || !Object.is(previous.initialPrice, actor.initialAttributes?.商店价格倍率)) {
    permanent[CLEANSING_PRICE_SOURCE] = incompletePrice(actor);
    return;
  }
  const afterPrice = actor.attributes.商店价格倍率;
  if (talent?.id === '贪婪本性' && Number.isFinite(beforePrice) && Object.is(afterPrice, beforePrice * 0.8)) {
    const permanentPrice = (previous.initialPrice + previous.permanentPrice) * 0.8 - previous.initialPrice;
    permanent[CLEANSING_PRICE_SOURCE] = Number.isFinite(permanentPrice)
      ? { ...previous, permanentPrice }
      : incompletePrice(actor);
  } else if (!Object.is(beforePrice, afterPrice))
    permanent[CLEANSING_PRICE_SOURCE] = { ...previous, complete: false };
}

function untrackedPrice() {
  const error = new TypeError('Price curse has no complete native source history for cleansing');
  error.code = 'UNTRACKED_PRICE_CURSE';
  return error;
}

/** Prepare without payment, callback replay or mutation. Native curse fields are distinct from
 * blessings/upgrades except price, which requires its explicitly saved lawful contribution.
 */
export function prepareCleansingPermanentBuffs(actor, effects) {
  const permanent = actor.permanentBuffs;
  if (!permanent || typeof permanent !== 'object' || !(permanent.已获得效果 instanceof Set))
    throw new TypeError('Cleansing requires a permanent-buff record with its native effect Set');
  if (!Array.isArray(effects)) throw new TypeError('Cleansing requires the native shrine effect catalog');
  const knownCurses = new Set(
    effects
      .filter((effect) => effect?.类型 === '诅咒' && typeof effect.id === 'string')
      .map((effect) => effect.id),
  );
  const buffs = structuredClone(permanent);
  buffs.已获得效果 = new Set(permanent.已获得效果);
  let removedCurse = false;
  for (const effectId of buffs.已获得效果) {
    if (!knownCurses.has(effectId)) continue;
    if (effectId === priceCurse) {
      const source = Object.hasOwn(permanent, CLEANSING_PRICE_SOURCE)
        ? priceRecord(permanent[CLEANSING_PRICE_SOURCE])
        : null;
      if (!source?.complete || !Object.is(source.initialPrice, actor.initialAttributes?.商店价格倍率))
        throw untrackedPrice();
      buffs.商店价格倍率 = source.permanentPrice;
      delete buffs[CLEANSING_PRICE_SOURCE];
    } else if (Object.hasOwn(curseFields, effectId) && curseFields[effectId] != null)
      delete buffs[curseFields[effectId]];
    buffs.已获得效果.delete(effectId);
    removedCurse = true;
  }
  return { buffs, removedCurse };
}
