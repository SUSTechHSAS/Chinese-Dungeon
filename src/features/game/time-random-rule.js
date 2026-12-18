/** Runtime-free time/random identifier generation. */
export function generateTimeRandomNumber(getNow, getPrng, length = 16) {
  const timestamp = getNow().toString();
  const randomLength = length - timestamp.length;
  if (randomLength <= 0) return Number(timestamp.slice(0, length));

  const randomString = Math.floor(getPrng().call(void 0) * 10 ** randomLength)
    .toString()
    .padStart(randomLength, '0');
  return Number(timestamp + randomString);
}
