/** The default transport is bundled locally; the existing click boundary only opens the form. */
export function loadMultiplayerClient(ports) {
  return ports.openDialog();
}
