import { createQuoteDialog } from '../trading/quote-dialog.js';

export function createNetworkRepairDialog(document, data, submit) {
  return createQuoteDialog(document, data, submit, { repair: true });
}
