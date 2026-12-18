/**
 * Actor-scoped damage effect capabilities.
 * Each capability is selected per actor, allowing cross-player damage settlement.
 */

/**
 * Create damage effect ports for an actor.
 * Unlike the local adapter, these capabilities are assembled by actor identity.
 *
 * @param {Object} actor - The target actor receiving damage
 * @param {Object} effects - Effect capability selectors
 * @returns {Object} Actor-scoped effect ports
 */
export function createActorDamageEffects(actor, effects) {
  return {
    isInvulnerable: () => effects.isInvulnerable(actor),
    getRandom: () => effects.getRandom(actor),
    getLog: () => effects.getLog(actor),
    getNotify: () => effects.getNotify(actor),
    getFloatingText: () => effects.getFloatingText(actor),
    getRefreshEquipment: () => effects.getRefreshEquipment(actor),
    getDestroyItem: () => effects.getDestroyItem(actor),
    getUpdateVictory: () => effects.getUpdateVictory(actor),
    getCanMove: () => effects.getCanMove(actor),
    getLanding: () => effects.getLanding(actor),
    getRefreshViewport: () => effects.getRefreshViewport(actor),
    getDeath: () => effects.getDeath(actor),
    getRestoreChallengeArea: () => effects.getRestoreChallengeArea(actor),
    getItemName: (_actor, item) => effects.getItemName(actor, item),
    getArmorDefense: (_actor, item) => effects.getArmorDefense(actor, item),
    getPetDefense: (_actor, item) => effects.getPetDefense(actor, item),
    getChallengeReward: (_actor, item) => effects.getChallengeReward(actor, item),
    getGameMode: () => effects.getGameMode(actor),
    isKnockbackEnabled: () => effects.isKnockbackEnabled(actor),
    isExtremeMode: () => effects.isExtremeMode(actor),
    canInterruptAutoMove: () => effects.canInterruptAutoMove(actor),
    interruptAutoMove: () => effects.interruptAutoMove(actor),
  };
}
