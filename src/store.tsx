import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Account, CartLine, Category, Customer, Draft, MenuItem, OrderDetail, OrderStatus, OrderSummary, PaymentRecord, Route, Totals } from './types';
import * as api from './lib/api';
import { lookFor } from './data/menuLooks';
import { sameConfig, toCents } from './lib/format';

/**
 * App state. Customers, menu, orders, payments and receipts live on the backend (src/api.ts).
 * This browser keeps only the sign-in session, the login lockout, and menu extras the
 * backend has no fields for: photos and the Available switch.
 */

const SESSION_KEY = 'japapohns-session';
const LOCKOUT_KEY = 'japapohns-lockouts';
const MENU_LOCAL_KEY = 'japapohns-menu-local';
const CUSTOMER_CACHE_KEY = 'japapohns-customers';
export const MAX_ATTEMPTS = 3;
export const LOCK_MS = 15 * 60_000;

interface Lockout {
  failures: number;
  lockedUntil?: number;
}

/** Per menu item, kept in this browser: `image: null` means the photo was removed. */
type MenuLocal = Record<string, { available?: boolean; image?: string | null }>;

function readJson<T>(storage: Storage, key: string, fallback: T): T {
  try {
    const raw = storage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

const newId = (prefix: string) => `${prefix}${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
const titleCase = (s: string) => s.replace(/(^|[\s._-])(\w)/g, (_, a: string, b: string) => a + b.toUpperCase());

function toMenuItem(dto: api.MenuDto, local: MenuLocal): MenuItem {
  const category: Category = api.categoryIn(dto.category);
  const look = lookFor(dto.name, category);
  const extra = local[String(dto.id)] ?? {};
  return {
    id: String(dto.id),
    name: dto.name,
    short: look.short,
    category,
    price: toCents(dto.price),
    available: extra.available ?? true,
    art: look.art,
    image: extra.image === null ? undefined : (extra.image ?? look.image),
  };
}

export type MenuStatus = 'loading' | 'ready' | 'error';

export interface Store {
  user: Account | null;
  route: Route;
  draft: Draft | null;
  menu: MenuItem[];
  menuStatus: MenuStatus;
  /** Message for the app-wide error dialog. */
  error: string | null;
  go(r: Route): void;
  fail(e: unknown): void;
  clearError(): void;

  /** Signs in; the caller then goes to the dashboard. */
  login(username: string, password: string): Promise<Account>;
  /** Re-checks the signed-in manager's password (refunds). */
  verifyPassword(password: string): Promise<boolean>;
  logout(message?: string): void;
  registerFailure(username: string): Lockout;
  clearFailures(username: string): void;
  lockedUntil(username: string): number | undefined;

  customer(id?: string): Customer | undefined;
  findByPhone(digits: string): Promise<Customer | null>;
  saveCustomer(c: api.CustomerInput, existing?: Customer): Promise<Customer>;
  deleteCustomer(c: Customer): Promise<void>;
  orderCount(customerId: string): Promise<number>;

  setDraft(d: Draft | null): void;
  addLine(l: Omit<CartLine, 'uid'>): void;
  setLineQty(uid: string, qty: number): void;
  removeLine(uid: string): void;
  /** Server-side totals for the cart. */
  quote(d: Draft): Promise<Totals>;
  /** Saves the order on the server (once per draft) and returns its id and total. */
  placeOrder(): Promise<{ orderId: number; total: number }>;
  pay(orderId: number, method: 'CARD' | 'CASH', approved?: boolean): Promise<PaymentRecord>;
  /** Ends the order flow after the order is saved. */
  finishDraft(): void;
  /** Throws away the draft; a saved but unpaid order is cancelled on the server. */
  cancelDraft(): void;

  listOrders(): Promise<OrderSummary[]>;
  getOrder(id: number): Promise<OrderDetail>;
  setOrderStatus(id: number, status: OrderStatus): Promise<void>;
  refund(orderId: number): Promise<PaymentRecord>;
  receipt(orderId: number): Promise<string | null>;
  customerName(customerId: string): string;

  reloadMenu(): Promise<void>;
  saveMenuItem(m: { id?: string; name: string; category: Category; price: number; available: boolean; image?: string }): Promise<MenuItem>;
  deleteMenuItem(id: string): Promise<void>;
  setAvailable(id: string, available: boolean): void;
}

const Ctx = createContext<Store | null>(null);

function restoreSession(): Account | null {
  const s = readJson<Account | null>(sessionStorage, SESSION_KEY, null);
  if (!s?.token) return null;
  api.setToken(s.token);
  return s;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Account | null>(restoreSession);
  const [route, setRoute] = useState<Route>(() => (user ? { name: 'dashboard' } : { name: 'splash' }));
  const [draft, setDraftState] = useState<Draft | null>(null);
  const [menuDtos, setMenuDtos] = useState<api.MenuDto[]>([]);
  const [menuStatus, setMenuStatus] = useState<MenuStatus>('loading');
  const [menuLocal, setMenuLocal] = useState<MenuLocal>(() => readJson(localStorage, MENU_LOCAL_KEY, {}));
  const [customers, setCustomers] = useState<Record<string, Customer>>(() => readJson(localStorage, CUSTOMER_CACHE_KEY, {}));
  const [lockouts, setLockouts] = useState<Record<string, Lockout>>(() => readJson(localStorage, LOCKOUT_KEY, {}));
  const [error, setError] = useState<string | null>(null);
  const draftRef = useRef(draft);
  draftRef.current = draft;

  useEffect(() => localStorage.setItem(MENU_LOCAL_KEY, JSON.stringify(menuLocal)), [menuLocal]);
  useEffect(() => localStorage.setItem(CUSTOMER_CACHE_KEY, JSON.stringify(customers)), [customers]);
  useEffect(() => localStorage.setItem(LOCKOUT_KEY, JSON.stringify(lockouts)), [lockouts]);

  const menu = useMemo(() => menuDtos.map((d) => toMenuItem(d, menuLocal)), [menuDtos, menuLocal]);
  const menuRef = useRef(menu);
  menuRef.current = menu;

  const go = useCallback((r: Route) => {
    setRoute(r);
    window.scrollTo(0, 0);
  }, []);

  const fail = useCallback((e: unknown) => {
    setError(e instanceof Error ? e.message : String(e));
  }, []);

  const logout = useCallback((message?: string) => {
    sessionStorage.removeItem(SESSION_KEY);
    api.setToken(null);
    setUser(null);
    setDraftState(null);
    setRoute({ name: 'splash' });
    if (message) setError(message);
  }, []);

  useEffect(() => {
    api.setUnauthorizedHandler(() => logout('Your session has ended (the server may have restarted). Please log in again.'));
    return () => api.setUnauthorizedHandler(null);
  }, [logout]);

  const reloadMenu = useCallback(async () => {
    setMenuStatus('loading');
    try {
      setMenuDtos(await api.getMenu());
      setMenuStatus('ready');
    } catch (e) {
      setMenuStatus('error');
      throw e;
    }
  }, []);

  useEffect(() => {
    reloadMenu().catch(() => {});
  }, [reloadMenu]);

  const remember = useCallback((c: Customer) => setCustomers((all) => ({ ...all, [c.id]: c })), []);

  /** Cancels a saved, unpaid order that the cashier walked away from. */
  const dropPlaced = useCallback((d: Draft | null) => {
    if (d?.placed) api.setOrderStatus(d.placed.orderId, 'CANCELLED').catch(() => {});
  }, []);

  /** Changes the cart; a cart that was already saved as an order must be saved again. */
  const editLines = useCallback(
    (fn: (lines: CartLine[]) => CartLine[]) => {
      const d = draftRef.current;
      if (!d) return;
      dropPlaced(d);
      setDraftState({ ...d, lines: fn(d.lines), placed: undefined });
    },
    [dropPlaced],
  );

  const store = useMemo<Store>(() => {
    const key = (u: string) => u.trim().toLowerCase();
    return {
      user,
      route,
      draft,
      menu,
      menuStatus,
      error,
      go,
      fail,
      clearError: () => setError(null),

      login: async (username, password) => {
        const r = await api.login(username.trim(), password);
        const account: Account = { username: username.trim(), name: titleCase(username.trim()), role: r.role, token: r.token };
        api.setToken(r.token);
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(account));
        setUser(account);
        setDraftState(null);
        reloadMenu().catch(() => {});
        return account;
      },
      verifyPassword: async (password) => {
        if (!user) return false;
        try {
          const r = await api.login(user.username, password);
          const account = { ...user, token: r.token };
          api.setToken(r.token);
          sessionStorage.setItem(SESSION_KEY, JSON.stringify(account));
          setUser(account);
          return true;
        } catch (e) {
          if (e instanceof api.ApiError && e.status === 401) return false;
          throw e;
        }
      },
      logout: (message) => {
        dropPlaced(draftRef.current);
        logout(message);
      },
      registerFailure: (username) => {
        const k = key(username);
        const failures = (lockouts[k]?.failures ?? 0) + 1;
        const next: Lockout = failures >= MAX_ATTEMPTS ? { failures, lockedUntil: Date.now() + LOCK_MS } : { failures };
        setLockouts((l) => ({ ...l, [k]: next }));
        return next;
      },
      clearFailures: (username) =>
        setLockouts((l) => {
          const copy = { ...l };
          delete copy[key(username)];
          return copy;
        }),
      lockedUntil: (username) => {
        const l = lockouts[key(username)];
        return l?.lockedUntil && l.lockedUntil > Date.now() ? l.lockedUntil : undefined;
      },

      customer: (id) => (id ? customers[id] : undefined),
      findByPhone: async (digits) => {
        const c = await api.findCustomer(digits);
        if (c) remember(c);
        return c;
      },
      saveCustomer: async (input, existing) => {
        const c = existing ? await api.updateCustomer(input) : await api.createCustomer(input);
        remember(c);
        return c;
      },
      deleteCustomer: async (c) => {
        await api.deleteCustomer(c.phone);
        setCustomers((all) => {
          const copy = { ...all };
          delete copy[c.id];
          return copy;
        });
      },
      orderCount: async (customerId) => (await api.customerOrders(customerId)).filter((o) => o.status !== 'CANCELLED').length,

      setDraft: (d) => {
        const prev = draftRef.current;
        if (prev?.placed && d?.placed?.orderId !== prev.placed.orderId) dropPlaced(prev);
        setDraftState(d);
      },
      addLine: (l) =>
        editLines((lines) => {
          const hit = lines.find((x) => sameConfig(x, l));
          return hit ? lines.map((x) => (x === hit ? { ...x, qty: x.qty + l.qty } : x)) : [...lines, { ...l, uid: newId('L') }];
        }),
      setLineQty: (uid, qty) => editLines((lines) => lines.map((l) => (l.uid === uid ? { ...l, qty: Math.max(1, qty) } : l))),
      removeLine: (uid) => editLines((lines) => lines.filter((l) => l.uid !== uid)),
      quote: (d) => {
        const c = customers[d.customerId];
        return api.calculate(c?.phone ?? '', d.type, d.lines);
      },
      placeOrder: async () => {
        const d = draftRef.current;
        if (!d) throw new Error('No order in progress.');
        if (d.placed) return d.placed;
        const c = customers[d.customerId];
        if (!c) throw new Error('Look up the customer again before placing the order.');
        const placed = await api.createOrder(c.phone, d.type, d.lines);
        setDraftState((cur) => (cur === d ? { ...d, placed } : cur));
        draftRef.current = { ...d, placed };
        return placed;
      },
      pay: (orderId, method, approved = true) => api.pay(orderId, method, approved),
      finishDraft: () => setDraftState(null),
      cancelDraft: () => {
        dropPlaced(draftRef.current);
        setDraftState(null);
      },

      listOrders: () => api.listOrders(),
      getOrder: (id) => api.getOrder(id, menuRef.current),
      setOrderStatus: async (id, status) => {
        await api.setOrderStatus(id, status);
      },
      refund: (orderId) => api.refund(orderId),
      receipt: (orderId) => api.receipt(orderId),
      customerName: (customerId) => customers[customerId]?.name ?? `Customer #${customerId}`,

      reloadMenu,
      saveMenuItem: async (m) => {
        const input = { name: m.name, category: m.category, price: m.price };
        const dto = m.id ? await api.updateMenuItem(m.id, input) : await api.addMenuItem(input);
        const id = String(dto.id);
        // Keep the bundled photo by default; remember an upload, or that the photo was removed (null).
        const defaultImage = lookFor(dto.name, api.categoryIn(dto.category)).image;
        const image = m.image === defaultImage ? undefined : (m.image ?? null);
        const nextLocal: MenuLocal = { ...menuLocal, [id]: { available: m.available, image } };
        setMenuLocal(nextLocal);
        setMenuDtos((all) => (all.some((x) => x.id === dto.id) ? all.map((x) => (x.id === dto.id ? dto : x)) : [...all, dto]));
        return toMenuItem(dto, nextLocal);
      },
      deleteMenuItem: async (id) => {
        await api.deleteMenuItem(id);
        setMenuDtos((all) => all.filter((x) => String(x.id) !== id));
        setMenuLocal((l) => {
          const copy = { ...l };
          delete copy[id];
          return copy;
        });
      },
      setAvailable: (id, available) => setMenuLocal((l) => ({ ...l, [id]: { ...l[id], available } })),
    };
  }, [user, route, draft, menu, menuStatus, error, go, fail, logout, reloadMenu, remember, dropPlaced, editLines, lockouts, customers, menuLocal]);

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore must be used inside StoreProvider');
  return s;
}

/** Runs an async loader when `deps` change; returns its result, error and a reload function. */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ data?: T; error?: string; loading: boolean }>({ loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    setState((s) => ({ data: s.data, loading: true }));
    load().then(
      (data) => live && setState({ data, loading: false }),
      (e: unknown) => live && setState({ error: e instanceof Error ? e.message : String(e), loading: false }),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...state, reload: () => setTick((t) => t + 1) };
}
