import { runtimeDateNow } from './runtime-clock.js';

export function createAudioServiceWithRuntime(runtime, now = () => runtimeDateNow(runtime)) {
  const unavailable = new Set(),
    reported = new Set(),
    listeners = new Map();
  const report = (name, audio, error, missing = false) => {
    if (runtime.disposed || service.音效列表[name] !== audio) return;
    if (missing || error?.name === 'NotSupportedError' || [2, 3, 4].includes(audio.error?.code))
      unavailable.add(name);
    if (reported.has(name)) return;
    reported.add(name);
    // Missing optional original media is not a gameplay exception. Do not retry it on every
    // move/frame or manufacture a replacement sound; a fresh load may supply the original file.
    runtime.platform.console?.warn?.(
      `音效暂不可用: ${name}`,
      error?.name ?? audio.error?.code ?? '资源未加载',
    );
  };
  const service = {
    音效列表: {},
    音量: 1.0,
    静音: false,
    最后播放时间: {},
    节流时间: 50,

    加载音效(音效文件映射) {
      for (const 名称 in 音效文件映射) {
        const previous = runtime.compat.thisValue(this).音效列表[名称],
          previousListener = listeners.get(名称);
        if (previousListener) previous?.removeEventListener?.('error', previousListener);
        const missing = runtime.platform.optionalGlobal?.('ChineseDungeonOffline')?.missingSounds ?? [];
        const source = 音效文件映射[名称];
        if (missing.some((file) => source === `sounds/${file}` || source === `./sounds/${file}`)) {
          previous?.pause?.();
          listeners.delete(名称);
          delete runtime.compat.thisValue(this).音效列表[名称];
          unavailable.add(名称);
          continue;
        }
        const audio = new runtime.platform.Audio(音效文件映射[名称]);
        runtime.compat.thisValue(this).音效列表[名称] = audio;
        unavailable.delete(名称);
        reported.delete(名称);
        const listener = () => report(名称, audio, null, true);
        listeners.set(名称, listener);
        audio.addEventListener?.('error', listener, { once: true });
        audio.preload = 'auto';
      }
    },

    播放音效(名称) {
      if (
        runtime.disposed ||
        unavailable.has(名称) ||
        runtime.compat.thisValue(this).静音 ||
        !runtime.compat.thisValue(this).音效列表[名称]
      ) {
        return;
      }

      const 现在 = now();
      if (
        runtime.compat.thisValue(this).最后播放时间[名称] &&
        现在 - runtime.compat.thisValue(this).最后播放时间[名称] < runtime.compat.thisValue(this).节流时间
      ) {
        return;
      }

      const 音频 = runtime.compat.thisValue(this).音效列表[名称];
      音频.currentTime = 0;
      音频.volume = runtime.compat.thisValue(this).音量;
      try {
        音频.play()?.catch?.((error) => report(名称, 音频, error));
      } catch (error) {
        report(名称, 音频, error);
      }
      runtime.compat.thisValue(this).最后播放时间[名称] = 现在;
    },

    设置音量(音量大小) {
      runtime.compat.thisValue(this).音量 = Math.max(0, Math.min(1, 音量大小));
      runtime.compat.thisValue(this).静音 = runtime.compat.thisValue(this).音量 === 0;
    },
  };
  runtime.onDispose?.(() => {
    for (const [name, audio] of Object.entries(service.音效列表)) {
      audio.removeEventListener?.('error', listeners.get(name));
      audio.pause?.();
    }
    listeners.clear();
  });
  return service;
}

export function preloadAudioWithRuntime(runtime) {
  return runtime.data.音效管理器.加载音效(runtime.data.音效文件);
}
