import { getItemOwner, assertItemOwner } from '../items/ownership.js';
import { createActorStatusType } from '../player/actor-status-effect.js';
import {
  getFinalWeaponAttackRange,
  getFinalWeaponCooldown,
  getWeaponAttackPower,
  getWeaponDurabilityCost,
} from './weapon-stats.js';

/** Assemble weapon capabilities; status is required only by owner-aware status strategies. */
export function createWeaponPorts(actor, world, data, effects, status, { legacyLocalStats = false } = {}) {
  let ports;
  const statsScope = (item) => ({
    actor,
    item,
    ports,
    check: () => assertItemOwner(actor, item),
  });
  ports = {
    status,
    getPlayerAttributes: () => actor.attributes,
    getPlayer: () => actor.position,
    // Local entity entry points retain subtype overrides; explicit feature scopes use these rules directly.
    getWeaponAttackPower: (item) =>
      legacyLocalStats ? item.攻击力 : getWeaponAttackPower(item, statsScope(item)),
    getFinalWeaponAttackRange: (item) =>
      legacyLocalStats ? item.最终攻击范围 : getFinalWeaponAttackRange(item, statsScope(item)),
    getFinalWeaponCooldown: (item) =>
      legacyLocalStats ? item.最终冷却回合 : getFinalWeaponCooldown(item, statsScope(item)),
    getWeaponDurabilityCost: (item) =>
      legacyLocalStats ? item.耐久消耗 : getWeaponDurabilityCost(item, statsScope(item)),
    // Magnet-specific actor/inventory/UI capabilities. These stay explicit so a
    // bound weapon never reaches through the runtime singleton for a different
    // player's resources or presentation surface.
    getSpendEnergy: () => effects.getSpendEnergy(actor),
    getInventory: () => effects.getInventory(actor),
    getInventoryCapacity: () => effects.getInventoryCapacity(actor),
    getCollectItem: () => effects.getCollectItem(actor),
    getDocument: () => effects.getDocument(actor),
    getCanvas: () => effects.getCanvas(actor),
    getEffectsContainer: () => effects.getEffectsContainer(actor),
    getBackpackButton: () => effects.getBackpackButton(actor),
    getIconHTML: () => effects.getIconHTML(actor),
    getCreateItemAnimation: () => effects.getCreateItemAnimation(actor),
    getCellSize: () => effects.getCellSize(actor),
    getCameraX: () => effects.getCameraX(actor),
    getCameraY: () => effects.getCameraY(actor),
    getOptionalGlobal: (name) => effects.getOptionalGlobal(actor, name),
    getMovementHistory: () => actor.movementHistory,
    getBuffType: (name) => data.buffTypes[name],
    getIron: () => data.materials.铁质,
    getEffectColor: (name) => data.effectColors[data.effectNames[name]],
    getEffectIcon: (name) => effects.getEffectIcon(actor, name),
    getCell: (x, y) => world.dungeon[y][x],
    getDungeon: () => world.dungeon,
    getSize: () => world.size,
    getCellTypes: () => data.cellTypes,
    getMonsterCellType: () => data.cellTypes.怪物,
    getActiveMonsterState: () => data.monsterStates.活跃,
    getAllMonsters: () => world.monsters,
    getEnvironmentType: (name) => data.environments[name],
    getArchmageType: () => effects.getArchmageType(actor),
    getMonsterStatuses: () => world.monsterStatuses,
    getGridPath: () => effects.getGridPath(actor),
    getLineOfSight: () => effects.getLineOfSight(actor),
    getRandom: () => effects.getRandom(actor),
    getLog: () => effects.getLog(actor),
    getNotify: () => effects.getNotify(actor),
    getInitialEnergy: () => effects.getInitialEnergy(actor),
    getShowHUD: () => effects.getShowHUD(actor),
    getDestroyItem: () => effects.getDestroyItem(actor),
    getRefreshInventory: () => effects.getRefreshInventory(actor),
    getRefreshEquipment: () => effects.getRefreshEquipment(actor),
    getCellEffect: () => effects.getCellEffect(actor),
    getSetTimeout: () => effects.getSetTimeout(actor),
    getCloneItem: () => effects.getCloneItem(actor),
    getBaseItemName: () => effects.getBaseItemName(actor),
    getWeaponName: (item) => {
      if (typeof effects.getWeaponName !== 'function') throw new TypeError('Missing weapon name capability');
      return effects.getWeaponName(actor, item);
    },
    getTargetDamage: (target) => effects.getTargetDamage(actor, target),
    getKnockbackMethod: (target, name) => effects.getKnockbackMethod(actor, target, name),
    getCanStep: () => effects.getCanStep(actor),
    getStraightPath: () => effects.getStraightPath(actor),
    getQuickLine: () => effects.getQuickLine(actor),
    getPositionAvailable: () => effects.getPositionAvailable(actor),
    getEntityType: (name) => effects.getEntityType(actor, name),
    getEntityMethod: (entity, name) => effects.getEntityMethod(actor, entity, name),
    getDraw: () => effects.getDraw(actor),
    getPlaceItem: () => effects.getPlaceItem(actor),
    getIgniteSmoke: () => effects.getIgniteSmoke(actor),
    getWorldTimers: () => world.timers,
    getWorldTimersWriter: () => effects.getWorldTimersWriter(actor),
    // Required for owned domains: select an actor/pet-aware constructor, not the legacy singleton.
    getStatusType: () => effects.getStatusType(actor),
    isFireSuppressed: () => world.weather.includes('严寒'),
    canBurn: (target) =>
      world.dungeon[target.y]?.[target.x]?.环境 !== data.environments.水 &&
      world.dungeon[target.y]?.[target.x]?.环境 !== data.environments.血水,
  };
  return ports;
}

/** Special weapons create real owner-bound statuses; a missing domain never selects legacy state. */
export function getWeaponStatusType(item, scope) {
  const { actor } = scope;
  assertItemOwner(actor, item);
  const { ports } = scope;
  if (!getItemOwner(item)) {
    const Status = ports.getStatusType();
    assertItemOwner(actor, item);
    return Status;
  }
  const status = ports.status;
  assertItemOwner(actor, item);
  if (!status || typeof status !== 'object') throw new TypeError('Missing owned weapon status domain');
  if (typeof ports.getOwnedStatusType === 'function') {
    const Type = ports.getOwnedStatusType();
    // Native fear-wand entry points retain a flat { actor, ports } context.
    scope.check?.();
    assertItemOwner(actor, item);
    return Type;
  }
  return createActorStatusType(actor, status);
}
