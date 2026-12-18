/**
 * features/easter-eggs/q-pattern
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'features/easter-eggs/q-pattern';

/** Detect the original six-by-six dropped-item pattern using an explicit actor and live world ports. */
export function checkQPattern(actor, dropX, dropY, ports) {
  if (ports.getTriggered(actor)) return;

  for (let templateRow = 0; templateRow < ports.getPattern(actor).length; templateRow++) {
    for (
      let templateColumn = 0;
      templateColumn < ports.getPattern(actor)[templateRow].length;
      templateColumn++
    ) {
      if (ports.getPattern(actor)[templateRow][templateColumn] == 'X') {
        const originX = dropX - templateColumn;
        const originY = dropY - templateRow;

        let matchesPattern = true;
        const matchedCells = [];

        for (let row = 0; row < 6; row++) {
          for (let column = 0; column < 6; column++) {
            const worldX = originX + column;
            const worldY = originY + row;

            if (
              worldX < 0 ||
              worldX >= ports.getWorldSize(actor) ||
              worldY < 0 ||
              worldY >= ports.getWorldSize(actor)
            ) {
              matchesPattern = false;
              break;
            }

            const cell = ports.getDungeon(actor)[worldY]?.[worldX];
            const templateCharacter = ports.getPattern(actor)[row][column];
            const cellHasItem = cell && cell.关联物品 !== null && cell.关联物品.能否拾起 !== false;

            if ((templateCharacter === 'X' && !cellHasItem) || (templateCharacter === ' ' && cellHasItem)) {
              matchesPattern = false;
              break;
            }
            if (cellHasItem) matchedCells.push({ x: worldX, y: worldY });
          }
          if (!matchesPattern) break;
        }

        if (matchesPattern) {
          ports.getTriggerRule(actor).call(void 0, matchedCells, actor);
          return;
        }
      }
    }
  }
}

/** Start the existing one-shot reward timer; actor collection remains runtime-local in the adapter. */
export function triggerQPatternReward(actor, matchedCells, ports) {
  ports.setTriggered(actor, true);

  ports.getSetTimeout(actor).call(
    void 0,
    () => {
      const reward = new (ports.getCompassType(actor))({});
      if (ports.getCollectItem(actor).call(void 0, reward, true, actor)) {
        ports.getPlanGridEffect(actor).call(void 0, matchedCells, 'FFD700', 500);
        ports.getNotify(actor).call(void 0, "难道这是...'Q' for 'Quark'！？", '成功');
      }
    },
    1000,
  );
}

export function install($game) {
  // Original statement 1019, HTML line 66399
  $game.addInitializer(1019, function () {
    $game.initialize('Q字形图案', [' XXXX ', 'X    X', 'X    X', 'X    X', 'X  XX ', ' XXX X']);
  });
}
