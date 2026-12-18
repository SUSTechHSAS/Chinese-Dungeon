import { applyUpgradeTalent, selectUpgradeTalents } from '../features/player/upgrade.js';
import {
  closeUpgradeOverlay,
  renderUpgradeChoices,
  showUpgradeOverlay,
  showUpgradeWaiting,
} from '../ui/player/upgrade.js';
import { getLocalActor } from './actor-directory.js';
import { updateHudBonuses } from './hud-bonuses.js';

const localPorts = new WeakMap(),
  localChoices = new WeakMap(),
  watched = new WeakSet();

export function cancelLocalPlayerUpgrade(runtime) {
  const entry = localChoices.get(runtime);
  if (!entry) return;
  localChoices.delete(runtime);
  if (entry.view) {
    entry.view.overlay.classList.remove('显示');
    entry.view.overlay.style.display = 'none';
  }
  entry.resolve(false);
}

function createLocalPorts(runtime) {
  const actor = getLocalActor(runtime);
  const presentation = [];
  return {
    actor,
    get talents() {
      return runtime.data.玩家天赋池;
    },
    get random() {
      return runtime.state.game.prng;
    },
    get networkMode() {
      return runtime.state.network.联机模式;
    },
    get document() {
      return runtime.platform.document;
    },
    get session() {
      return runtime.session;
    },
    get notifications() {
      return runtime.rules.notifications.显示通知;
    },
    get requestAnimationFrame() {
      return runtime.platform.requestAnimationFrame;
    },
    get schedule() {
      return runtime.platform.setTimeout;
    },
    flushPresentation() {
      for (const run of presentation.splice(0)) {
        try {
          run();
        } catch (error) {
          runtime.platform.console?.warn?.('Awarded talent presentation failed', error);
        }
      }
    },
    capabilities: {
      applyTalent(targetActor, talent) {
        if (targetActor !== actor) throw new TypeError('Local upgrade adapter received a foreign actor');
        presentation.length = 0;
        return talent.行动(targetActor, {
          initializeCanvas: () => presentation.push(() => runtime.rules.canvas.初始化canvas.call(void 0)),
          updateInterface: () => presentation.push(() => runtime.rules.canvas.更新界面状态.call(void 0)),
          updateViewport: () => presentation.push(() => runtime.rules.camera.更新视口.call(void 0)),
        });
      },
    },
  };
}

function getLocalPorts(runtime) {
  if (!localPorts.has(runtime)) localPorts.set(runtime, createLocalPorts(runtime));
  return localPorts.get(runtime);
}

function resolveActor(runtime, actor) {
  const local = getLocalActor(runtime);
  if (actor == null) return local;
  if (actor !== local) throw new TypeError('Upgrade selection only supports the current local actor');
  return actor;
}

/**
 * Local compatibility assembly for the actor-explicit upgrade workflow.
 * Remote actors require a separately registered upgrade capability provider;
 * they are never silently redirected to the ambient local player.
 */
export function showPlayerUpgrade(runtime, actor = null) {
  const ports = getLocalPorts(runtime);
  const targetActor = resolveActor(runtime, actor);
  if (ports.networkMode && (ports.session?.protocol?.enabled || ports.session?.ready === false))
    return Promise.resolve(false);
  const old = localChoices.get(runtime);
  if (old?.current()) return old.promise;
  if (old) cancelLocalPlayerUpgrade(runtime);
  const choices = selectUpgradeTalents(ports.talents, ports.random, 3, undefined);
  if (!choices.length) return Promise.resolve(false);
  const attributes = targetActor.attributes,
    initial = targetActor.initialAttributes,
    permanent = targetActor.permanentBuffs;
  const world = runtime.state.world,
    floor = world.当前层数;
  const entry = { busy: false, selected: false, view: null };
  entry.promise = new Promise((resolve) => {
    entry.resolve = resolve;
  });
  entry.current = () =>
    localChoices.get(runtime) === entry &&
    getLocalActor(runtime) === targetActor &&
    targetActor.attributes === attributes &&
    targetActor.initialAttributes === initial &&
    targetActor.permanentBuffs === permanent &&
    runtime.state.world === world &&
    world.当前层数 === floor &&
    (typeof attributes.当前生命值 !== 'number' || attributes.当前生命值 > 0) &&
    !(ports.networkMode && (ports.session?.protocol?.enabled || ports.session?.ready === false));
  localChoices.set(runtime, entry);
  if (!watched.has(runtime) && runtime.events?.on) {
    watched.add(runtime);
    const off = ['protocol:reset', 'session:connecting'].map((name) =>
      runtime.events.on(name, () => cancelLocalPlayerUpgrade(runtime)),
    );
    runtime.onDispose?.(() => {
      cancelLocalPlayerUpgrade(runtime);
      for (const stop of off) stop?.();
      watched.delete(runtime);
    });
  }
  try {
    entry.view = renderUpgradeChoices(ports.document, choices, (talent, currentView) => {
      if (entry.busy || entry.selected) return false;
      if (!entry.current()) {
        if (localChoices.get(runtime) === entry) cancelLocalPlayerUpgrade(runtime);
        return false;
      }
      entry.busy = true;
      try {
        if (applyUpgradeTalent(targetActor, talent, ports.capabilities) === false) return false;
        entry.selected = true;
      } finally {
        entry.busy = false;
      }
      ports.flushPresentation();
      updateHudBonuses(runtime);
      try {
        ports.notifications.call(void 0, `选择了天赋：${talent.名称}`, '成功');
      } catch (error) {
        runtime.platform.console?.warn?.('Awarded talent notification failed', error);
      }
      if (localChoices.get(runtime) !== entry) return true;
      if (ports.networkMode) {
        ports.session.send('playerAction', { type: 'finishUpgrade' });
        showUpgradeWaiting(currentView.container);
        return true;
      }
      closeUpgradeOverlay(
        currentView.overlay,
        (callback, delay) =>
          ports.schedule.call(
            void 0,
            () => {
              if (localChoices.get(runtime) === entry) callback();
            },
            delay,
          ),
        undefined,
        () => {
          localChoices.delete(runtime);
          entry.resolve(true);
        },
      );
      return true;
    });
    showUpgradeOverlay(
      entry.view,
      (callback) =>
        ports.requestAnimationFrame.call(void 0, () => {
          if (localChoices.get(runtime) === entry) callback();
        }),
      undefined,
    );
  } catch (error) {
    cancelLocalPlayerUpgrade(runtime);
    throw error;
  }
  return entry.promise;
}
