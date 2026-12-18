/**
 * ui/inventory/equipment-input
 * Equipment bar wiring: swipe gestures on the bar, per-slot click/touch/context menu, and the
 * slot activation that separates equipped scrolls from everything else.
 */
import { toggleEquippedScroll } from '../../features/inventory/equipment-page.js';

const swipeThreshold = 50;
const slideDelta = 20;

const outdated = (event, startedAt) =>
  Number.isFinite(startedAt) && Number.isFinite(event?.timeStamp) && event.timeStamp < startedAt;
const changedTouch = (event, identifier, startedAt) =>
  !outdated(event, startedAt) &&
  Array.from(event?.changedTouches ?? []).find((touch) => touch.identifier === identifier);
const activeTouch = (event, identifier, startedAt) =>
  !outdated(event, startedAt) &&
  Array.from(event?.touches ?? []).find((touch) => touch.identifier === identifier);

function captureGesture(ports, touch) {
  const actor = ports.actor,
    input = ports.input,
    page = ports.displayedPage ?? actor.equipmentPage,
    size = actor.equipmentPageSize,
    current = ports.captureGestureInput?.() ?? (() => true);
  return {
    actor,
    input,
    page,
    size,
    identifier: touch.identifier,
    startX: touch.clientX,
    startY: touch.clientY,
    current: () =>
      ports.actor === actor &&
      ports.input === input &&
      (ports.displayedPage ?? actor.equipmentPage) === page &&
      actor.equipmentPageSize === size &&
      !ports.isGestureInputBlocked?.() &&
      current(),
  };
}

function slotItemElement(ports, slot) {
  return slot.querySelector('.物品条目');
}

/** Equipped scrolls toggle activation; every other item goes through the equip-slot rule. */
export function activateEquipmentSlot(ports, slot, slotNumber) {
  const 当前物品 = ports.actor.equipment.get(slotNumber);
  if (!当前物品) return;
  if (ports.isGestureInputBlocked?.()) return false;
  if (ports.itemRequestsReady === false) return false;
  if (ports.authoritativeItems === true)
    return Reflect.apply(ports.effects.getUseEquippedSlot(ports.actor), undefined, [slotNumber]);

  if (当前物品 instanceof ports.types.卷轴类) {
    toggleEquippedScroll(ports, 当前物品, {
      flash: () => {
        const 物品元素 = slotItemElement(ports, slot);
        if (物品元素) 物品元素.classList.add('卷轴闪烁');
      },
      unflash: () => {
        const 物品元素 = slotItemElement(ports, slot);
        if (物品元素) 物品元素.classList.remove('卷轴闪烁');
      },
    });
  } else {
    Reflect.apply(ports.effects.getUseEquippedSlot(ports.actor), undefined, [slotNumber]);
  }
}

function bindSwipe(ports, bar) {
  let active = null;
  const close = (ticket) => {
    if (active !== ticket) return;
    active = null;
    ticket.offBlur?.();
    if (ports.input !== ticket.input) return;
    // Pure view cleanup, not equipment activation or a page-change command.
    ticket.input.触摸起始X = 0;
    ticket.input.触摸移动X = 0;
    ports.dragging = false;
  };
  ports.dom.on(
    bar,
    'touchstart',
    (e) => {
      const touch = Array.from(e.changedTouches ?? e.touches ?? [])[0];
      if (!touch || ports.isGestureInputBlocked?.()) return;
      if (active) close(active);
      const ticket = captureGesture(ports, touch);
      ticket.startedAt = e.timeStamp;
      active = ticket;
      ticket.offBlur = ports.dom.on(ports.window, 'blur', () => close(ticket));
      ports.input.触摸起始X = touch.clientX;
      ports.input.触摸移动X = touch.clientX;
      ports.dragging = false;
    },
    { passive: true },
  );

  // Once the gesture is a page swipe, the browser must not also run its own horizontal gesture:
  // v1535 left this listener passive, so a rightward swipe on a phone also navigated back out of
  // the game (bugfix audit equipment-swipe-navigation).
  ports.dom.on(
    bar,
    'touchmove',
    (e) => {
      const ticket = active,
        touch = ticket && activeTouch(e, ticket.identifier, ticket.startedAt);
      if (!ticket || !touch) return;
      if (!ticket.current()) return close(ticket);
      ports.input.触摸移动X = touch.clientX;
      const deltaX = touch.clientX - ticket.startX;
      if (Math.abs(deltaX) > slideDelta) {
        ports.dragging = true;
      }
      if (ports.dragging && e.cancelable) e.preventDefault();
    },
    { passive: false },
  );

  ports.dom.on(bar, 'touchend', (event) => {
    const ticket = active;
    if (!ticket || !changedTouch(event, ticket.identifier, ticket.startedAt)) return;
    const commit = ticket.current() && ports.dragging,
      deltaX = ticket.input.触摸移动X - ticket.startX;
    close(ticket);
    if (!commit) return;
    if (deltaX < -swipeThreshold) {
      Reflect.apply(ports.effects.getSwitchPage(ports.actor), undefined, [1]);
    } else if (deltaX > swipeThreshold) {
      Reflect.apply(ports.effects.getSwitchPage(ports.actor), undefined, [-1]);
    }
  });

  ports.dom.on(bar, 'touchcancel', (event) => {
    if (active && changedTouch(event, active.identifier, active.startedAt)) close(active);
  });
}

