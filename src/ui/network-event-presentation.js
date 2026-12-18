export function hideNetworkUpgradeTransition(document) {
  const transitionMask = document.getElementById('transitionMask');
  if (transitionMask) transitionMask.style.opacity = 0;
}
