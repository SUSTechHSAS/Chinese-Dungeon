/** Local equipment transitions shared by inventory controls and legacy scroll buttons. */
export function equipmentButtonColor(equipped) {
  return equipped ? '#f44336' : '#FF9800';
}

export function toggleEquipment(
  item,
  notify,
  fullMessage = '槽位已满',
  actor = null,
  isActorEquipment = () => false,
) {
  if (item.已装备) {
    const unequip = item.取消装备;
    if (actor != null && isActorEquipment(item)) Reflect.apply(unequip, item, [actor]);
    else Reflect.apply(unequip, item, []);
    notify('已卸下', '成功');
    return 'unequipped';
  }
  const equip = item.装备;
  const equipped =
    actor != null && isActorEquipment(item)
      ? Reflect.apply(equip, item, [actor])
      : Reflect.apply(equip, item, []);
  if (equipped) {
    notify('已装备', '成功');
    return 'equipped';
  }
  notify(fullMessage, '错误');
  return 'full';
}

/** The button and context-menu routes share animation/refresh ordering. */
export function presentInventoryEquipmentToggle(item, element, ports, fullMessage) {
  const result = toggleEquipment(item, ports.notify, fullMessage, ports.actor, ports.isActorEquipment);
  if (result === 'unequipped') {
    ports.refreshEquipment();
  } else if (result === 'equipped') {
    ports.refreshInventory();
    ports.animate(element, item);
    ports.finishEquip();
  }
}

/** Scrolls historically send online actions AND apply locally; inventory controls do not. */
export function createScrollEquipmentHandler(item, element, ports) {
  let requesting = false;
  return (event) => {
    if (requesting) return false;
    event.stopPropagation();
    item.isActive = true;
    element.classList.add('active');
    ports.getEntries().forEach((entry) => {
      if (entry !== element && entry.__物品实例) {
        entry.classList.remove('active');
        entry.__物品实例.isActive = false;
      }
    });
    if (ports.requestAuthoritativeEquip) {
      requesting = true;
      try {
        const requested = ports.requestAuthoritativeEquip(item);
        if (requested !== undefined) return requested;
      } finally {
        requesting = false;
      }
    }
    ports.sendIfOnline(item);
    toggleEquipment(item, ports.notify, '装备槽已满！');
    item.装备按钮.style.background = equipmentButtonColor(item.已装备);
    ports.refreshEquipment();
    ports.refreshInventory();
    ports.hideTooltip();
  };
}
