const unlocked = new WeakSet();

export const isTitleDeveloperUnlocked = (runtime) => unlocked.has(runtime);

/** Called by the title version-label handler only after seven clicks. */
export function unlockTitleDeveloper(runtime) {
  if (
    runtime.state.game.游戏状态 !== '主菜单' ||
    runtime.state.network?.联机模式 === true ||
    runtime.state.game.versionClickCount < 7
  )
    return false;
  unlocked.add(runtime);
  runtime.state.game.开发者模式 = true;
  return true;
}
