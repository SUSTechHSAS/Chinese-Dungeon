export function sanitizeWorkshopHtml(text) {
  if (typeof text !== 'string') return '';
  const replacements = {
    '<': '&lt;',
    '>': '&gt;',
  };
  return text.replace(/[&<>"']/g, (match) => replacements[match]);
}
