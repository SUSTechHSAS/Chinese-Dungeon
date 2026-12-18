export function resetTutorialPlayer(actor, ports) {
  actor.inventoryCapacity = 12;
  if (actor.activeScrolls.size > 0) {
    actor.activeScrolls.forEach((scroll) => {
      actor.activeScrolls.delete(scroll);
      Reflect.apply(ports.effects.getUnequipScroll(actor, scroll), scroll, []);
    });
  }

  actor.attributes = { ...actor.initialAttributes };
  actor.inventory.clear();
  actor.equipment.clear();
  actor.statuses.forEach((status) => {
    Reflect.apply(ports.effects.getRemoveStatus(actor, status), status, []);
  });
  actor.statuses = [];
  actor.attributes.当前生命值 = ports.settings.initialHealth;
  actor.attributes.当前能量值 = ports.settings.initialEnergy;

  Reflect.apply(ports.effects.getRefreshEquipment(actor), void 0, []);
  Reflect.apply(ports.effects.getRefreshInventory(actor), void 0, []);
  Reflect.apply(ports.effects.getApplyProfession(actor), void 0, [actor.profession]);
  if (ports.settings.developerMode) {
    try {
      Reflect.apply(ports.effects.getCollectItem(actor), void 0, [new ports.types.debugTool({}), true]);
    } catch (error) {}
  }
}
