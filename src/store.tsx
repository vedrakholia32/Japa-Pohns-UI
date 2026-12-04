import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Account, CartLine, Customer, Draft, MenuItem, Order, Payment, Refund, Route } from './types';
import { SEED_ACCOUNTS, SEED_CUSTOMERS, SEED_MENU, seedOrders } from './seed';
import { computeTotals, sameConfig } from './lib/format';

/**
 * Front-end data layer. Everything lives in localStorage for now; each method maps to a
 * backend call the Java/SQL services will provide (Customer.findByPhone, Order.saveOrder,
 * Payment.refund, Manager.manageMenu, ...).
 */

const DATA_KEY = 'japapohns-pos-v1';
const SESSION_KEY = 'japapohns-session';
export const MAX_ATTEMPTS = 3;
export const LOCK_MS = 15 * 60_000;

interface Lockout {
  failures: number;
  lockedUntil?: number;
}

export interface Data {
  accounts: Account[];
  customers: Customer[];
  menu: MenuItem[];
  orders: Order[];
  nextOrderId: number;
  lockouts: Record<string, Lockout>;
  settings: { printerOffline: boolean };
}

function freshData(): Data {
  return {
    accounts: SEED_ACCOUNTS,
    customers: SEED_CUSTOMERS,
    menu: SEED_MENU,
    orders: seedOrders(),
    nextOrderId: 1042,
    lockouts: {},
    settings: { printerOffline: false },
  };
}

function loadData(): Data {
  try {
    const raw = localStorage.getItem(DATA_KEY);
    if (raw) return JSON.parse(raw) as Data;
  } catch {
    /* fall through to seed */
  }
  return freshData();
}

