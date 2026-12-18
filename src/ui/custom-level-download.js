/** Own the browser download link lifecycle for a prepared published-level payload. */
export function createPublishedLevelDownloadElementPorts(getDocument) {
  return {
    createLink: () => getDocument().createElement('a'),
    appendLink: (link) => getDocument().body.appendChild(link),
    removeLink: (link) => getDocument().body.removeChild(link),
  };
}

export function downloadPublishedLevel(payload, title, filenamePrefix, ports) {
  const blob = ports.createBlob([payload], { type: 'application/json' });
  const url = ports.createObjectURL(blob);
  const link = ports.createLink();
  link.href = url;
  link.download = `${filenamePrefix}${title}_${ports.getISOString().replace(/[:.]/g, '-')}.json`;
  ports.appendLink(link);
  link.click();
  ports.removeLink(link);
  ports.revokeObjectURL(url);
}
