/**
 * Slot elements are numbered per page (装备槽1…pageSize). v1535 looked them up by the absolute slot
 * number, so a slot past the first page threw and a first-page number animated the wrong cell.
 * Off-page slots have nothing visible to animate.
 */
export function animateEquipmentSlot(document, slot, schedule, page = 0, pageSize = Infinity) {
  if (Math.floor((slot - 1) / pageSize) !== page) return;
  const element = document.getElementById(`装备槽${((slot - 1) % pageSize) + 1}`);
  if (!element) return;
  element.style.transform = 'scale(0.95)';
  schedule(() => (element.style.transform = 'scale(1)'), 200);
}
