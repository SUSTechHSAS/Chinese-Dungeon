import { countInventoryGold, deductInventoryGold } from '../features/inventory/currency.js';
import { getLocalActor } from './actor-directory.js';

/** Display/admission balance includes hidden stacks; it is not the spendable balance. */
export function countLocalInventoryGold(runtime) {
  return countInventoryGold(getLocalActor(runtime), () => runtime.types.金币);
}

/** Legacy local entry only; actor workflows call the inventory operation directly. */
export function deductLocalInventoryGold(runtime, amount) {
  return deductInventoryGold(getLocalActor(runtime), amount, () => runtime.types.金币);
}
