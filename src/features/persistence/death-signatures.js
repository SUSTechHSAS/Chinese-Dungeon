function equationValue(coefficients, level, randomValue, modulus) {
  const term1 = coefficients.a * level;
  const term2 = coefficients.b * randomValue * randomValue;
  const term3 = coefficients.c * level * randomValue;
  const term4 = coefficients.d * randomValue * randomValue * randomValue;
  return (term1 + term2 + term3 + term4) % modulus;
}

export function generateDeathCertificate(level, ports) {
  let randomValue;
  do {
    const baseValue = (level * level + 1) % 13;
    randomValue = baseValue + Math.floor(ports.random() * (ports.getModulus() - baseValue)) * 13;
  } while (randomValue >= ports.getModulus() || randomValue === 0);

  const first = equationValue(ports.getEquation(0), level, randomValue, ports.getModulus());
  const second = equationValue(ports.getEquation(1), level, randomValue, ports.getModulus());

  return [
    level.toString().padStart(3, '0'),
    randomValue.toString().padStart(4, '0'),
    (first + second).toString().padStart(3, '0'),
  ].join('-');
}

export function verifyDeathCertificate(certificate, expectedLevel, ports) {
  const [levelPart, randomPart, checksumPart] = certificate.split('-');
  const level = parseInt(levelPart);
  const randomValue = parseInt(randomPart);
  const checksum = parseInt(checksumPart);

  if (level !== expectedLevel || randomValue <= 0 || randomValue >= ports.getModulus()) return false;

  if (randomValue % 13 !== (level * level + 1) % 13) return false;

  const first = equationValue(ports.getEquation(0), level, randomValue, ports.getModulus());
  const second = equationValue(ports.getEquation(1), level, randomValue, ports.getModulus());

  return first + second === checksum;
}
