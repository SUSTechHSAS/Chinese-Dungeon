function requireCapability(ports, name) {
  if (typeof ports?.[name] !== 'function') throw new TypeError(`Missing level signature capability: ${name}`);
  return ports[name];
}

export async function generateLevelSignature(dataString, ports) {
  const getIntegrityKey = requireCapability(ports, 'getIntegrityKey');
  const encode = requireCapability(ports, 'encode');
  const digest = requireCapability(ports, 'digest');
  const textToEncode = dataString + getIntegrityKey();
  const data = encode(textToEncode);
  const hashBuffer = await digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  return hashHex;
}
