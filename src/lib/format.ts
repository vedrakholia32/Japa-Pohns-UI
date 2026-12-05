import type { CartLine, DrinkSize, MenuItem, OrderStatus, OrderType, Size, Topping, Totals } from '../types';

// Prices mirror the backend's OrderService, so the cart matches what the server charges.
// The server's /api/orders/calculate stays the final word on totals.
export const DELIVERY_FEE = 300;
export const TOPPING_PRICE = 100;
export const SIZE_DELTA: Record<Size, number> = { Small: 0, Medium: 200, Large: 400, 'X-Large': 600 };
export const DRINK_SIZE_DELTA: Record<DrinkSize, number> = { Small: 0, Medium: 50, Big: 100 };
const SIZE_ABBR: Record<string, string> = { Small: 'Sm', Medium: 'Med', Large: 'Lg', 'X-Large': 'XL', Big: 'Big' };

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

/** Dollars from the API (10.99) -> cents (1099). */
export const toCents = (dollars: number | string | null | undefined) => Math.round(Number(dollars ?? 0) * 100);
/** Cents -> dollars for the API, always 2 decimals. */
export const toDollars = (cents: number) => Number((cents / 100).toFixed(2));

export function pizzaUnitPrice(base: number, size: Size, toppings: readonly Topping[]): number {
  return base + SIZE_DELTA[size] + TOPPING_PRICE * toppings.length;
}

export function drinkUnitPrice(base: number, size: DrinkSize): number {
  return base + DRINK_SIZE_DELTA[size];
}

/** 7% of the subtotal, rounded half up to the cent (BigDecimal HALF_UP on the server). */
export const taxOf = (subtotal: number) => Math.floor((subtotal * 7 + 50) / 100);

export function computeTotals(lines: CartLine[], type: OrderType): Totals {
  const subtotal = lines.reduce((s, l) => s + l.unitPrice * l.qty, 0);
  const deliveryFee = type === 'delivery' && lines.length > 0 ? DELIVERY_FEE : 0;
  const tax = taxOf(subtotal);
  return { subtotal, deliveryFee, tax, total: subtotal + deliveryFee + tax };
}

export const displayName = (name: string) => name.replace(/ Pizza$/, '');

/** "Pepperoni Pizza" (cart item column) */
export const lineName = (l: CartLine) => l.name;

/** "Medium · Thin · Marinara · Pepperoni", "Big", or "—" */
export function lineOptions(l: CartLine): string {
  const parts = [l.size, l.crust, l.sauce, ...(l.toppings ?? [])].filter(Boolean);
  return parts.length ? parts.join(' · ') : '—';
}

/** "Medium Pepperoni (Thin, Marinara, Mushroom)" — order summary */
export function lineSummary(l: CartLine): string {
  if (l.category === 'Pizzas') {
    const extras = [l.crust, l.sauce, ...(l.toppings ?? [])].filter(Boolean).join(', ');
    return `${l.size ?? ''} ${displayName(l.name)}${extras ? ` (${extras})` : ''}`.trim();
  }
  return l.size ? `${l.size} ${l.name}` : l.name;
}

/** "Med Pepperoni" — kitchen ticket */
export function lineShort(l: CartLine): string {
  const name = l.category === 'Pizzas' ? displayName(l.name) : (l.short ?? l.name);
  return l.size ? `${SIZE_ABBR[l.size] ?? l.size} ${name}` : name;
}

export function sameConfig(a: Omit<CartLine, 'uid' | 'qty'>, b: Omit<CartLine, 'uid' | 'qty'>): boolean {
  return (
    a.itemId === b.itemId &&
    a.unitPrice === b.unitPrice &&
    a.size === b.size &&
    a.crust === b.crust &&
    a.sauce === b.sauce &&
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

/** Items you pick a size for before adding. */
export const hasOptions = (m: Pick<MenuItem, 'category'>) => m.category === 'Pizzas' || m.category === 'Drinks';

// ---------- order status ----------
const STATUS_LABEL: Record<OrderStatus, string> = {
  PLACED: 'Placed',
  PREPARING: 'Preparing',
  READY: 'Ready',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
};
export const statusLabel = (s: OrderStatus) => STATUS_LABEL[s] ?? s;

/** What staff see for an order: Refunded and Cash Due come from the payment, the rest from the kitchen status. */
export function orderLabel(o: { status: OrderStatus; payment?: { refunded: boolean } | null }): string {
  if (o.payment?.refunded) return 'Refunded';
  if (o.payment === null && o.status !== 'CANCELLED') return 'Cash Due';
  return statusLabel(o.status);
}

// ---------- card types ----------
export const CARD_TYPES = ['VISA', 'MASTERCARD', 'AMEX', 'DISCOVER'];
const CARD_LABEL: Record<string, string> = { VISA: 'Visa', MASTERCARD: 'Mastercard', AMEX: 'Amex', DISCOVER: 'Discover' };
export const cardLabel = (t: string) => CARD_LABEL[t.toUpperCase()] ?? t;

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

export const when = (ts: number) => (isToday(ts) ? clock(ts) : `${shortDate(ts)}, ${clock(ts)}`);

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
