export const CDN_PROBE_TIMEOUT_MS = 5000;
const probes = new WeakMap();

/** A shared, bounded probe replaces polling a global flag that can be left orphaned. */
export function checkCdnAvailability(ports) {
  if (ports.isActive?.() === false) return Promise.resolve(false);
  if (ports.game.externalIconsAllowed === false) {
    cancelCdnAvailability(ports);
    ports.state.setCdnCheckInProgress(false);
    ports.game.setEmojiCdnAvailable(false);
    return Promise.resolve(false);
  }
  const previous = probes.get(ports);
  if (previous?.scope.current()) return previous.promise;
  previous?.cancel();
  const scope = ports.createProbeScope?.() ?? {
    current: () => ports.isActive?.() !== false,
    setChecking: (value) => ports.state.setCdnCheckInProgress(value),
    setAvailable: (value) => ports.game.setEmojiCdnAvailable(value),
  };
  let resolve;
  const record = {
    scope,
    image: null,
    timer: null,
    settled: false,
    promise: new Promise((done) => {
      resolve = done;
    }),
  };
  const finish = (available, publish = true, abort = false) => {
    if (record.settled) return;
    record.settled = true;
    const owns = probes.get(ports) === record;
    if (owns) probes.delete(ports);
    let current = false;
    try {
      current = owns && scope.current();
    } catch {
      /* A retired scope cannot publish. */
    }
    // A platform cleanup failure must not strand any of the shared waiters.
    for (const cleanup of [
      () => {
        if (record.timer != null) ports.platform.clearTimeout?.(record.timer);
      },
      () => {
        if (record.image) record.image.onload = record.image.onerror = null;
      },
      () => {
        if (abort && record.image) ports.platform.cancelImage?.(record.image);
      },
      () => {
        if (owns) scope.setChecking(false);
      },
    ]) {
      try {
        cleanup();
      } catch {
        /* Continue the remaining cleanup and settle exactly once. */
      }
    }
    try {
      if (current && publish) scope.setAvailable(available);
    } catch {
      current = false;
    } finally {
      resolve(current && available);
    }
  };
  record.cancel = () => finish(false, false, true);
  probes.set(ports, record);
  try {
    scope.setChecking(true);
    record.image = ports.platform.createImage();
    record.image.onload = () => finish(true);
    record.image.onerror = () => finish(false);
    record.timer = ports.platform.setTimeout(() => finish(false, true, true), CDN_PROBE_TIMEOUT_MS);
    if (record.settled) {
      if (record.timer != null) ports.platform.clearTimeout?.(record.timer);
    } else if (scope.current()) record.image.src = 'https://emoji-cdn.mqrio.dev/✅?style=google';
    else record.cancel();
  } catch {
    finish(false, true, true);
  }
  return record.promise;
}

export function cancelCdnAvailability(ports) {
  const record = probes.get(ports);
  if (!record) return false;
  record.cancel();
  return true;
}

export function getIconChar(key, ports) {
  if (!key) return '❓';
  const map = ports.game.textMode ? ports.data.getChineseIconMap() : ports.render.getIconMap();
  return map[key] || key;
}

const requests = new WeakMap();

function closeImage(image, ports) {
  try {
    image?.close?.();
  } catch (error) {
    ports.platform.console?.error?.('释放Emoji图像失败', error);
  }
}

function requestPaint(ports) {
  try {
    ports.effects.requestDraw?.();
  } catch (error) {
    ports.platform.console?.error?.('刷新Emoji图像失败', error);
  }
}

/** Invalidate entries before closing bitmaps so pending work cannot republish an old style. */
export function clearEmojiCache(ports) {
  const cache = ports.state.emojiImageCache;
  const images = new Set([...(cache.values?.() ?? [])].map((entry) => entry?.image).filter(Boolean));
  cache.clear();
  for (const image of images) closeImage(image, ports);
}

