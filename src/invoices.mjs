import { Problem } from './workspace.mjs';

const round = value => Math.round((value + Number.EPSILON) * 100) / 100;
const number = value => Number(value) || 0;

export function verifyInvoices(state, previous) {
  const quotes = new Map(state.quotes.map(quote => [quote.id, quote]));
  const prior = new Map(previous?.invoices.map(invoice => [invoice.id, invoice]) || []);
  for (const invoice of state.invoices) {
    // Preserve historical records imported without a presentation snapshot.
    if (!invoice.documentSettings) continue;
    const old = prior.get(invoice.id);
    if (invoice.manual && Array.isArray(invoice.lines)) {
      const rate = number(invoice.documentSettings.gst) / 100;
      const divisor = invoice.incl ? 1 + rate : 1;
      const items = invoice.lines.filter(line => String(line.desc || '').trim() || number(line.price)).map(line => {
        const unit = number(line.price) / divisor;
        const qty = number(line.qty);
        return { desc: String(line.desc || '').trim() || 'Item', sub: '', qty,
          unitName: line.unitName || '', unit, amount: round(unit * qty) };
      });
      const net = round(items.reduce((sum, item) => sum + item.amount, 0));
      const entered = invoice.lines.reduce((sum, line) => sum + number(line.price) * number(line.qty), 0);
      const gst = invoice.incl ? round(entered - net) : round(net * rate);
      if (!items.length || ![net, gst].every(Number.isFinite)) throw new Problem(422, 'The invoice calculation is invalid.');
      Object.assign(invoice, { items, sums: [['Subtotal', net]], net, gst, total: round(net + gst) });
    } else if (!old) {
      const quote = quotes.get(invoice.quoteId);
      const issued = quote?.issue?.document;
      if (issued) {
        const { items, sums, net, gst, total, cost } = issued;
        Object.assign(invoice, { items, sums, net, gst, total, cost, documentSettings: quote.issue.settings });
      }
    }
  }
}
