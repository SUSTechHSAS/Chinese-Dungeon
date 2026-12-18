/** HUD visibility rules; DOM and runtime binding stay in the UI installer. */
import { applyHudModePresentation, hideHudNode } from '../../ui/hud/mode-presentation.js';

export function hideHud(ports) {
  if (ports.state.getHudMode() !== '默认') return;
  hideHudNode(ports.dom.getHud());
}

export function toggleHudMode(ports) {
  const modes = ['默认', '常显', '常隐'];
  const currentIndex = modes.indexOf(ports.state.getHudMode());
  ports.state.setHudMode(modes[(currentIndex + 1) % 3]);

  const icons = ports.state.getIconMap();
  const iconByMode = {
    默认: icons.HUD智能,
    常显: icons.HUD常显,
    常隐: icons.HUD常隐,
  };
  applyHudModePresentation(
    () => ports.dom.getHud(),
    () => ports.dom.getToggleButton(),
    iconByMode,
    () => ports.state.getHudMode(),
    () => ports.actions.hideHud(),
  );
}
