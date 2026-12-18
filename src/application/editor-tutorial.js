import {
  closeEditorTutorial,
  createEditorTutorialElementPorts,
  showEditorTutorial,
  updateEditorTutorialContent,
} from '../ui/editor/tutorial.js';

function localEditorTutorialPorts(runtime) {
  return {
    ...createEditorTutorialElementPorts(() => runtime.platform.document),
    getStage: () => runtime.state.editor.编辑器教程阶段,
    setStage: (value) => {
      runtime.state.editor.编辑器教程阶段 = value;
    },
    getSteps: () => runtime.data.编辑器教程步骤,
    getCloseHandler: () => runtime.rules.editorTutorial.关闭编辑器教程,
    close: () => runtime.rules.editorTutorial.关闭编辑器教程.call(void 0),
    updateContent: () => runtime.rules.editorTutorial.更新编辑器教程内容.call(void 0),
  };
}

export function runLocalEditorTutorial(runtime) {
  return showEditorTutorial(localEditorTutorialPorts(runtime));
}

export function closeLocalEditorTutorial(runtime) {
  return closeEditorTutorial(localEditorTutorialPorts(runtime));
}

export function updateLocalEditorTutorial(runtime) {
  return updateEditorTutorialContent(localEditorTutorialPorts(runtime));
}
