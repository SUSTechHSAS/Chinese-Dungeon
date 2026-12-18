import { runtimeDateNow } from './runtime-clock.js';
import { runSeedSearch } from '../features/seed-search/workflow.js';
import { generateSeedSearchPreview } from '../features/world/seed-search-preview.js';
import { createSeedSearchPanel, readSeedSearchCriteria } from '../ui/seed-search/panel.js';

function createSeedSearchPorts(runtime) {
  const panel = createSeedSearchPanel(() => runtime.platform.document);
  return {
    isSifting: () => runtime.state.game.isSifting,
    setSifting: (value) => {
      runtime.state.game.isSifting = value;
    },
    getControls: () => panel.getControls(),
    readCriteria: (controls) => readSeedSearchCriteria(controls),
    showInvalidCriteria: (controls) => panel.showInvalidCriteria(controls),
    setControlsDisabled: (controls, disabled) => panel.setControlsDisabled(controls, disabled),
    showCanceled: (controls) => panel.showCanceled(controls),
    showLimitReached: (controls, maxChecks) => panel.showLimitReached(controls, maxChecks),
    showProgress: (controls, seedsChecked, seed) => panel.showProgress(controls, seedsChecked, seed),
    fillFoundSeed: (seed) => panel.fillFoundSeed(seed),
    showFoundSeed: (controls, seed) => panel.showFoundSeed(controls, seed),
    currentTime: () => runtimeDateNow(runtime),
    checkSeedDeferred(seed, criteria) {
      return new Promise((resolve) => {
        runtime.platform.setTimeout.call(
          void 0,
          () => {
            resolve(runtime.rules.seedSearch.虚拟生成并检查.call(void 0, seed, criteria));
          },
          0,
        );
      });
    },
    schedulePanelClose() {
      runtime.platform.setTimeout.call(void 0, runtime.rules.seedSearch.关闭种子筛选器窗口, 2000);
    },
  };
}

export function generateRuntimeSeedSearchPreview(runtime, seed, criteria) {
  const ports = {
    get world() {
      return runtime.state.world;
    },
    get game() {
      return runtime.state.game;
    },
    get random() {
      return runtime.rules.random;
    },
    get generation() {
      return runtime.rules.generation;
    },
    get constructors() {
      return runtime.registry.constructors;
    },
    get console() {
      return runtime.platform.console;
    },
  };
  return generateSeedSearchPreview(seed, criteria, ports);
}

export const id = 'application/seed-search';

export function install($game) {
  // Original statement 1033, HTML line 66994
  $game.defineFunction('开始筛选种子', async function 开始筛选种子() {
    runSeedSearch(createSeedSearchPorts($game));
  });

  // Original statement 1034, HTML line 67074
  $game.defineFunction('虚拟生成并检查', function 虚拟生成并检查(seed, criteria) {
    return generateRuntimeSeedSearchPreview($game, seed, criteria);
  });
}
