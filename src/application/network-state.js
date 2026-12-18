/** Runtime-owned network defaults and local-player name hydration. */
export const id = 'application/network-state';

export function install($game) {
  // Original statement 1071, HTML line 68188
  $game.addInitializer(1071, function () {
    $game.initialize('联机模式', false);
  });

  // Original statement 1072, HTML line 68189
  $game.addInitializer(1072, function () {
    $game.initialize('玩家名称', '冒险者');
  });

  // Original statement 1073, HTML line 68190
  $game.addInitializer(1073, function () {
    $game.initialize('socket', null);
  });

  // 在初始化时读取本地存储
  // Original statement 1074, HTML line 68192
  $game.addInitializer(1074, function () {
    $game.initialize('storedName', $game.platform.localStorage.getItem('ChineseDungeon_PlayerName'));
  });

  // Original statement 1075, HTML line 68193
  $game.addInitializer(1075, function () {
    if ($game.data.storedName) $game.state.network.玩家名称 = $game.data.storedName;
  });
}
