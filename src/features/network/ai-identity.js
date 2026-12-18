/** External AI clients retain the same visible identity across processes and server checkpoints. */
export function isNativeAiName(name) {
  return typeof name === 'string' &&
    (/~[a-f0-9]{8}\d{1,2}$/i.test(name) || /^AI队友[a-f0-9]{8}\d{1,2}$/i.test(name));
}
