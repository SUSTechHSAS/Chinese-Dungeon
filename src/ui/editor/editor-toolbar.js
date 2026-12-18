import {
  editorToolbarIcons,
  editorToolbarModes,
  changeEditorBrushProperty,
  handleEditorPlayButton,
} from '../../features/editor/toolbar-state.js';

function setToolbarVisibility(toolbar, brush, mode) {
  toolbar.style.opacity = mode.opacity;
  toolbar.style.pointerEvents = mode.pointerEvents;
  brush.style.opacity = mode.opacity;
  brush.style.pointerEvents = mode.pointerEvents;
}

export function applyEditorToolbarMode(ports) {
  const toolbar = ports.document.getElementById('编辑器工具栏');
  const brush = ports.document.getElementById('笔刷工具容器');
  const toggle = ports.document.getElementById('hudToggle');
  toggle.textContent = editorToolbarIcons[ports.toolbarMode];
  if (ports.toolbarMode === '常显') {
    setToolbarVisibility(toolbar, brush, editorToolbarModes[0]);
    toolbar.onmouseenter = null;
    toolbar.onmouseleave = null;
  } else if (ports.toolbarMode === '常隐') {
    setToolbarVisibility(toolbar, brush, editorToolbarModes[1]);
    toolbar.onmouseenter = null;
    toolbar.onmouseleave = null;
  }
}

const editorToolbarActions = Object.freeze(
  [
    ['全局设置按钮', 'getGlobalSettings'],
    ['编辑器撤回按钮', 'getUndo'],
    ['编辑器重做按钮', 'getRedo'],
  ].map(Object.freeze),
);

function bindEditorToolbarActions(ports) {
  for (const [id, selector] of editorToolbarActions)
    ports.document.getElementById(id).onclick = ports.effects[selector](ports.actor);
  ports.document.getElementById('编辑器游玩按钮').onclick = function (event) {
    handleEditorPlayButton(ports);
  };
  ports.document.getElementById('返回编辑器按钮').onclick = ports.effects.getReturnEditor(ports.actor);
}

function bindEditorBrushControls(ports) {
  // This legacy lookup is observable even though its element is not otherwise used here.
  const brushTools = ports.document.getElementById('笔刷工具容器');
  const settings = ports.document.getElementById('笔刷设置容器');
  const tool = ports.document.getElementById('编辑器工具选择');
  const shape = ports.document.getElementById('笔刷形状选择');
  const size = ports.document.getElementById('笔刷尺寸滑块');
  const label = ports.document.getElementById('笔刷尺寸值');
  tool.onchange = () => {
    changeEditorBrushProperty('笔刷模式', () => tool.value, ports);
    settings.style.display = ports.editor.笔刷模式 === '笔刷' ? 'flex' : 'none';
  };
  shape.onchange = () => {
    changeEditorBrushProperty('笔刷形状', () => shape.value, ports);
  };
  size.oninput = () => {
    changeEditorBrushProperty('笔刷半径', () => size.value, ports);
    label.textContent = size.value;
  };
}

export function initializeEditorToolbar(ports) {
  const toolbar = ports.document.getElementById('编辑器工具栏');
  toolbar.style.display = 'flex';
  bindEditorToolbarActions(ports);
  bindEditorBrushControls(ports);
}
