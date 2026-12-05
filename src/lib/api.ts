import type {
  CartLine,
  Category,
  Crust,
  Customer,
  DrinkSize,
  MenuItem,
  OrderDetail,
  OrderStatus,
  OrderSummary,
  OrderType,
  PaymentRecord,
  Role,
  Sauce,
  Size,
  Topping,
  Totals,
} from '../types';
import { DELIVERY_FEE, toCents, toDollars } from './format';

/**
 * Client for the Japa Pohn's backend (see backend-endpoints.md). Calls go to /api/... on
 * this app's own address; Vite forwards them to the backend (vite.config.ts). Set
 * VITE_API_URL at build time to call a backend directly instead.
 */
const BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

let token: string | null = null;
let onUnauthorized: (() => void) | null = null;

export const setToken = (t: string | null) => void (token = t);
/** Called when a signed-in call gets 401, e.g. because the backend restarted and forgot the session. */
export const setUnauthorizedHandler = (fn: (() => void) | null) => void (onUnauthorized = fn);

const FRIENDLY: Record<number, string> = {
  400: 'The server rejected that request.',
  401: 'Please log in again.',
  403: 'Only a manager can do that.',
  404: 'Not found.',
  409: 'That conflicts with an existing record.',
  402: 'Payment declined.',
  500: 'The server hit an error. Try again.',
  503: 'The server is unavailable right now.',
};

async function request<T>(method: string, path: string, body?: unknown, opts: { text?: boolean; auth?: boolean } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token && opts.auth !== false) headers['X-Session-Token'] = token;
  let res: Response;
  try {
    res = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, "Can't reach the server. Check that the backend is running.");
  }
  if (!res.ok) {
    const raw = await res.text().catch(() => '');
    let message = '';
    try {
      const j = JSON.parse(raw);
      message = j.message || j.detail || '';
    } catch {
      /* not JSON */
    }
    // The Vite proxy answers 5xx with an empty body when the backend is down.
    if (res.status >= 500 && !raw.trim()) {
      throw new ApiError(0, "Can't reach the server. Check that the backend is running.");
    }
    if (res.status === 401 && opts.auth !== false && token) onUnauthorized?.();
    throw new ApiError(res.status, message || FRIENDLY[res.status] || `Request failed (${res.status}).`);
  }
  if (res.status === 204) return undefined as T;
  if (opts.text) return (await res.text()) as T;
  const raw = await res.text();
  return (raw ? JSON.parse(raw) : undefined) as T;
}

const enc = encodeURIComponent;

// ---------- value mapping ----------
const SIZE_OUT: Record<string, string> = { Small: 'SMALL', Medium: 'MEDIUM', Large: 'LARGE', 'X-Large': 'XL', Big: 'BIG' };
const SIZE_IN: Record<string, Size | DrinkSize> = { SMALL: 'Small', MEDIUM: 'Medium', LARGE: 'Large', XL: 'X-Large', 'EXTRA LARGE': 'X-Large', BIG: 'Big' };
const CRUST_IN: Record<string, Crust> = { THIN: 'Thin', REGULAR: 'Regular', PAN: 'Pan', THICK: 'Thick', NY: 'NY' };
const SAUCE_IN: Record<string, Sauce> = { MARINARA: 'Marinara', ALFREDO: 'Alfredo', BBQ: 'BBQ' };

const CATEGORY_OUT: Record<Category, string> = { Pizzas: 'PIZZA', Sides: 'SIDE', Drinks: 'BEVERAGE', Desserts: 'DESSERT' };
export function categoryIn(c: string): Category {
  const u = (c ?? '').toUpperCase();
  if (u.startsWith('PIZZA')) return 'Pizzas';
  if (['BEVERAGE', 'BEVERAGES', 'DRINK', 'DRINKS', 'SODA'].includes(u)) return 'Drinks';
  if (u.startsWith('DESSERT')) return 'Desserts';
  return 'Sides';
}

const typeOut = (t: OrderType) => (t === 'pickup' ? 'PICKUP' : 'DELIVERY');
const typeIn = (t: string): OrderType => (t?.toUpperCase() === 'DELIVERY' ? 'delivery' : 'pickup');
/** Java LocalDateTime ("2026-12-05T14:30:00.123") is local time without a zone. */
const timeIn = (s: string | null | undefined) => (s ? new Date(s).getTime() : 0);

// ---------- auth ----------
export async function login(username: string, password: string): Promise<{ token: string; role: Role }> {
  const r = await request<{ token: string; role: string }>('POST', '/api/auth/login', { username, password }, { auth: false });
  return { token: r.token, role: r.role === 'MANAGER' ? 'manager' : 'employee' };
}

// ---------- customers ----------
interface CustomerDto {
  id: number;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  address: string | null;
  subdivision: string | null;
  nearestIntersection: string | null;
  cardType: string | null;
  deliveryNotes: string | null;
}