export function bindEquipmentInput(ports) {
  const 装备栏元素 = ports.document.querySelector('.装备栏');

  if ('ontouchstart' in ports.window && 装备栏元素) {
    bindSwipe(ports, 装备栏元素);
  }

  ports.document.querySelectorAll('.装备槽').forEach((槽位, index) => {
    let active = null;
    const close = (ticket) => {
      if (active !== ticket) return;
      active = null;
      for (const off of ticket.off) if (typeof off === 'function') off();
    };
    ports.dom.on(
      槽位,
      'touchstart',
      (event) => {
        const touch = Array.from(event.changedTouches ?? event.touches ?? [])[0];
        if (!touch || ports.isGestureInputBlocked?.()) return;
        if (active) close(active);
        const ticket = captureGesture(ports, touch);
        ticket.startedAt = event.timeStamp;
        ticket.slot = ticket.page * ticket.size + index + 1;
        ticket.item = ticket.actor.equipment.get(ticket.slot);
        ticket.id = ticket.item?.唯一标识;
        ticket.moved = false;
        ticket.off = [];
        active = ticket;
        ticket.off.push(
          ports.dom.on(槽位, 'touchmove', (move) => {
            if (active !== ticket) return;
            const selected = activeTouch(move, ticket.identifier, ticket.startedAt);
            if (
              selected &&
              (Math.abs(selected.clientX - ticket.startX) > slideDelta ||
                Math.abs(selected.clientY - ticket.startY) > slideDelta)
            )
              ticket.moved = true;
          }),
        );
        ticket.off.push(
          ports.dom.on(槽位, 'touchend', (end) => {
            if (active !== ticket || !changedTouch(end, ticket.identifier, ticket.startedAt)) return;
            const item = ticket.actor.equipment.get(ticket.slot);
            const sameItem = ticket.id == null ? item === ticket.item : item?.唯一标识 === ticket.id;
            const commit = ticket.current() && !ticket.moved && !ports.dragging && sameItem;
            close(ticket); // retire before use; a duplicated ending cannot use the item twice.
            if (commit) activateEquipmentSlot(ports, 槽位, ticket.slot);
          }),
        );
        ticket.off.push(
          ports.dom.on(槽位, 'touchcancel', (cancel) => {
            if (changedTouch(cancel, ticket.identifier, ticket.startedAt)) close(ticket);
          }),
        );
        ticket.off.push(ports.dom.on(ports.window, 'blur', () => close(ticket)));
      },
      { passive: true },
    );

    if (!('ontouchstart' in ports.window)) {
      ports.dom.on(槽位, 'contextmenu', (e) => {
        e.preventDefault();
        if (ports.isGestureInputBlocked?.()) return;
        Reflect.apply(ports.effects.getUnequipSlot(ports.actor), undefined, [
          (ports.displayedPage ?? ports.actor.equipmentPage) * ports.actor.equipmentPageSize + (index + 1),
        ]);
      });
      ports.dom.on(槽位, 'click', () => {
        activateEquipmentSlot(
          ports,
          槽位,
          (ports.displayedPage ?? ports.actor.equipmentPage) * ports.actor.equipmentPageSize + (index + 1),
        );
      });
    }
  });
}
