export function getTutorialPromptElements(document) {
  return {
    window: document.getElementById('教程提示窗口'),
    content: document.getElementById('教程提示内容'),
  };
}

export function hideTutorialPrompt(window) {
  window.style.display = 'none';
}

export function displayTutorialPrompt(window, content, text) {
  content.innerHTML = text;
  window.style.display = 'block';
}

export function getTutorialPromptWindow(document) {
  return document.getElementById('教程提示窗口');
}

export function beginTutorialPromptClose(window) {
  window.classList.add('关闭中');
}

export function finishTutorialPromptClose(window) {
  window.style.display = 'none';
  window.classList.remove('关闭中');
}

export function hideTutorialSkipButton(document) {
  const button = document.getElementById('跳过教程按钮');
  if (button) button.style.display = 'none';
}
