/** platform/audio: injected runtime module. */
import { createAudioServiceWithRuntime, preloadAudioWithRuntime } from '../application/audio-service.js';

export const id = 'platform/audio';
export function install($game) {
  // Original statement 172, HTML line 7672
  $game.addInitializer(172, function () {
    $game.initialize(
      '音效管理器',
      createAudioServiceWithRuntime($game, () => Date.now()),
    );
  });

  // Original statement 174, HTML line 7727
  $game.addInitializer(174, function () {
    preloadAudioWithRuntime($game);
  });
}
