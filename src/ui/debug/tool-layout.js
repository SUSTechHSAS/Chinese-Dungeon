import { debugModes, debugModeLabel, debugModeEnabled } from '../../features/debug/tool-ui-rules.js';

function createDebugShell(ports) {
  const 遮罩 = ports.document.createElement('div');
  遮罩.id = '调试输入遮罩';
  遮罩.style.cssText = `
			            position: fixed; top: 0; left: 0; width: 100vw; height: 92vh;
			            background: rgba(0,0,0,0.75); z-index: 20000; display: flex;
			            align-items: center; justify-content: center; backdrop-filter: blur(5px);
			        `;

  const 弹窗 = ports.document.createElement('div');
  弹窗.id = '调试输入弹窗';
  弹窗.style.cssText = `
			            background: #2a2a2a; color: #e0e0e0; padding: 25px; border-radius: 12px;
			            box-shadow: 0 5px 25px rgba(0,0,0,0.6); display: flex; flex-direction: column;
			            gap: 15px; width: 90%; max-width: 600px; border: 1px solid #4caf50; max-height: 90vh; overflow-y: scroll;
			        `;

  const 顶栏 = ports.document.createElement('div');
  顶栏.style.cssText =
    'display: flex; justify-content: space-between; align-items: center; padding-bottom: 15px; border-bottom: 1px solid #444;';

  const 标题 = ports.document.createElement('h3');
  标题.textContent = '调试工具';
  标题.style.cssText = 'color: #4caf50; text-align: center; margin: 0; flex-grow: 1;';

  const 关闭按钮 = ports.document.createElement('button');
  关闭按钮.textContent = '×';
  关闭按钮.className = '关闭按钮';
  关闭按钮.style.fontSize = '1.5em';
  关闭按钮.style.color = '#aaa';
  关闭按钮.style.padding = '0 8px';

  顶栏.appendChild(标题);
  顶栏.appendChild(关闭按钮);

  return { overlay: 遮罩, dialog: 弹窗, header: 顶栏, close: 关闭按钮 };
}

function createModeButton(ports, mode) {
  const button = ports.document.createElement('button');
  button.id = mode.id;
  button.className = '菜单按钮';
  button.textContent = debugModeLabel(ports, mode);
  if (debugModeEnabled(ports, mode)) button.style.borderColor = mode.color;
  return button;
}

function createDebugModes(ports) {
  const container = ports.document.createElement('div');
  container.style.cssText =
    'display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; padding-bottom: 10px; border-bottom: 1px dashed #444;';
  const buttons = [createModeButton(ports, debugModes[0]), createModeButton(ports, debugModes[1])];
  buttons.forEach((button) => {
    button.style.padding = '8px 15px';
    button.style.fontSize = '0.9em';
    button.style.minWidth = 'auto';
    button.style.margin = '0';
  });
  container.appendChild(buttons[0]);
  container.appendChild(buttons[1]);
  return { container, buttons };
}

function createSelectorSection(ports, 标签文本, selectId, propEditorId, ...buttons) {
  const 区域 = ports.document.createElement('div');
  区域.style.cssText = 'display: flex; flex-direction: column; gap: 10px;';

  const 顶行 = ports.document.createElement('div');
  顶行.style.cssText = 'display: flex; align-items: center; gap: 10px;';

  const 标签 = ports.document.createElement('label');
  标签.textContent = 标签文本;
  标签.style.flexShrink = '0';

  const 选择框 = ports.document.createElement('select');
  选择框.id = selectId;
  选择框.style.cssText = `
			                flex-grow: 1; background: #1e1e1e; color: #e0e0e0;
			                border: 1px solid #444; border-radius: 5px; padding: 8px;
			            `;

  顶行.appendChild(标签);
  顶行.appendChild(选择框);
  区域.appendChild(顶行);

  const 属性编辑器容器 = ports.document.createElement('div');
  属性编辑器容器.id = propEditorId;
  属性编辑器容器.style.cssText = `
			                display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 10px;
			                background: rgba(0,0,0,0.2); padding: 10px; border-radius: 8px; margin-top: -5px;
			            `;
  区域.appendChild(属性编辑器容器);

  const 按钮行 = ports.document.createElement('div');
  按钮行.style.cssText = 'display: flex; gap: 10px; flex-wrap: wrap; justify-content: flex-start;';

  buttons.forEach((btnConfig) => {
    const 按钮 = ports.document.createElement('button');
    按钮.id = btnConfig.id;
    按钮.textContent = btnConfig.text;
    按钮.className = '菜单按钮';
    按钮.style.cssText = 'padding: 8px 15px; font-size: 0.9em; min-width: auto; margin: 0;';
    按钮行.appendChild(按钮);
  });
  区域.appendChild(按钮行);
  return 区域;
}

function createDebugGui(ports) {
  const container = ports.document.createElement('div');
  container.style.cssText = 'display: flex; flex-direction: column; gap: 15px;';
  const items = createSelectorSection(
    ports,
    '物品:',
    'debug-item-select',
    'debug-item-prop-editor',
    { id: 'debug-give-item-btn', text: '给予' },
    { id: 'debug-spawn-item-btn', text: '在脚下生成' },
  );
  const monsters = createSelectorSection(
    ports,
    '怪物:',
    'debug-monster-select',
    'debug-monster-prop-editor',
    { id: 'debug-spawn-monster-btn', text: '在脚下生成' },
  );
  container.appendChild(items);
  container.appendChild(monsters);
  return container;
}

function createDebugManualInput(ports) {
  const 分隔符 = ports.document.createElement('div');
  分隔符.textContent = ports.requestMode
    ? '手动输入命令（例：切换楼层:10，将全队切换到第10层）'
    : '手动输入命令';
  分隔符.style.cssText = 'text-align: center; color: #888; margin: -5px 0;';

  const 命令容器 = ports.document.createElement('div');
  命令容器.style.cssText = 'display: flex; align-items: stretch; gap: 10px;';

  const 命令输入框 = ports.document.createElement('textarea');
  命令输入框.id = '调试命令输入框';
  命令输入框.placeholder = '放置物品:{"类名":"钢制长剑"}';
  命令输入框.style.cssText = `
			            flex-grow: 1; min-height: 60px; background: #1e1e1e; color: #e0e0e0;
			            border: 1px solid #444; border-radius: 5px; padding: 10px; font-family: monospace;
			            resize: vertical;
			        `;

  const 执行命令按钮 = ports.document.createElement('button');
  执行命令按钮.textContent = '执行';
  执行命令按钮.className = '菜单按钮';
  执行命令按钮.style.flexShrink = '0';

  命令容器.appendChild(命令输入框);
  命令容器.appendChild(执行命令按钮);

  return { separator: 分隔符, container: 命令容器, input: 命令输入框, execute: 执行命令按钮 };
}

export function createDebugToolLayout(ports) {
  const shell = createDebugShell(ports);
  const modes = createDebugModes(ports);
  const gui = createDebugGui(ports);
  const manual = createDebugManualInput(ports);
  shell.dialog.appendChild(shell.header);
  shell.dialog.appendChild(modes.container);
  shell.dialog.appendChild(gui);
  shell.dialog.appendChild(manual.separator);
  shell.dialog.appendChild(manual.container);
  shell.overlay.appendChild(shell.dialog);
  ports.document.body.appendChild(shell.overlay);
  return { ...shell, modes: modes.buttons, input: manual.input, execute: manual.execute };
}
