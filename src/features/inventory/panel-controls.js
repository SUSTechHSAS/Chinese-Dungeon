import { isPlayerContext } from '../player/context.js';
import { isSettingsMenuVisible, renderLogPanelVisibility } from '../../ui/inventory/panel-controls.js';

function requireActor(actor, operation) {
  if (!isPlayerContext(actor)) throw new TypeError(`${operation} requires an explicit player actor`);
}

function requireCapability(ports, name) {
  if (typeof ports?.[name] !== 'function') throw new TypeError(`Missing inventory panel capability: ${name}`);
  return ports[name];
}

export function toggleLogPanel(actor, ports) {
  requireActor(actor, 'Toggling the log panel');
  const isVisible = requireCapability(ports, 'isLogVisible');
  const setVisible = requireCapability(ports, 'setLogVisible');
  const getToggleButton = requireCapability(ports, 'getLogToggleButton');
  const getPanel = requireCapability(ports, 'getLogPanel');

  const visible = !isVisible(actor);
  setVisible(actor, visible);
  const button = getToggleButton(actor);
  const panel = getPanel(actor);
  renderLogPanelVisibility(panel, button, visible);
}

export function openInGameSettings(actor, ports) {
  requireActor(actor, 'Opening in-game settings');
  const isDeathScreenVisible = requireCapability(ports, 'isDeathScreenVisible');
  const getSettingsMenu = requireCapability(ports, 'getSettingsMenu');
  const closeSettings = requireCapability(ports, 'closeSettings');
  const openSettings = requireCapability(ports, 'openSettings');
  const adjustMovement = requireCapability(ports, 'adjustMovement');

  if (isDeathScreenVisible(actor)) return;
  const menu = getSettingsMenu(actor);
  if (isSettingsMenuVisible(menu)) closeSettings(actor);

  openSettings();
  adjustMovement(actor, 1);
}
