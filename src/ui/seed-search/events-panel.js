/**
 * Own seed-search control initialization and event binding over explicit UI ports.
 * The application adapter supplies runtime view and rule capabilities.
 */
export function getSeedSearchElement(id, document) {
  return document.getElementById(id);
}

export function bindSifterButton(ports) {
  if (ports.view.sifterButton) {
    ports.on(ports.view.sifterButton, 'click', ports.openWindow);
  }
}

export function bindCloseSifterButton(ports) {
  if (ports.view.closeSifterButton) {
    ports.on(ports.view.closeSifterButton, 'click', ports.closeWindow);
  }
}

export function bindStartSiftingButton(ports) {
  if (ports.view.startSiftingButton) {
    ports.on(ports.view.startSiftingButton, 'click', ports.startSifting);
  }
}

export function bindCancelSiftingButton(ports) {
  if (ports.view.cancelSiftingButton) {
    ports.on(ports.view.cancelSiftingButton, 'click', () => ports.cancelSifting());
  }
}
