import {
  generateDeathCertificate,
  verifyDeathCertificate,
} from '../features/persistence/death-signatures.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  return {
    random() {
      return runtime.state.game.prng.call(void 0);
    },
    getModulus() {
      return runtime.data.安全参数.模数;
    },
    getEquation(index) {
      return runtime.data.安全参数.方程组[index];
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function generateDeathCertificateWithRuntime(runtime, level) {
  return generateDeathCertificate(level, getPorts(runtime));
}

export function verifyDeathCertificateWithRuntime(runtime, certificate, expectedLevel) {
  return verifyDeathCertificate(certificate, expectedLevel, getPorts(runtime));
}
