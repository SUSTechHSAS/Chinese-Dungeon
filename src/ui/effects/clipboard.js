function requireCapability(ports, name) {
  if (typeof ports?.[name] !== 'function') throw new TypeError(`Missing clipboard capability: ${name}`);
  return ports[name];
}

export function createClipboardDocumentPorts(getDocument) {
  return {
    createTextArea: () => getDocument().createElement('textArea'),
    append: (element) => getDocument().body.appendChild(element),
    copy: () => getDocument().execCommand('copy'),
    remove: (element) => getDocument().body.removeChild(element),
  };
}

export function copyTextToClipboard(value, ports) {
  const textArea = requireCapability(ports, 'createTextArea')();
  textArea.value = value;
  textArea.style.width = 0;
  textArea.style.position = 'fixed';
  textArea.style.left = '-999px';
  textArea.style.top = '10px';
  textArea.setAttribute('readonly', 'readonly');

  requireCapability(ports, 'append')(textArea);
  textArea.select();
  requireCapability(ports, 'copy')();
  requireCapability(ports, 'remove')(textArea);
}