/** One request per cache entry. Await boundaries and delayed retries retain that exact generation. */
export function fetchAndCacheEmoji(url, iconChar, ports) {
  const cache = ports.state.emojiImageCache,
    entry = cache.get(url);
  if (!entry || entry.status !== 'loading' || ports.isActive?.() === false) return Promise.resolve();
  // Do not leave a denied request loading: a delayed caller must not schedule another retry.
  if (ports.game.externalIconsAllowed === false) {
    cache.set(url, { status: 'failed', image: null, retries: 0 });
    return Promise.resolve();
  }
  let pending = requests.get(cache);
  if (!pending) requests.set(cache, (pending = new Map()));
  if (pending.get(url)?.entry === entry) return pending.get(url).promise;
  let complete, fail;
  const record = {
    entry,
    promise: new Promise((resolve, reject) => {
      complete = resolve;
      fail = reject;
    }),
  };
  pending.set(url, record);
  const current = (value = entry) =>
    ports.isActive?.() !== false &&
    ports.game.externalIconsAllowed !== false &&
    ports.state.emojiImageCache === cache &&
    cache.get(url) === value;
  (async () => {
    try {
      const response = await ports.platform.fetch(url, { cache: 'force-cache' });
      if (!current()) return;
      if (!response.ok) throw new Error(`${response.status}`);
      const blob = await response.blob();
      if (!current()) return;
      const bitmap = await ports.platform.createImageBitmap(blob);
      if (!current()) {
        closeImage(bitmap, ports);
        return;
      }
      cache.set(url, { status: 'loaded', image: bitmap, retries: 0 });
      requestPaint(ports);
    } catch {
      if (!current()) return;
      const retries = (entry.retries || 0) + 1;
      if (retries <= 2) {
        const retry = { status: 'loading', image: null, retries };
        cache.set(url, retry);
        ports.platform.setTimeout(
          () => current(retry) && ports.effects.fetchAndCacheEmoji().call(void 0, url, iconChar),
          150 * retries,
        );
      } else {
        cache.set(url, { status: 'failed', image: null, retries });
        requestPaint(ports);
      }
    }
  })()
    .then(complete, fail)
    .finally(() => {
      if (pending.get(url) === record) pending.delete(url);
    });
  return record.promise;
}

function drawLocalIcon(ctx, iconChar, screenX, screenY, size, color, ports) {
  ports.canvas.setFont().call(
    void 0,
    ctx,
    ports.canvas
      .getFontPresets()
      .call(void 0, ports.game.cellSize)
      .emojiOf(size),
  );
  ports.canvas.setFill().call(void 0, ctx, color || '#FFFFFF');
  ctx.fillText(iconChar, screenX, screenY);
}

export function drawIcon(ctx, key, screenX, screenY, size, color, ports) {
  ports.canvas.syncCtxCacheToReal().call(void 0, ctx);
  const iconChar = ports.effects.getIconChar().call(void 0, key);

  if (ports.game.textMode) {
    ports.canvas.setFill().call(void 0, ctx, color || '#FFFFFF');
    ports.canvas.setFont().call(
      void 0,
      ctx,
      ports.canvas
        .getFontPresets()
        .call(void 0, ports.game.cellSize)
        .yaheiOf(size),
    );
    ctx.fillText(iconChar, screenX, screenY);
    return;
  }

  if (
    ports.game.externalIconsAllowed === false ||
    ports.game.emojiStyle === 'local' ||
    !ports.game.emojiCdnAvailable ||
    ports.game.terminalMode
  ) {
    drawLocalIcon(ctx, iconChar, screenX, screenY, size, color, ports);
    return;
  }

  const url = `https://emoji-cdn.mqrio.dev/${iconChar}?style=${ports.game.emojiStyle}`;
  const cache = ports.state.emojiImageCache,
    cacheEntry = cache.get(url);
  if (cacheEntry) {
    if (cacheEntry.status === 'loaded' && cacheEntry.image) {
      try {
        ctx.drawImage(cacheEntry.image, screenX - size / 2, screenY - size / 2, size, size);
        return;
      } catch (error) {
        ports.platform.console.error(`绘制缓存的Emoji时出错: ${key}`, error);
        if (cache.get(url) === cacheEntry) cache.delete(url);
        closeImage(cacheEntry.image, ports);
      }
    }
    drawLocalIcon(ctx, iconChar, screenX, screenY, size, color, ports);
    return;
  }

  cache.set(url, { status: 'loading', image: null, retries: 0 });
  // A static scene may not draw again until input: never leave this first paint empty.
  drawLocalIcon(ctx, iconChar, screenX, screenY, size, color, ports);
  ports.effects.fetchAndCacheEmoji().call(void 0, url, iconChar);
}
