import {
  closeRecipeBook,
  createRecipeBookElementPorts,
  openRecipeBook,
  refreshRecipeBook,
  retireNativeRecipeBook,
} from '../ui/recipe-book-view.js';
import { getLocalActor } from './actor-directory.js';
import {
  hasNativePlayerAuthority,
  holdNetworkPlayerInputPause,
  isNativePlayerInputBlocked,
  onNetworkPlayerInputRetired,
} from './network-player-lifecycle.js';
import { onWorldFloorEpochChange } from './world-floor-lifetime.js';

const viewsByRuntime = new WeakMap();

function createView(runtime) {
  const view = {
    ...createRecipeBookElementPorts(() => runtime.platform.document),
    getGameState: () => runtime.state.game.游戏状态,
    getRecipes: () => runtime.data.融合配方列表,
    getGeneratedRecipes: () => runtime.state.game.已发现的程序生成配方,
    isCommandLine: () => runtime.state.game.命令行模式开启,
    requestAnimationFrame: (callback) => runtime.platform.requestAnimationFrame.call(void 0, callback),
    setTimeout: (callback, delay) => runtime.platform.setTimeout.call(void 0, callback, delay),
    getCloseRecipeBook: () => runtime.rules.recipeBook.关闭配方书,
    isNativeAuthority: () => hasNativePlayerAuthority(runtime),
    isNativeInputBlocked: () => isNativePlayerInputBlocked(runtime),
    acquireNativeInputPause: () => holdNetworkPlayerInputPause(runtime),
  };
  const retire = () => retireNativeRecipeBook(view),
    off = [onWorldFloorEpochChange(runtime, retire)];
  for (const event of ['protocol:reset', 'session:connecting', 'session:disconnected']) {
    const stop = runtime.events?.on?.(event, retire);
    if (typeof stop === 'function') off.push(stop);
  }
  off.push(
    onNetworkPlayerInputRetired(runtime, () => {
      if (hasNativePlayerAuthority(runtime) && !(getLocalActor(runtime).attributes.当前生命值 > 0)) retire();
    }),
  );
  runtime.onDispose?.(() => {
    retire();
    for (const stop of off) stop();
  });
  return view;
}

function getView(runtime) {
  if (!viewsByRuntime.has(runtime)) viewsByRuntime.set(runtime, createView(runtime));
  return viewsByRuntime.get(runtime);
}

export function openLocalRecipeBook(runtime, actor) {
  return openRecipeBook(actor, getView(runtime));
}

export function closeLocalRecipeBook(runtime, actor) {
  return closeRecipeBook(actor, getView(runtime));
}

/** A knowledge publication only redraws an already open book; it never acquires another movement lock. */
export function refreshLocalRecipeBook(runtime) {
  return refreshRecipeBook(getView(runtime));
}

function resolveLocalActor(runtime, actor) {
  return actor === undefined ? getLocalActor(runtime) : actor;
}

export function openRecipeBookForRuntime(runtime, actor) {
  return openLocalRecipeBook(runtime, resolveLocalActor(runtime, actor));
}

export function closeRecipeBookForRuntime(runtime, actor) {
  return closeLocalRecipeBook(runtime, resolveLocalActor(runtime, actor));
}