const newId = (prefix: string) => `${prefix}${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

export interface Store {
  data: Data;
  user: Account | null;
  route: Route;
  draft: Draft | null;
  go(r: Route): void;
  login(a: Account): void;
  logout(): void;
  setDraft(d: Draft | null): void;
  customer(id?: string): Customer | undefined;
  findByPhone(digits: string): Customer | undefined;
  saveCustomer(c: Omit<Customer, 'id'> & { id?: string }): Customer;
  deleteCustomer(id: string): void;
  addLine(l: Omit<CartLine, 'uid'>): void;
  setLineQty(uid: string, qty: number): void;
  removeLine(uid: string): void;
  placeOrder(p: Payment): Order;
  updateOrder(id: number, patch: Partial<Order>): void;
  addRefund(id: number, r: Refund): void;
  saveMenuItem(m: Omit<MenuItem, 'id'> & { id?: string }): MenuItem;
  registerFailure(username: string): Lockout;
  clearFailures(username: string): void;
  lockedUntil(username: string): number | undefined;
  setPrinterOffline(v: boolean): void;
  resetDemo(): void;
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Data>(loadData);
  const [user, setUser] = useState<Account | null>(() => {
    const u = sessionStorage.getItem(SESSION_KEY);
    return (u && loadData().accounts.find((a) => a.username === u)) || null;
  });
  const [route, setRoute] = useState<Route>(() => (user ? { name: 'dashboard' } : { name: 'splash' }));
  const [draft, setDraft] = useState<Draft | null>(null);

  useEffect(() => {
    localStorage.setItem(DATA_KEY, JSON.stringify(data));
  }, [data]);

  const go = useCallback((r: Route) => {
    setRoute(r);
    window.scrollTo(0, 0);
  }, []);

  const login = useCallback((a: Account) => {
    sessionStorage.setItem(SESSION_KEY, a.username);
    setUser(a);
    setDraft(null);
    setRoute({ name: 'dashboard' });
  }, []);

  const logout = useCallback(() => {
    sessionStorage.removeItem(SESSION_KEY);
    setUser(null);
    setDraft(null);
    setRoute({ name: 'splash' });
  }, []);

  const store = useMemo<Store>(() => {
    const key = (u: string) => u.trim().toLowerCase();
    return {
      data,
      user,
      route,
      draft,
      go,
      login,
      logout,
      setDraft,
      customer: (id) => (id ? data.customers.find((c) => c.id === id) : undefined),
      findByPhone: (digits) => data.customers.find((c) => c.phone === digits),
      saveCustomer: (c) => {
        const saved: Customer = { ...c, id: c.id ?? newId('C-') };
        setData((d) => ({
          ...d,
          customers: d.customers.some((x) => x.id === saved.id)
            ? d.customers.map((x) => (x.id === saved.id ? saved : x))
            : [...d.customers, saved],
        }));
        return saved;
      },
      deleteCustomer: (id) => setData((d) => ({ ...d, customers: d.customers.filter((c) => c.id !== id) })),
      addLine: (l) =>
        setDraft((dr) => {
          if (!dr) return dr;
          const hit = dr.lines.find((x) => sameConfig(x, l));
          const lines = hit
            ? dr.lines.map((x) => (x === hit ? { ...x, qty: x.qty + l.qty } : x))
            : [...dr.lines, { ...l, uid: newId('L') }];
          return { ...dr, lines };
        }),
      setLineQty: (uid, qty) =>
        setDraft((dr) => dr && { ...dr, lines: dr.lines.map((l) => (l.uid === uid ? { ...l, qty: Math.max(1, qty) } : l)) }),
      removeLine: (uid) => setDraft((dr) => dr && { ...dr, lines: dr.lines.filter((l) => l.uid !== uid) }),
      placeOrder: (payment) => {
        if (!draft) throw new Error('No order in progress');
        const c = data.customers.find((x) => x.id === draft.customerId);
        const order: Order = {
          id: data.nextOrderId,
          customerId: draft.customerId,
          customerName: c?.name ?? 'Walk-in',
          customerPhone: c?.phone ?? '',
          address: c?.address ?? '',
          type: draft.type,
          lines: draft.lines,
          ...computeTotals(draft.lines, draft.type),
          payment,
          status: payment.method === 'cash' ? 'Cash Due' : 'Paid',
          createdAt: Date.now(),
          takenBy: user?.name ?? '',
          refunds: [],
        };
        setData((d) => ({
          ...d,
          orders: [order, ...d.orders],
          nextOrderId: d.nextOrderId + 1,
          customers: d.customers.map((x) => (x.id === order.customerId ? { ...x, previousOrders: x.previousOrders + 1 } : x)),
        }));
        setDraft(null);
        return order;
      },
      updateOrder: (id, patch) =>
        setData((d) => ({ ...d, orders: d.orders.map((o) => (o.id === id ? { ...o, ...patch } : o)) })),
      addRefund: (id, r) =>
        setData((d) => ({
          ...d,
          orders: d.orders.map((o) => {
            if (o.id !== id) return o;
            const refunds = [...o.refunds, r];
            const refunded = refunds.reduce((s, x) => s + x.amount, 0);
            return { ...o, refunds, status: refunded >= o.total ? 'Refunded' : 'Partially Refunded' };
          }),
        })),
      saveMenuItem: (m) => {
        const saved: MenuItem = { ...m, id: m.id ?? newId('mi-') };
        setData((d) => ({
          ...d,
          menu: d.menu.some((x) => x.id === saved.id)
            ? d.menu.map((x) => (x.id === saved.id ? saved : x))
            : [...d.menu, saved],
        }));
        return saved;
      },
      registerFailure: (username) => {
        const k = key(username);
        const prev = data.lockouts[k] ?? { failures: 0 };
        const failures = prev.failures + 1;
        const next: Lockout = failures >= MAX_ATTEMPTS ? { failures, lockedUntil: Date.now() + LOCK_MS } : { failures };
        setData((d) => ({ ...d, lockouts: { ...d.lockouts, [k]: next } }));
        return next;
      },
      clearFailures: (username) =>
        setData((d) => {
          const lockouts = { ...d.lockouts };
          delete lockouts[key(username)];
          return { ...d, lockouts };
        }),
      lockedUntil: (username) => {
        const l = data.lockouts[key(username)];
        return l?.lockedUntil && l.lockedUntil > Date.now() ? l.lockedUntil : undefined;
      },
      setPrinterOffline: (v) => setData((d) => ({ ...d, settings: { ...d.settings, printerOffline: v } })),
      resetDemo: () => {
        setData(freshData());
        setDraft(null);
      },
    };
  }, [data, user, route, draft, go, login, logout]);

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore must be used inside StoreProvider');
  return s;
}
