export function renderTutorialReplayPage(document, stage, getTutorialText, getHighestStage, getNextStage) {
  const content = document.getElementById('教程回放内容');
  const pageNumber = document.getElementById('教程页码');
  const previousButton = document.getElementById('上一页教程按钮');
  const nextButton = document.getElementById('下一页教程按钮');

  content.innerHTML = getTutorialText(stage);

  let currentPage = 1;
  let totalPages = 1;
  let tempStage = 0;
  while (tempStage < getHighestStage()) {
    const nextStage = getNextStage(tempStage);
    if (nextStage === null || nextStage > getHighestStage()) break;
    totalPages++;
    if (nextStage <= stage) currentPage++;
    tempStage = nextStage;
  }

  pageNumber.textContent = `${currentPage} / ${totalPages}`;

  previousButton.disabled = stage <= 0;
  const nextStage = getNextStage(stage);
  nextButton.disabled = nextStage === null || nextStage > getHighestStage();
}

export function bindTutorialReplayNavigation(document, onPrevious, onNext) {
  document.getElementById('上一页教程按钮').onclick = onPrevious;
  document.getElementById('下一页教程按钮').onclick = onNext;
}

export function getTutorialReplayWindow(document) {
  return document.getElementById('教程回放窗口');
}

export function showTutorialReplayWindow(replayWindow) {
  replayWindow.style.display = 'block';
}

export function closeTutorialReplayWindow(document, scheduleTimeout) {
  const replayWindow = document.getElementById('教程回放窗口');
  replayWindow.classList.add('关闭中');
  scheduleTimeout(() => {
    replayWindow.style.display = 'none';
    replayWindow.classList.remove('关闭中');
  }, 300);
}
