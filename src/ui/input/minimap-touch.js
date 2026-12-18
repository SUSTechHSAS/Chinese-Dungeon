function requireCapability(ports, name) {
  if (typeof ports?.[name] !== 'function') throw new TypeError(`Missing minimap touch capability: ${name}`);
  return ports[name];
}

export function createMinimapTouchDocumentPorts(getDocument) {
  return {
    get document() {
      return getDocument();
    },
    querySelector: (selector) => getDocument().querySelector(selector),
    getElementById: (id) => getDocument().getElementById(id),
  };
}

export function bindMinimapTouch(ports) {
  const on = requireCapability(ports, 'on');
  const getInnerWidth = requireCapability(ports, 'getInnerWidth');
  const querySelector = requireCapability(ports, 'querySelector');
  const getElementById = requireCapability(ports, 'getElementById');

  on(ports.document, 'touchstart', (_event) => {
    if (getInnerWidth() >= 769) return;
    const isBackpackVisible = querySelector('.背包弹窗.显示中');
    if (isBackpackVisible && getElementById('浮动提示框').style.display !== 'none') {
      getElementById('浮动提示框').style.display = 'none';
    }
  });
}
