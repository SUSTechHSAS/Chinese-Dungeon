import { isPlayerContext } from '../features/player/context.js';
import { calculateAcquisitionPrice, calculateMerchantPrice } from '../features/trading/quotes.js';
import { getLocalActor } from './actor-directory.js';

export function quoteMerchantItemPrice(runtime, merchant, item, actor = null) {
  const local = getLocalActor(runtime);
  const selectedActor = actor ?? local;
  if (!isPlayerContext(selectedActor))
    throw new TypeError('Merchant quote requires an explicit player actor');
  if (selectedActor !== local && runtime.players?.require(selectedActor.id) !== selectedActor)
    throw new TypeError(`Merchant quote actor is not registered in this runtime: ${selectedActor.id}`);

  return calculateMerchantPrice(selectedActor, merchant, item, {
    random: () => runtime.state.game.prng.call(void 0),
    getPriceMultiplier: (owner) => owner.attributes.商店价格倍率,
  });
}

export function quoteExplorerAcquisitionPrice(runtime, item, requirement) {
  return calculateAcquisitionPrice(item, requirement, {
    random: () => runtime.state.game.prng.call(void 0),
    isScroll: (selected) => selected instanceof runtime.types.卷轴类,
    isPet: (selected) => selected instanceof runtime.types.宠物,
  });
}
