export function runSeedSearch(ports) {
  if (ports.isSifting()) return;

  const controls = ports.getControls();
  const criteria = ports.readCriteria(controls);

  if (isNaN(criteria.level) || isNaN(criteria.roomId) || !criteria.itemName) {
    ports.showInvalidCriteria(controls);
    return;
  }

  ports.setSifting(true);
  let seedsChecked = 0;
  const maxChecks = 50000;

  ports.setControlsDisabled(controls, true);

  async function siftLoop() {
    if (!ports.isSifting()) {
      ports.showCanceled(controls);
      ports.setControlsDisabled(controls, false);
      return;
    }

    if (seedsChecked >= maxChecks) {
      ports.setSifting(false);
      ports.showLimitReached(controls, maxChecks);
      ports.setControlsDisabled(controls, false);
      return;
    }

    seedsChecked++;
    const currentSeed = ports.currentTime().toString() + seedsChecked;

    ports.showProgress(controls, seedsChecked, currentSeed);
    const found = await ports.checkSeedDeferred(currentSeed, criteria);

    if (found) {
      ports.setSifting(false);
      ports.fillFoundSeed(currentSeed);
      ports.showFoundSeed(controls, currentSeed);
      ports.setControlsDisabled(controls, false);
      ports.schedulePanelClose();
    } else {
      siftLoop();
    }
  }
  siftLoop();
}
