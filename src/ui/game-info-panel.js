export function getGameTitleElement(document) {
  return document.getElementById('游戏标题');
}

export function getGameInfoOverlayElement(document) {
  return document.getElementById('gameInfoOverlay');
}

export function getCloseGameInfoButtonElement(document) {
  return document.getElementById('closeGameInfoBtn');
}

export function showGameInfo(ports) {
  const overlay = ports.getOverlay();
  if (!overlay) return;

  overlay.style.display = 'flex';
  ports.requestFrame(() => {
    overlay.classList.add('show');
  });
}

export function hideGameInfo(ports) {
  const overlay = ports.getOverlay();
  if (!overlay) return;

  overlay.classList.remove('show');
  ports.schedule(() => {
    overlay.style.display = 'none';
  }, 300);
}

export function bindGameInfoTitle(ports) {
  const title = ports.getTitle();
  if (!title) return;

  ports.on(title, 'click', ports.getShow());
  title.style.cursor = 'pointer';
}

export function bindGameInfoCloseButton(ports) {
  const button = ports.getCloseButton();
  if (!button) return;

  ports.on(button, 'click', ports.getHide());
}

export function bindGameInfoOverlay(ports) {
  const overlay = ports.getOverlayView();
  if (!overlay) return;

  ports.on(overlay, 'click', (event) => {
    if (event.target === overlay) ports.invoke(ports.getHide(), []);
  });
}
