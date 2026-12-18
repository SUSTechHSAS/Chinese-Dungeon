export function hideHudNode(hud) {
  hud.classList.remove('可见');
}

export function applyHudModePresentation(getHud, getToggleButton, iconByMode, getMode, hideDefault) {
  getToggleButton().textContent = iconByMode[getMode()];
  if (getMode() === '常显') getHud().classList.add('可见');
  else if (getMode() === '常隐') getHud().classList.remove('可见');
  else hideDefault();
}
