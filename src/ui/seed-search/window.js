/**
 * Own the seed-search window DOM lifecycle over explicit UI ports.
 * The application adapter supplies live document, timer and rule capabilities.
 */
export function openSeedSearchWindow(ports) {
  const document = ports.document;
  const overlay = document.getElementById('种子筛选器遮罩');
  const windowElement = document.getElementById('种子筛选器窗口');

  ports.fillItemList();

  document.getElementById('开始筛选按钮').style.display = 'block';
  document.getElementById('取消筛选按钮').style.display = 'none';
  document.getElementById('sifter-status').textContent = '准备就绪。';
  document.getElementById('sifter-level-input').disabled = false;
  document.getElementById('sifter-room-id-input').disabled = false;
  document.getElementById('sifter-item-select').disabled = false;

  overlay.style.display = 'block';
  return windowElement;
}

export function closeSeedSearchWindow(ports) {
  ports.setSifting(false);
  const document = ports.document;
  const overlay = document.getElementById('种子筛选器遮罩');
  const windowElement = document.getElementById('种子筛选器窗口');

  if (!overlay || !windowElement) return;

  windowElement.classList.add('关闭中');

  ports.setTimeout.call(
    void 0,
    () => {
      overlay.style.display = 'none';
      windowElement.classList.remove('关闭中');
    },
    300,
  );
}
