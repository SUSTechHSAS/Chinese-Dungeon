export function getIconHTML(key, ports) {
  const iconChar = ports.effects.getIconChar().call(void 0, key);
  if (ports.game.textMode || ports.game.terminalMode) {
    return `<span class="汉字图标">${iconChar}</span>`;
  }
  if (
    ports.game.externalIconsAllowed === false ||
    ports.game.emojiStyle === 'local' ||
    !ports.game.emojiCdnAvailable
  ) {
    return `<span style="font-family: 'color-emoji';">${iconChar}</span>`;
  }

  const url = `https://emoji-cdn.mqrio.dev/${iconChar}?style=${ports.game.emojiStyle}`;
  const cacheEntry = ports.state.emojiImageCache.get(url);
  if (cacheEntry && cacheEntry.status === 'failed') {
    return `<span style="font-family: 'color-emoji';">${iconChar}</span>`;
  }

  return `<img src="${url}" style="width: 1em; height: 1.1em; vertical-align: -0.1em; image-rendering: pixelated;" alt="${iconChar}" onerror="this.outerHTML = '<span style=\\'font-family: color-emoji;\\'>${iconChar}</span>';">`;
}
