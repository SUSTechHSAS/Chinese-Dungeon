/** Escape the text content of a static UI template. */
export function escapeText(value) {
  return `${value ?? ''}`.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}