const customerIn = (c: CustomerDto): Customer => ({
  id: String(c.id),
  firstName: c.firstName ?? '',
  lastName: c.lastName ?? '',
  name: `${c.firstName ?? ''} ${c.lastName ?? ''}`.trim(),
  phone: c.phoneNumber,
  address: c.address ?? '',
  subdivision: c.subdivision ?? '',
  intersection: c.nearestIntersection ?? '',
  cardType: c.cardType ?? '',
  notes: c.deliveryNotes ?? '',
});

export type CustomerInput = Omit<Customer, 'id' | 'name'>;
const customerOut = (c: CustomerInput) => ({
  firstName: c.firstName,
  lastName: c.lastName,
  phoneNumber: c.phone,
  address: c.address,
  subdivision: c.subdivision,
  nearestIntersection: c.intersection,
  cardType: c.cardType || null,
  deliveryNotes: c.notes,
});

/** null when no customer has this number. */
export async function findCustomer(phone: string): Promise<Customer | null> {
  try {
    return customerIn(await request<CustomerDto>('GET', `/api/customers/${enc(phone)}`));
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

export async function searchCustomers(lastName: string): Promise<Customer[]> {
  return (await request<CustomerDto[]>('GET', `/api/customers/search?lastName=${enc(lastName)}`)).map(customerIn);
}

export async function createCustomer(c: CustomerInput): Promise<Customer> {
  return customerIn(await request<CustomerDto>('POST', '/api/customers', customerOut(c)));
}

export async function updateCustomer(c: CustomerInput): Promise<Customer> {
  return customerIn(await request<CustomerDto>('PUT', `/api/customers/${enc(c.phone)}`, customerOut(c)));
}

export const deleteCustomer = (phone: string) => request<void>('DELETE', `/api/customers/${enc(phone)}`);

// ---------- menu ----------
export interface MenuDto {
  id: number;
  name: string;
  category: string;
  price: number;
}

export const getMenu = () => request<MenuDto[]>('GET', '/api/menu');

export type MenuInput = { name: string; category: Category; price: number };
const menuOut = (m: MenuInput) => ({ name: m.name, category: CATEGORY_OUT[m.category], price: toDollars(m.price) });

export const addMenuItem = (m: MenuInput) => request<MenuDto>('POST', '/api/menu', menuOut(m));
export const updateMenuItem = (id: string, m: MenuInput) => request<MenuDto>('PUT', `/api/menu/${enc(id)}`, menuOut(m));
export const deleteMenuItem = (id: string) => request<void>('DELETE', `/api/menu/${enc(id)}`);

// ---------- orders ----------
/** Minutes until a new order is due; the backend stores the due time, not the time it was placed. */
export const READY_MINUTES: Record<OrderType, number> = { pickup: 20, delivery: 40 };

function orderBody(phone: string, type: OrderType, lines: CartLine[]) {
  return {
    phoneNumber: phone,
    orderType: typeOut(type),
    readyInMinutes: READY_MINUTES[type],
    items: lines.map((l) => ({
      menuItemId: Number(l.itemId),
      quantity: l.qty,
      size: l.size ? SIZE_OUT[l.size] : null,
      crustType: l.crust ? l.crust.toUpperCase() : null,
      sauceType: l.sauce ? l.sauce.toUpperCase() : null,
      toppings: l.toppings ?? [],
    })),
  };
}

export async function calculate(phone: string, type: OrderType, lines: CartLine[]): Promise<Totals> {
  const r = await request<{ subtotal: number; deliveryFee: number; tax: number; total: number }>('POST', '/api/orders/calculate', orderBody(phone, type, lines));
  return { subtotal: toCents(r.subtotal), deliveryFee: toCents(r.deliveryFee), tax: toCents(r.tax), total: toCents(r.total) };
}

export async function createOrder(phone: string, type: OrderType, lines: CartLine[]): Promise<{ orderId: number; total: number }> {
  const r = await request<{ orderId: number; total: number }>('POST', '/api/orders', orderBody(phone, type, lines));
  return { orderId: r.orderId, total: toCents(r.total) };
}

interface OrderDto {
  id: number;
  totalAmount: number;
  status: string;
  pickupTime: string;
  orderType: string;
  customerId: number;
  items: string | null;
}

interface OrderItemDto {
  id: number;
  crustType: string | null;
  itemPrice: number;
  toppings: string | null;
  quantity: number;
  sauceType: string | null;
  size: string | null;
  orderId: number;
}

const summaryIn = (o: OrderDto): OrderSummary => ({
  id: o.id,
  customerId: String(o.customerId),
  type: typeIn(o.orderType),
  status: (o.status?.toUpperCase() ?? 'PLACED') as OrderStatus,
  total: toCents(o.totalAmount),
  readyAt: timeIn(o.pickupTime),
  itemsText: o.items ?? '',
});

/** All orders, each with its payment so lists can show Refunded and Cash Due. */
export async function listOrders(): Promise<OrderSummary[]> {
  const orders = (await request<OrderDto[]>('GET', '/api/orders')).map(summaryIn);
  // The backend has no "all payments" endpoint, so ask per order.
  const payments = await Promise.all(orders.map((o) => paymentForOrder(o.id)));
  return orders.map((o, i) => ({ ...o, payment: payments[i] }));
}

export async function customerOrders(customerId: string): Promise<OrderSummary[]> {
  return (await request<OrderDto[]>('GET', `/api/orders/customer/${enc(customerId)}`)).map(summaryIn);
}

/**
 * The backend keeps item names only in the order's text ("2 x MEDIUM Cheese Pizza", then
 * indented toppings) and options in ORDERITEM rows, in the same order. Joins the two.
 */
export function linesFromOrder(itemsText: string, items: OrderItemDto[], menu: MenuItem[]): CartLine[] {
  const heads = itemsText.split(/\r?\n/).filter((l) => /^\d+ x /.test(l));
  return [...items]
    .sort((a, b) => a.id - b.id)
    .map((it, i) => {
      let name = (heads[i] ?? '').replace(/^\d+ x /, '').trim();
      if (it.size && name.toUpperCase().startsWith(it.size.toUpperCase() + ' ')) name = name.slice(it.size.length + 1);
      const m = menu.find((x) => x.name.toLowerCase() === name.toLowerCase());
      const category: Category = m?.category ?? (it.crustType ? 'Pizzas' : it.size ? 'Drinks' : 'Sides');
      return {
        uid: `o${it.orderId}-${it.id}`,
        itemId: m?.id ?? '',
        name: name || 'Item',
        short: m?.short,
        category,
        art: m?.art ?? (category === 'Pizzas' ? 'cheese' : category === 'Drinks' ? 'cola' : 'breadsticks'),
        unitPrice: toCents(it.itemPrice),
        qty: it.quantity,
        size: it.size ? SIZE_IN[it.size.toUpperCase()] : undefined,
        crust: it.crustType ? CRUST_IN[it.crustType.toUpperCase()] : undefined,
        sauce: it.sauceType ? SAUCE_IN[it.sauceType.toUpperCase()] : undefined,
        toppings: it.toppings ? (it.toppings.split(/,\s*/).filter(Boolean) as Topping[]) : [],
      };
    });
}

export async function getOrder(id: number, menu: MenuItem[]): Promise<OrderDetail> {
  const [r, payment] = await Promise.all([
    request<{ order: OrderDto; items: OrderItemDto[] }>('GET', `/api/orders/${id}`),
    paymentForOrder(id),
  ]);
  const summary = summaryIn(r.order);
  const lines = linesFromOrder(summary.itemsText, r.items ?? [], menu);
  const subtotal = lines.reduce((s, l) => s + l.unitPrice * l.qty, 0);
  // Older orders were saved before tax and the delivery fee existed: their total equals the subtotal.
  const legacy = summary.total === subtotal;
  const deliveryFee = summary.type === 'delivery' && !legacy ? DELIVERY_FEE : 0;
  return { ...summary, lines, subtotal, deliveryFee, tax: summary.total - subtotal - deliveryFee, payment };
}

export const setOrderStatus = (id: number, status: OrderStatus) => request<OrderDto>('PATCH', `/api/orders/${id}/status?status=${status}`);

// ---------- payments ----------
interface PaymentDto {
  id: number;
  paymentMethod: string;
  amount: number;
  paymentDate: string;
}

const paymentIn = (p: PaymentDto): PaymentRecord => ({
  id: p.id,
  method: p.paymentMethod.toUpperCase().startsWith('CASH') ? 'cash' : 'card',
  amount: toCents(p.amount),
  paidAt: timeIn(p.paymentDate),
  refunded: p.paymentMethod.trim().toUpperCase().endsWith('_REFUNDED'),
});

/** `approved: false` makes the backend answer 402 Payment declined. */
export async function pay(orderId: number, method: 'CARD' | 'CASH', approved = true): Promise<PaymentRecord> {
  return paymentIn(await request<PaymentDto>('POST', '/api/payments', { orderId, paymentMethod: method, approved }));
}

/** null when the order has not been paid yet. */
export async function paymentForOrder(orderId: number): Promise<PaymentRecord | null> {
  try {
    return paymentIn(await request<PaymentDto>('GET', `/api/payments/order/${orderId}`));
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

export async function refund(orderId: number): Promise<PaymentRecord> {
  return paymentIn(await request<PaymentDto>('POST', `/api/payments/order/${orderId}/refund`));
}

// ---------- receipts ----------
/** The receipt text, or null when the order has no payment yet (the backend needs one). */
export async function receipt(orderId: number): Promise<string | null> {
  try {
    return await request<string>('GET', `/api/receipts/${orderId}`, undefined, { text: true });
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}
