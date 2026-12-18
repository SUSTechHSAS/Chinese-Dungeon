import { createGame } from './application/create-game.js';
import { createWorldActorsApi } from './application/world-actors.js';

const runtime = createGame();
window.ChineseDungeon = Object.freeze({
  runtime,
  createGame,
  dispatch: (type, payload, metadata) =>
    runtime.nativeHost
      ? runtime.nativeHost.dispatch(type, payload, metadata)
      : runtime.commands.execute(type, payload, metadata),
  on: (type, listener) => runtime.events.on(type, listener),
  resolveType: (name) => runtime.registry.resolve(name),
  // Extra player bodies for a rules host running several players (application/world-actors.js).
  actors: createWorldActorsApi(runtime),
  createHost: (options) => runtime.createHost(options),
});
