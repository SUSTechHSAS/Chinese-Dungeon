import {
  debugModes,
  debugGuiCommands,
  debugModeLabel,
  debugModeEnabled,
  toggleDebugMode,
  replenishDebugResource,
  releaseDebugMovement,
  createDebugGuiCommand,
} from '../../features/debug/tool-ui-rules.js';
import { createDebugToolLayout } from './tool-layout.js';
import { fillDebugSelect, renderDebugPropertyEditor, readDebugConfiguration } from './tool-fields.js';

function installDebugSelectors(ports) {
  const items = ports.document.getElementById('debug-item-select');
  items.onchange = () => {
    const name = items.value;
    const Type = ports.constructors[name];
    renderDebugPropertyEditor(ports, Type, 'debug-item-prop-editor');
  };
  renderDebugPropertyEditor(ports, ports.constructors[items.value], 'debug-item-prop-editor');
  const monsters = ports.document.getElementById('debug-monster-select');
  monsters.onchange = () => {
    const name = monsters.value;
    const Type = ports.constructors[name];
    renderDebugPropertyEditor(ports, Type, 'debug-monster-prop-editor');
  };
  renderDebugPropertyEditor(ports, ports.constructors[monsters.value], 'debug-monster-prop-editor');
}

function installDebugModeButtons(ports, buttons) {
  debugModes.forEach((mode, index) => {
    const button = buttons[index];
    button.onclick = () => {
      if (ports.requestMode) return ports.requestMode(mode);
      toggleDebugMode(ports, mode);
      button.textContent = debugModeLabel(ports, mode);
      button.style.borderColor = debugModeEnabled(ports, mode) ? mode.color : '';
      replenishDebugResource(ports, mode);
    };
  });
}

function installDebugCommands(tool, ports, view) {
  for (const definition of debugGuiCommands) {
    ports.document.getElementById(definition.id).onclick = () => {
      const name = ports.document.getElementById(definition.select).value;
      const configuration = readDebugConfiguration(ports, definition.editor);
      const command = createDebugGuiCommand(definition.command, name, configuration);
      view.input.value = command;
      tool.解析并执行命令(command);
    };
  }
  view.execute.onclick = () => {
    const command = view.input.value.trim();
    if (command) tool.解析并执行命令(command);
  };
}

/** A captured view owns its close action; command methods and application ports stay live. */
export function openDebugTool(tool, ports) {
  if (ports.visibility.背包) Reflect.apply(ports.effects.getToggleInventory(ports.actor), undefined, []);
  const existing = ports.document.getElementById('调试输入遮罩');
  // Reopening replaces the panel but keeps its single movement hold; only a new panel takes one.
  if (existing) existing.remove();
  else if (!ports.holdMovement?.()) ports.actor.attributes.允许移动++;
  const view = createDebugToolLayout(ports);
  const { items, monsters } = Reflect.apply(ports.effects.getCatalog(ports.actor), undefined, []);
  fillDebugSelect(ports, 'debug-item-select', items, false);
  fillDebugSelect(ports, 'debug-monster-select', monsters, true);
  installDebugSelectors(ports);
  let closed = false;
  const 关闭调试界面 = () => {
    if (closed) return;
    closed = true;
    view.overlay.remove();
    releaseDebugMovement(ports);
  };
  installDebugModeButtons(ports, view.modes);
  installDebugCommands(tool, ports, view);
  view.close.onclick = 关闭调试界面;
  ports.onOpened?.(关闭调试界面, view);
}
