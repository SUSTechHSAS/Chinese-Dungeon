import { GameRuntime } from '../core/runtime.js';
import { ContentCatalog } from '../core/content-catalog.js';
import { createBrowserPlatform } from '../platform/browser.js';
import { DomEvents } from '../platform/dom-events.js';
import { SocketTransport } from '../network/socket-transport.js';
import { io as bundledSocketIo } from 'socket.io-client';
import { GameSession } from './session.js';
import { installBrowserGlobals } from '../compatibility/browser-globals.js';
import { installGameCommands } from './game-commands.js';
import { bindings } from '../generated/bindings.js';
import { modules } from '../generated/modules.js';
import { ensureActorDirectory } from './actor-directory.js';
import { installLocalBestiary } from './bestiary.js';
import { installLocalFusionStaging } from './player-fusion.js';
import { coalesceDraws } from './draw-coalescing.js';
import { queueNetworkFrameRender } from './network-frame-render.js';
import { withMultiplayerPresentationBatch } from './presentation-batch.js';
import { STATE_BUNDLE_CAPABILITY } from '../features/network/state-messages.js';
import { COMPACT_MONSTERS_CAPABILITY } from '../features/network/compact-monster-state.js';
import { DEVELOPER_TOOLS_CAPABILITY } from '../features/debug/network-commands.js';
import { installRuntimeHost } from './runtime-host.js';
import { installWorldRecipeKnowledge } from './world-recipe-knowledge.js';
import { installNetworkModeExit } from './network-mode-exit.js';
import { RECIPE_KNOWLEDGE_CAPABILITY } from '../features/crafting/recipe-knowledge.js';
import { PET_MANAGEMENT_CAPABILITY } from '../features/network/pet-management-state.js';
import { ENDING_DEFEAT_CAPABILITY } from '../features/network/ending-state.js';
import { GAME_SETUP_CAPABILITY } from '../features/network/game-setup.js';
import { PLAYER_EXPLORATION_CAPABILITY } from '../features/network/player-exploration.js';
import { REST_INTENT_CAPABILITY } from '../features/network/rest-intent.js';
import { CHALLENGE_STATE_CAPABILITY } from '../features/network/challenge-state.js';
import { PICKUP_FEEDBACK_CAPABILITY } from '../features/network/pickup-receipts.js';
import { AUDIO_FEEDBACK_CAPABILITY } from '../features/network/audio-receipts.js';
import { TELEPORT_POINTS_CAPABILITY } from '../features/network/teleport-state.js';
import {
  AUTO_MOVE_LIMIT_CAPABILITY,
  ITEM_USE_MODE_CAPABILITY,
  MOVE_FEEDBACK_CAPABILITY,
  MOVE_ROUTE_ORIGIN_CAPABILITY,
  PARTY_WALK_THROUGH_CAPABILITY,
  EQUIPMENT_STATE_CAPABILITY,
} from '../features/network/action-parity.js';

function createClientTransport(platform) {
  const transport = new SocketTransport((url, options) => {
    // An injected adapter may supply arbitrary in-memory objects instead of decoded JSON.
    transport.decodedJson = typeof platform.globals?.io !== 'function';
    return transport.decodedJson ? bundledSocketIo(url, options) : platform.globals.io(url, options);
  });
  return transport;
}

/** Composition root: content depends on injected ports, not concrete adapters. */
export function createGame({
  platform = createBrowserPlatform(),
  transport = createClientTransport(platform),
  legacyGlobals = true,
  localIsObserver = false,
  initializerPolicy = undefined,
  extensions = [],
} = {}) {
  const runtime = new GameRuntime({ platform, bindings });
  ensureActorDirectory(runtime, { localIsObserver });
  installRuntimeHost(runtime);
  runtime.content = new ContentCatalog();
  runtime.decorateBinding('创建物品池', (factory) => runtime.content.decorate('items', factory));
  runtime.decorateBinding('创建怪物池', (factory) => runtime.content.decorate('monsters', factory));
  // One paint per frame instead of one per 绘制 call (see draw-coalescing.js); platforms without
  // frame bookkeeping (tests) keep synchronous painting.
  if (typeof platform.afterFrame === 'function')
    runtime.decorateBinding('绘制', (draw) =>
      coalesceDraws(
        function (...args) {
          return withMultiplayerPresentationBatch(runtime, () => Reflect.apply(draw, this, args));
        },
        platform,
        (flush) => queueNetworkFrameRender(runtime, flush),
      ),
    );
  runtime.dom = new DomEvents();
  runtime.session = new GameSession({
    transport,
    commands: runtime.commands,
    events: runtime.events,
    timers: platform,
    capabilities: [
      DEVELOPER_TOOLS_CAPABILITY,
      STATE_BUNDLE_CAPABILITY,
      COMPACT_MONSTERS_CAPABILITY,
      RECIPE_KNOWLEDGE_CAPABILITY,
      PET_MANAGEMENT_CAPABILITY,
      ENDING_DEFEAT_CAPABILITY,
      GAME_SETUP_CAPABILITY,
      PLAYER_EXPLORATION_CAPABILITY,
      REST_INTENT_CAPABILITY,
      CHALLENGE_STATE_CAPABILITY,
      PICKUP_FEEDBACK_CAPABILITY,
      AUDIO_FEEDBACK_CAPABILITY,
      TELEPORT_POINTS_CAPABILITY,
      AUTO_MOVE_LIMIT_CAPABILITY,
      ITEM_USE_MODE_CAPABILITY,
      MOVE_FEEDBACK_CAPABILITY,
      MOVE_ROUTE_ORIGIN_CAPABILITY,
      PARTY_WALK_THROUGH_CAPABILITY,
      EQUIPMENT_STATE_CAPABILITY,
    ],
  });
  runtime.onDispose(() => platform.dispose?.());
  runtime.onDispose(() => runtime.dom.dispose());
  runtime.onDispose(() => runtime.session.disconnect());
  runtime.onDispose(() => runtime.content.clear());
  runtime.onDispose(() => runtime.players.clear());
  try {
    if (legacyGlobals) installBrowserGlobals(runtime);
    for (const extension of extensions) extension.beforeInstall?.(runtime);
    for (const module of modules) module.install(runtime);
    installLocalBestiary(runtime);
    // Fusion staging is registered after legacy rule bindings exist, so the
    // actor adapter can delegate without changing the installer's statement
    // ownership or introducing recursive command facades.
    installLocalFusionStaging(runtime);
    installGameCommands(runtime);
    for (const extension of extensions) extension.install?.(runtime);
    runtime.initializeAll({ shouldInitialize: initializerPolicy });
    installWorldRecipeKnowledge(runtime);
    installNetworkModeExit(runtime);
    for (const extension of extensions) extension.ready?.(runtime);
    return runtime;
  } catch (error) {
    runtime.dispose();
    throw error;
  }
}
