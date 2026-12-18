export function getAcquisitionWindowElement(document) {
  return document.getElementById('收购窗口');
}

export function getMerchantWindowElement(document) {
  return document.getElementById('交易窗口');
}

export function closeAcquisitionWindow(actor, ports) {
  const window = ports.getAcquisitionWindow(actor);
  window.classList.add('关闭中');
  ports.schedule(
    actor,
    () => {
      window.style.display = 'none';
      window.classList.remove('关闭中');
      ports.adjustMovement(actor, -1);
      ports.restoreGameFocus?.(actor, window);
    },
    300,
  );
  ports.setInteraction(actor, false);
  ports.setCurrentNpc(actor, null);
}

export function closeMerchantWindow(actor, ports) {
  const window = ports.getMerchantWindow(actor);
  window.classList.add('关闭中');
  ports.schedule(
    actor,
    () => {
      ports.getMerchantWindow(actor).style.display = 'none';
      ports.adjustMovement(actor, -1);
      ports.restoreGameFocus?.(actor, window);
    },
    300,
  );
  ports.setCurrentNpc(actor, null);
  ports.setInteraction(actor, false);
}

export function hideMerchantWindow(document) {
  document.getElementById('交易窗口').style.display = 'none';
}
