export function createEditorTutorialElementPorts(getDocument) {
  return {
    getOverlay: () => getDocument().getElementById('编辑器教程遮罩'),
    getCloseButton: () => getDocument().getElementById('关闭编辑器教程按钮'),
    getPreviousButton: () => getDocument().getElementById('编辑器教程上一页'),
    getNextButton: () => getDocument().getElementById('编辑器教程下一页'),
    getContent: () => getDocument().getElementById('编辑器教程内容'),
    getPageNumber: () => getDocument().getElementById('编辑器教程页码'),
  };
}

export function showEditorTutorial(ports) {
  const overlay = ports.getOverlay();
  overlay.classList.add('显示');
  ports.setStage(0);
  ports.updateContent();

  ports.getCloseButton().onclick = ports.getCloseHandler();
  ports.getPreviousButton().onclick = () => {
    if (ports.getStage() > 0) {
      ports.setStage(ports.getStage() - 1);
      ports.updateContent();
    }
  };
  ports.getNextButton().onclick = () => {
    if (ports.getStage() < ports.getSteps().length - 1) {
      ports.setStage(ports.getStage() + 1);
      ports.updateContent();
    } else {
      ports.close();
    }
  };

  overlay.onclick = (event) => {
    if (event.target === overlay) ports.close();
  };
}

export function closeEditorTutorial(ports) {
  ports.getOverlay().classList.remove('显示');
}

export function updateEditorTutorialContent(ports) {
  ports.getContent().innerHTML = ports.getSteps()[ports.getStage()];
  ports.getPageNumber().textContent = `${ports.getStage() + 1} / ${ports.getSteps().length}`;
  ports.getPreviousButton().disabled = ports.getStage() === 0;
  ports.getNextButton().textContent = ports.getStage() === ports.getSteps().length - 1 ? '完成' : '下一页';
}
