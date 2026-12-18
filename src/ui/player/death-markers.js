export function setDeathMarkerDisplayActive(document, active) {
  const classList = document.body.classList;
  if (active) classList.add('death-display-active');
  else classList.remove('death-display-active');
}
