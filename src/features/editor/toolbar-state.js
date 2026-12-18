/** Mode order, labels and presentation values have one source of truth. */
export const editorToolbarModes = Object.freeze(
  [
    { name: '常显', icon: '👁️', opacity: '1', pointerEvents: 'auto' },
    { name: '常隐', icon: '😑', opacity: '0', pointerEvents: 'none' },
  ].map(Object.freeze),
);
export const editorToolbarModeNames = Object.freeze(editorToolbarModes.map((mode) => mode.name));
export const editorToolbarIcons = Object.freeze(
  Object.fromEntries(editorToolbarModes.map((mode) => [mode.name, mode.icon])),
);

export function cycleEditorToolbarMode(ports) {
  const index = editorToolbarModeNames.indexOf(ports.toolbarMode);
  ports.toolbarMode = editorToolbarModeNames[(index + 1) % editorToolbarModeNames.length];
  Reflect.apply(ports.effects.getApplyToolbar(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [
    `工具栏模式: ${ports.toolbarMode}`,
    '信息',
  ]);
}

/** The scheduled write targets the editor selected before calling the scheduler. */
export function handleEditorPlayButton(ports) {
  if (ports.playTimer) {
    Reflect.apply(ports.effects.getCancelSchedule(ports.actor), undefined, [ports.playTimer]);
    ports.playTimer = null;
    Reflect.apply(ports.effects.getPlayCurrent(ports.actor), undefined, []);
  } else {
    Reflect.apply(ports.effects.getSetPlayTimer(ports.actor), undefined, [
      Reflect.apply(ports.effects.getSchedule(ports.actor), undefined, [
        () => {
          ports.playTimer = null;
          Reflect.apply(ports.effects.getPlaySpawn(ports.actor), undefined, []);
        },
        300,
      ]),
    ]);
  }
}

/** Defer control reads until the target editor object has been selected. */
export function changeEditorBrushProperty(key, readValue, ports) {
  ports.editor[key] =
    key === '笔刷半径'
      ? parseInt(Reflect.apply(readValue, undefined, []))
      : Reflect.apply(readValue, undefined, []);
}
