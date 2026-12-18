export function encodeWorkshopShare(value, ports) {
  return ports.getBtoa().call(void 0, unescape(encodeURIComponent(value)));
}

export function decodeWorkshopShare(value, ports) {
  return decodeURIComponent(escape(ports.getAtob().call(void 0, value)));
}

export function safeDecodeWorkshopShare(value, ports) {
  try {
    return decodeWorkshopShare(value, ports);
  } catch (error) {
    ports.warn('Base64解码失败，返回原始字符串:', value, error);
    return value;
  }
}

export function readWorkshopSharedLevelHash(ports) {
  if (ports.getHash() && ports.getHash().startsWith('#levelData=')) {
    const encodedData = ports.getHash().substring('#levelData='.length);
    return { matched: true, levelData: JSON.parse(decodeWorkshopShare(encodedData, ports)) };
  }
  return { matched: false };
}
