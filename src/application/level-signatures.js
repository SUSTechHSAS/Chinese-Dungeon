import { generateLevelSignature } from '../features/persistence/level-signatures.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  return {
    getIntegrityKey() {
      return runtime.data.数据完整性密钥;
    },
    encode(value) {
      const encoder = new runtime.platform.TextEncoder();
      return encoder.encode(value);
    },
    digest(algorithm, data) {
      const subtle = runtime.platform.crypto.subtle;
      return subtle.digest.call(subtle, algorithm, data);
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function generateLevelSignatureWithRuntime(runtime, dataString) {
  return generateLevelSignature(dataString, getPorts(runtime));
}
