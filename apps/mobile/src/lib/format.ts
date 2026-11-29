import { estimateOrder, formatPkr } from '@byoo/contracts';

export const money = formatPkr;
export const readable = (s: string) => s.toLowerCase().replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
export const asError = (e: unknown) => e instanceof Error ? e.message : 'Something went wrong. Please try again.';
export const normalizePhone = (s: string) => {
  const digits = s.replace(/\D/g, '');
  const local = digits.startsWith('92') ? digits.slice(2) : digits.replace(/^0/, '');
  return /^3\d{9}$/.test(local) ? '+92' + local : null;
};
export const remaining = (date: string, now = Date.now()) => {
  const minutes = Math.max(0, Math.ceil((Date.parse(date) - now) / 60000));
  if (minutes === 0) return 'Closed';
  return minutes >= 60 ? Math.floor(minutes / 60) + 'h ' + minutes % 60 + 'm' : minutes + 'm';
};
export const riceExample = (quantity: number) => estimateOrder(quantity, 245000, 209000);
export function gridCount(quantity: number, moq: number) {
  return moq > 0 ? Math.max(0, Math.min(40, Math.round(40 * quantity / moq))) : 0;
}

