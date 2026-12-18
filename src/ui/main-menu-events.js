/** Own the main-menu editor-button event over explicit UI ports. */
export function bindEditorButton(ports) {
  ports.on(ports.editorButton, 'click', () => ports.enterEditor());
}
