import type { CartLine, Crust, MenuItem, OrderType, Size, Topping } from '../types';

export const TAX_RATE = 0.07;
export const DELIVERY_FEE = 300;
export const TOPPING_PRICE = 150;
export const SIZE_DELTA: Record<Size, number> = { Small: -200, Medium: 0, Large: 200, 'X-Large': 400 };
export const CRUST_DELTA: Record<Crust, number> = { Thin: 0, 'Hand-Tossed': 0, 'Deep Dish': 150 };
const SIZE_ABBR: Record<Size, string> = { Small: 'Sm', Medium: 'Med', Large: 'Lg', 'X-Large': 'XL' };

export function money(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  return `${sign}$${(Math.abs(cents) / 100).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/** "$14.49" / "14.49" -> 1449, or NaN */
export function parseMoney(text: string): number {
  const clean = text.replace(/[$,\s]/g, '');
  if (!/^\d+(\.\d{0,2})?$/.test(clean)) return NaN;
  return Math.round(parseFloat(clean) * 100);
}

export function pizzaUnitPrice(base: number, size: Size, crust: Crust, toppings: readonly Topping[]): number {
  return base + SIZE_DELTA[size] + CRUST_DELTA[crust] + TOPPING_PRICE * toppings.length;
}

export function computeTotals(lines: CartLine[], type: OrderType) {
  const subtotal = lines.reduce((s, l) => s + l.unitPrice * l.qty, 0);
  const deliveryFee = type === 'delivery' && lines.length > 0 ? DELIVERY_FEE : 0;
  const tax = Math.round(subtotal * TAX_RATE);
  return { subtotal, deliveryFee, tax, total: subtotal + deliveryFee + tax };
}

export const displayName = (name: string) => name.replace(/ Pizza$/, '');

/** "Pepperoni Pizza" (cart item column) */
export const lineName = (l: CartLine) => l.name;

/** "Medium · Thin · Extra Cheese" or "—" */
export function lineOptions(l: CartLine): string {
  if (l.category !== 'Pizzas') return '—';
  return [l.size, l.crust, ...(l.toppings ?? [])].filter(Boolean).join(' · ');
}

/** "Medium Pepperoni (Thin, Extra Cheese)" — order summary */
export function lineSummary(l: CartLine): string {
  if (l.category !== 'Pizzas') return l.name;
  const extras = [l.crust, ...(l.toppings ?? [])].filter(Boolean).join(', ');
  return `${l.size} ${displayName(l.name)}${extras ? ` (${extras})` : ''}`;
}

/** "Med Pepperoni" — receipts */
export function lineShort(l: CartLine): string {
  if (l.category !== 'Pizzas') return l.short ?? l.name;
  return `${SIZE_ABBR[l.size ?? 'Medium']} ${displayName(l.name)}`;
}

export function sameConfig(a: Omit<CartLine, 'uid' | 'qty'>, b: Omit<CartLine, 'uid' | 'qty'>): boolean {
  return (
    a.itemId === b.itemId &&
    a.unitPrice === b.unitPrice &&
    a.size === b.size &&
    a.crust === b.crust &&
    (a.toppings ?? []).join('|') === (b.toppings ?? []).join('|')
  );
}

export function lineFromItem(item: MenuItem): Omit<CartLine, 'uid' | 'qty'> {
  return {
    itemId: item.id,
    name: item.name,
    short: item.short,
    category: item.category,
    art: item.art,
    unitPrice: item.price,
  };
}

// ---------- phone ----------
export const digitsOnly = (s: string) => s.replace(/\D/g, '');

export function formatPhone(d: string): string {
  const x = digitsOnly(d).slice(0, 10);
  if (x.length === 0) return '';
  if (x.length <= 3) return `(${x}`;
  if (x.length <= 6) return `(${x.slice(0, 3)}) ${x.slice(3)}`;
  return `(${x.slice(0, 3)}) ${x.slice(3, 6)}-${x.slice(6)}`;
}

// ---------- time ----------
export const clock = (ts: number) =>
  new Date(ts).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

export const shortDate = (ts: number) =>
  new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

export function isToday(ts: number): boolean {
  const a = new Date(ts);
  const b = new Date();
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export function greeting(d = new Date()): string {
  const h = d.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');

export const firstName = (name: string) => name.split(/\s+/)[0] ?? name;

export function cardBrand(number: string): string {
  const d = digitsOnly(number);
  if (/^3[47]/.test(d)) return 'Amex';
  if (/^5[1-5]|^2[2-7]/.test(d)) return 'Mastercard';
  if (/^6/.test(d)) return 'Discover';
  return 'Visa';
}

export function paymentLabel(p: { method: string; brand?: string; last4?: string }): string {
  if (p.method === 'cash') return 'Cash';
  return `${p.brand ?? 'Card'} ending ${p.last4 ?? '••••'}`;
}
