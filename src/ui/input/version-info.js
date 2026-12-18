/** Own the version-label developer-unlock interaction over explicit ports. */
export function getVersionInfoElement(document) {
  return document.getElementById('版本信息');
}

export function bindVersionInfo(ports) {
  const element = ports.getElement();
  if (!element) return;

  element.style.cursor = 'pointer';
  ports.on(element, 'click', () => {
    if (ports.canUnlockDeveloper?.() === false) return;
    ports.incrementClickCount();
    if (ports.getClickCount() >= 7 && !ports.isDeveloperMode()) {
      if (ports.setDeveloperMode(true) === false) return;
      ports.notify('开发者模式已开启！', '成功', true);
      element.style.color = '#4caf50';
      element.style.fontWeight = 'bold';
      element.textContent += ' (Dev)';
    } else if (!ports.isDeveloperMode()) {
      const remaining = 7 - ports.getClickCount();
      if (remaining <= 3) ports.notify(`再点击 ${remaining} 次即可开启开发者模式。`, '信息');
      ports.animate(
        element,
        { scale: 1.2 },
        {
          scale: 1,
          duration: 0.3,
          ease: 'elastic.out(1, 0.5)',
        },
      );
    }
  });
}
