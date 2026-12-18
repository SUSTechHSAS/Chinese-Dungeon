// The v1535 page ships the skip/replay buttons commented out, so entering the tutorial (for example
// respawning on the tutorial floor) threw here. A missing button simply has nothing to show.
export function setTutorialSkipButtonVisible(document, visible) {
  const button = document.getElementById('跳过教程按钮');
  if (button) button.style.display = visible ? 'block' : 'none';
}
