/**
 * End-to-end tests: drive the built app in headless Chrome against a running backend,
 * grouped by the five requirements in the SWE 3313 project brief, plus login and manager
 * tools. Results are checked on the server through the API, not just on screen.
 *
 * Needs the backend running locally (default http://localhost:8080; set API_TARGET to
 * change it). The tests create customers, orders and menu items, so they refuse to run
 * against a server that is not on this computer unless E2E_ALLOW_REMOTE=1.
 *
 * Run with `npm run test:e2e` (builds first). Set CHROME_PATH if Chrome is not in the
 * default macOS location.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import puppeteer, { type Browser, type BrowserContext, type Page } from 'puppeteer-core';
import { preview, type PreviewServer } from 'vite';
import { fileURLToPath } from 'node:url';

const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const API = (process.env.API_TARGET ||= 'http://localhost:8080').replace(/\/$/, '');

let server: PreviewServer;
let browser: Browser;
let page: Page;
let context: BrowserContext | undefined;
let base = '';
let managerToken = '';
const pageErrors: string[] = [];

// ---------- backend helpers ----------
async function api<T = unknown>(method: string, path: string, body?: unknown, token = managerToken): Promise<{ status: number; data: T }> {
  const res = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { 'X-Session-Token': token } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data: unknown = text;
  try {
    data = text ? JSON.parse(text) : undefined;
  } catch {
    /* plain text */
  }
  return { status: res.status, data: data as T };
}

let phoneSeq = 0;
/** A phone number no other test (or earlier run) has used. */
const newPhone = () => `9${String(Date.now()).slice(-7)}${String(++phoneSeq).padStart(2, '0')}`;

interface CustomerDto {
  id: number;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  address: string;
  subdivision: string;
  nearestIntersection: string;
  cardType: string | null;
  deliveryNotes: string | null;
}

async function makeCustomer(over: Partial<CustomerDto> = {}): Promise<CustomerDto> {
  const body = {
    firstName: 'Sarah',
    lastName: 'Miller',
    phoneNumber: newPhone(),
    address: '214 Maple Ridge Dr, Suwanee, GA',
    subdivision: 'Maple Ridge',
    nearestIntersection: 'Peachtree Pkwy & Lawrenceville Rd',
    cardType: 'VISA',
    deliveryNotes: 'Gate code 1234',
    ...over,
  };
  const r = await api<CustomerDto>('POST', '/api/customers', body);
  expect(r.status).toBe(201);
  return r.data;
}

const getCustomer = (phone: string) => api<CustomerDto>('GET', `/api/customers/${phone}`);
const getOrder = (id: number) => api<{ order: { status: string; totalAmount: number; orderType: string; customerId: number }; items: unknown[] }>('GET', `/api/orders/${id}`);
const getPayment = (orderId: number) => api<{ paymentMethod: string; amount: number }>('GET', `/api/payments/order/${orderId}`);

/** Menu items the tests need beyond the backend's three seed items. */
const EXTRA_MENU = [
  { name: 'Garlic Knots', category: 'SIDE', price: 5.99 },
  { name: 'Breadsticks', category: 'SIDE', price: 4.99 },
  { name: 'Sprite 2L', category: 'BEVERAGE', price: 3.49 },
  { name: 'Fudge Brownie', category: 'DESSERT', price: 3.99 },
  { name: 'Chocolate Chip Cookie', category: 'DESSERT', price: 2.49 },
];

beforeAll(async () => {
  const host = new URL(API).hostname;
  if (!['localhost', '127.0.0.1', '::1'].includes(host) && process.env.E2E_ALLOW_REMOTE !== '1') {
    throw new Error(`Refusing to write test data to ${API}. Point API_TARGET at a local backend, or set E2E_ALLOW_REMOTE=1.`);
  }
  const login = await api<{ token: string }>('POST', '/api/auth/login', { username: 'manager', password: 'manager123' }, '').catch(() => {
    throw new Error(`No backend at ${API}. Start it (see backend-endpoints.md) or set API_TARGET.`);
  });
  managerToken = login.data.token;
  const menu = (await api<{ name: string }[]>('GET', '/api/menu')).data;
  for (const m of EXTRA_MENU) if (!menu.some((x) => x.name === m.name)) await api('POST', '/api/menu', m);

  server = await preview({ preview: { port: 0, strictPort: false, open: false }, logLevel: 'silent' });
  base = server.resolvedUrls!.local[0]!;
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, defaultViewport: { width: 1456, height: 816 } });
}, 60_000);

afterAll(async () => {
  await browser?.close();
  if (server) await new Promise<void>((r) => server.httpServer.close(() => r()));
});

// ---------- browser helpers ----------
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Every test starts in a brand-new browser profile with empty storage. */
async function fresh() {
  await context?.close();
  context = await browser.createBrowserContext();
  page = await context.newPage();
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  // A 404 from a lookup (new customer, unpaid order) is expected; anything else is a bug.
  page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && pageErrors.push(m.text()));
  await page.goto(base);
  await waitText('Start');
}

/** Click the last enabled element whose text is exactly `text` (else contains it). */
async function click(text: string, selector = 'button') {
  await page
    .waitForFunction(
      (t, s) => [...document.querySelectorAll<HTMLButtonElement>(s)].some((e) => !e.disabled && e.textContent!.trim().includes(t)),
      { timeout: 8000 },
      text,
      selector,
    )
    .catch(() => {
      throw new Error(`No enabled ${selector} with text "${text}"`);
    });
  await page.evaluate(
    (t, s) => {
      const all = [...document.querySelectorAll<HTMLButtonElement>(s)].filter((e) => !e.disabled);
      const exact = all.filter((e) => e.textContent!.trim() === t);
      const els = exact.length ? exact : all.filter((e) => e.textContent!.trim().includes(t));
      els[els.length - 1]!.click();
    },
    text,
    selector,
  );
  await sleep(60);
}

async function fill(selector: string, value: string) {
  await page.waitForSelector(selector);
  await page.focus(selector);
  await page.$eval(selector, (e) => (e as HTMLInputElement).select());
  await page.keyboard.press('Backspace');
  if (value) await page.type(selector, value);
}

async function waitText(text: string, timeout = 8000) {
  await page
    .waitForFunction((t) => document.body.innerText.includes(t), { timeout }, text)
    .catch(async () => {
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/fail-${Date.now()}.png` });
      throw new Error(`Timed out waiting for text "${text}"`);
    });
}

const bodyText = () => page.evaluate(() => document.body.innerText);
const hasText = async (t: string) => (await bodyText()).includes(t);
const modalTitle = () => page.evaluate(() => document.querySelector('#modal-title')?.textContent?.trim() ?? null);
const fieldErrors = () => page.evaluate(() => [...document.querySelectorAll('.field-error')].map((e) => e.textContent!.trim()));

async function login(username: string, password: string) {
  await click('Start');
  await fill('#username', username);
  await fill('#password', password);
  await click('Log In');
  await waitText(username === 'manager' ? 'Manager dashboard' : 'Start new order');
}
const asEmployee = async () => (await fresh(), await login('employee', 'pizza123'));
const asManager = async () => (await fresh(), await login('manager', 'manager123'));

async function search(phone: string) {
  await fill('input[inputmode=tel]', phone);
  await click('Search');
}

async function startOrderFor(phone: string, type: 'Pickup' | 'Delivery' = 'Delivery') {
  await click('Start new order');
  await search(phone);
  await waitText('Start order');
  await click(type);
  await click('Start order');
  await waitText('Order Summary');
}

async function openItem(category: string, name: string) {
  await click(category);
  await page.waitForSelector(`button.add-btn[aria-label="Add ${name}"]`);
  await page.click(`button.add-btn[aria-label="Add ${name}"]`);
  await sleep(60);
}

async function addPizza(name: string, opts: { size?: string; crust?: string; sauce?: string; toppings?: string[]; qty?: number } = {}) {
  await openItem('Pizzas', name);
  await waitText('Add to order');
  for (const choice of [opts.size, opts.crust, opts.sauce]) if (choice) await click(choice);
  for (const t of opts.toppings ?? []) await click(t);
  for (let q = 1; q < (opts.qty ?? 1); q++) await page.click('button[aria-label="Increase quantity"]');
  await click('Add to order');
  await waitText('Order Summary');
}

async function addDrink(name: string, size: string) {
  await openItem('Drinks', name);
  await waitText('Add to order');
  await click(size);
  await click('Add to order');
  await waitText('Order Summary');
}

/** Medium thin Cheese Pizza + Pepperoni ($13.99) and a Big Soda ($3.49). */
async function buildCart() {
  await addPizza('Cheese Pizza', { size: 'Medium', crust: 'Thin', toppings: ['Pepperoni'] });
  await addDrink('Soda', 'Big');
}

async function payByCard(number = '4111 1111 1111 4821') {
  await click('Continue');
  await fill('#pc-number', number);
  await fill('#pc-expiry', '0930');
  await fill('#pc-cvv', '123');
  await fill('#pc-zip', '30024');
  await click('Pay $');
}

const orderIdOnScreen = async () => Number((await bodyText()).match(/Order #(\d+)/)![1]);

/** Places a card or cash order for a new customer and returns the order id. */
async function placedOrder(method: 'card' | 'cash', type: 'Pickup' | 'Delivery' = 'Delivery', customer?: CustomerDto) {
  const c = customer ?? (await makeCustomer());
  await startOrderFor(c.phoneNumber, type);
  await buildCart();
  await click('View Cart');
  await click('Proceed to payment');
  if (method === 'card') await payByCard();
  else {
    await click('Cash');
    await click('Send to kitchen');
  }
  await waitText(method === 'card' ? 'Payment approved' : 'Order sent to kitchen');
  return { id: await orderIdOnScreen(), customer: c };
}

/** From the approved screen through the receipt back to the dashboard. */
async function finishToDashboard() {
  await click('Print receipt');
  await waitText('Ready to print');
  await click('Done');
  await waitText('Start new order');
}

async function openOrder(id: number) {
  if (!(await page.$('.history-search input'))) await click('Order history');
  await page.waitForSelector('.history-search input');
  await fill('.history-search input', String(id));
  await page.waitForFunction((i) => [...document.querySelectorAll('tbody tr td:first-child')].some((td) => td.textContent === String(i)), { timeout: 8000 }, id);
  await page.evaluate((i) => {
    const row = [...document.querySelectorAll('tbody tr')].find((r) => r.querySelector('td')?.textContent === String(i));
    row!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
  }, id);
  await waitText(`Order #${id}`);
  await waitText('Reprint receipt');
}

// =====================================================================
describe('Login and access control', () => {
  it('shows attempts remaining after a wrong password', async () => {
    await fresh();
    await click('Start');
    await fill('#username', 'employee');
    await fill('#password', 'wrong');
    await click('Log In');
    await waitText('2 attempts remaining');
  });

  it('locks the account after 3 failures, even with the right password afterwards', async () => {
    await fresh();
    await click('Start');
    for (let i = 0; i < 3; i++) {
      await fill('#username', 'employee');
      await fill('#password', 'nope');
      await click('Log In');
      await waitText(`${2 - i} attempt`);
      if (i === 2) break;
    }
    await waitText('Maximum Attempts Reached');
    await click('OK');
    await fill('#password', 'pizza123');
    await click('Log In');
    expect(await modalTitle()).toBe('Maximum Attempts Reached');
  });

  it('employee logs in with the backend account, sees the employee dashboard, and logs out', async () => {
    await asEmployee();
    expect(await hasText("Today's orders")).toBe(true);
    expect(await hasText('Menu management')).toBe(false);
    await click('Log out');
    await waitText('Pickup & delivery ordering');
  });

  it('manager logs in and sees manager tools', async () => {
    await asManager();
    for (const t of ['Order history', 'Refunds', 'Menu management', 'Customer records', 'Orders today']) expect(await hasText(t)).toBe(true);
  });

  it('a session the server no longer knows sends the user back to sign in', async () => {
    await fresh();
    await page.evaluate(() => sessionStorage.setItem('japapohns-session', JSON.stringify({ username: 'employee', name: 'Employee', role: 'employee', token: 'expired-token' })));
    await page.goto(base);
    await waitText('Start new order');
    await click("Today's orders");
    await waitText('Your session has ended');
    await click('OK');
    await waitText('Pickup & delivery ordering');
  });
});

describe('Req 1 – customer records keyed by phone number', () => {
  it('rejects a phone number that is not 10 digits', async () => {
    await asEmployee();
    await click('Customer records');
    await search('770555');
    expect(await fieldErrors()).toContain('Enter a 10-digit phone number.');
  });

  it('looks the customer up as soon as the 10th digit is typed', async () => {
    const c = await makeCustomer();
    await asEmployee();
    await click('Customer records');
    await fill('input[inputmode=tel]', c.phoneNumber);
    await waitText('Start order');
    expect(await hasText(`${c.firstName} ${c.lastName}`)).toBe(true);
  });

  it('creates a new customer with address, locating info and charge account on the server', async () => {
    await asEmployee();
    const phone = newPhone();
    await click('Start new order');
    await search(phone);
    await waitText('No customer with');
    await click('Create customer');
    await click('Save customer');
    expect(await fieldErrors()).toEqual(expect.arrayContaining(['First name is required.', 'Last name is required.', 'Address is required for delivery.']));
    await fill('#cf-firstName', 'Dana');
    await fill('#cf-lastName', 'Brooks');
    await fill('#cf-address', '77 Elm St, Suwanee, GA');
    await fill('#cf-subdivision', 'Elm Park');
    await fill('#cf-intersection', 'Main & 5th');
    await page.select('#cf-cardType', 'MASTERCARD');
    await fill('#cf-notes', 'Blue door');
    await click('Save customer');
    await waitText('Dana Brooks was added.');
    const saved = await getCustomer(phone);
    expect(saved.status).toBe(200);
    // deliveryNotes is not checked: the backend does not store it yet (@Transient in CustomerEntity).
    expect(saved.data).toMatchObject({ firstName: 'Dana', lastName: 'Brooks', address: '77 Elm St, Suwanee, GA', subdivision: 'Elm Park', nearestIntersection: 'Main & 5th', cardType: 'MASTERCARD' });
    await click('Start order');
    await waitText('Dana Brooks · Delivery');
  });

  it('will not save two customers with the same phone number', async () => {
    await asEmployee();
    const phone = newPhone();
    await click('Customer records');
    await search(phone);
    await click('Create customer');
    await makeCustomer({ phoneNumber: phone }); // someone else saves it first
    await fill('#cf-firstName', 'Dup');
    await fill('#cf-lastName', 'Licate');
    await fill('#cf-address', '1 Main St');
    await click('Save customer');
    await waitText('This number already belongs to another customer.');
  });

  it('edits an existing customer on the server', async () => {
    const c = await makeCustomer();
    await asEmployee();
    await click('Customer records');
    await search(c.phoneNumber);
    await click('Edit');
    expect(await page.$eval('#cf-phone', (e) => (e as HTMLInputElement).readOnly)).toBe(true);
    await fill('#cf-address', '900 New Rd, Duluth, GA');
    await click('Save changes');
    await waitText('Changes saved.');
    expect((await getCustomer(c.phoneNumber)).data.address).toBe('900 New Rd, Duluth, GA');
  });

  it('only a manager can delete a customer', async () => {
    const c = await makeCustomer();
    await asEmployee();
    await click('Customer records');
    await search(c.phoneNumber);
    await waitText('Start order');
    expect(await page.$$eval('.screen-foot button', (bs) => bs.map((b) => b.textContent!.trim()))).not.toContain('Delete');

    await asManager();
    await click('Customer records');
    await search(c.phoneNumber);
    await click('Delete');
    await click('Yes, Delete');
    await waitText('Customer Deleted');
    expect((await getCustomer(c.phoneNumber)).status).toBe(404);
  });
});

describe('Req 3 – existing customer info comes up for each transaction', () => {
  it('shows address, locating info, charge account and order count', async () => {
    const c = await makeCustomer({ firstName: 'Lena', lastName: 'Cho' });
    await asEmployee();
    await placedOrder('card', 'Pickup', c);
    await click('Print receipt');
    await click('New order');
    await search(c.phoneNumber);
    await waitText('Lena Cho');
    for (const t of ['214 Maple Ridge Dr', 'Maple Ridge', 'Peachtree Pkwy & Lawrenceville Rd', 'Visa']) expect(await hasText(t)).toBe(true);
    await waitText('1 previous order');
  });
});

describe('Req 5 – menu and fast order entry', () => {
  it('shows the server menu by category, with sizes for pizzas and drinks', async () => {
    const c = await makeCustomer();
    await asEmployee();
    await startOrderFor(c.phoneNumber);
    expect(await hasText('Cheese')).toBe(true);
    await click('Sides');
    await waitText('Garlic Knots');
    await click('Desserts');
    await waitText('Fudge Brownie');
    await click('Drinks');
    await waitText('Soda');
  });

  it('prices a pizza with the backend rules: Medium +$2, $1 per topping', async () => {
    const c = await makeCustomer();
    await asEmployee();
    await startOrderFor(c.phoneNumber);
    await openItem('Pizzas', 'Cheese Pizza');
    await waitText('Add to order · $12.99'); // default Medium: 10.99 + 2.00
    for (const t of ['Thin', 'Alfredo', 'Pepperoni', 'Mushroom']) await click(t);
    await waitText('Add to order · $14.99');
    await click('X-Large');
    await waitText('Add to order · $18.99');
    await click('Add to order');
    await waitText('X-Large Cheese (Thin, Alfredo, Pepperoni, Mushroom)');
  });

  it('drinks have Small / Medium / Big sizes', async () => {
    const c = await makeCustomer();
    await asEmployee();
    await startOrderFor(c.phoneNumber);
    await openItem('Drinks', 'Soda');
    await waitText('Add to order · $2.99'); // default Medium: 2.49 + 0.50
    await click('Big');
    await waitText('Add to order · $3.49');
  });

  it('adding the same item twice increases the quantity instead of a new line', async () => {
    const c = await makeCustomer();
    await asEmployee();
    await startOrderFor(c.phoneNumber);
    await openItem('Sides', 'Garlic Knots');
    await openItem('Sides', 'Garlic Knots');
    await waitText('2 × Garlic Knots');
  });

  it('cart: change quantity, remove an item, and show the empty state', async () => {
    const c = await makeCustomer();
    await asEmployee();
    await startOrderFor(c.phoneNumber);
    await openItem('Sides', 'Breadsticks');
    await click('View Cart');
    await page.click('button[aria-label="Increase Breadsticks"]');
    await waitText('$9.98');
    await page.click('button[aria-label="Remove Breadsticks"]');
    await click('Remove');
    await waitText('Your cart is empty');
  });

  it('a manager hides an item and it disappears from the order menu', async () => {
    await asManager();
    await click('Menu management');
    await waitText('Chocolate Chip Cookie');
    await page.evaluate(() => {
      const row = [...document.querySelectorAll('tbody tr')].find((r) => r.textContent!.includes('Chocolate Chip Cookie'))!;
      [...row.querySelectorAll('button')].find((b) => b.textContent!.includes('Hide'))!.click();
    });
    await waitText('Hidden');
    const c = await makeCustomer();
    await click('Back');
    await startOrderFor(c.phoneNumber);
    await click('Desserts');
    await waitText('Fudge Brownie');
    expect(await hasText('Chocolate Chip Cookie')).toBe(false);
  });
});

describe('Req 2 – bills and payments (cash or credit card)', () => {
  it('cart totals come from the server: subtotal, $3 delivery, 7% tax', async () => {
    const c = await makeCustomer();
    await asEmployee();
    await startOrderFor(c.phoneNumber, 'Delivery');
    await buildCart();
    await click('View Cart');
    // 13.99 + 3.49 = 17.48; tax 1.22; delivery 3.00; total 21.70
    const calc = await api<{ subtotal: number; deliveryFee: number; tax: number; total: number }>('POST', '/api/orders/calculate', {
      phoneNumber: c.phoneNumber,
      orderType: 'DELIVERY',
      items: [
        { menuItemId: 1, quantity: 1, size: 'MEDIUM', crustType: 'THIN', sauceType: 'MARINARA', toppings: ['Pepperoni'] },
        { menuItemId: 3, quantity: 1, size: 'BIG', toppings: [] },
      ],
    });
    expect(calc.data).toEqual({ subtotal: 17.48, deliveryFee: 3, tax: 1.22, total: 21.7 });
    for (const t of ['$17.48', '$3.00', '$1.22', '$21.70']) await waitText(t);
  });

  it('pickup orders have no delivery fee', async () => {
    const c = await makeCustomer();
    await asEmployee();
    await startOrderFor(c.phoneNumber, 'Pickup');
    await buildCart();
    await click('View Cart');
    await waitText('$18.70');
    expect(await hasText('Delivery fee')).toBe(false);
  });

  it('validates the card form', async () => {
    const c = await makeCustomer();
    await asEmployee();
    await startOrderFor(c.phoneNumber);
    await buildCart();
    await click('View Cart');
    await click('Proceed to payment');
    await click('Continue');
    await fill('#pc-name', '');
    await click('Pay $');
    expect(await fieldErrors()).toEqual(['Enter a valid card number.', 'Enter the name on the card.', 'Use MM / YY, not expired.', '3–4 digits.', '5-digit ZIP.']);
  });

  it('a declined card is reported by the server and leaves no payment; cancelling cancels the order', async () => {
    const c = await makeCustomer();
    await asEmployee();
    await startOrderFor(c.phoneNumber);
    await buildCart();
    await click('View Cart');
    await click('Proceed to payment');
    await payByCard('4000 0000 0000 0002');
    await waitText('Payment declined');
    const orders = (await api<{ id: number; customerId: number; status: string }[]>('GET', '/api/orders')).data.filter((o) => o.customerId === c.id);
    expect(orders).toHaveLength(1);
    expect((await getPayment(orders[0]!.id)).status).toBe(404);
    await click('Cancel Order');
    await waitText('Start new order');
    await expect.poll(async () => (await getOrder(orders[0]!.id)).data.order.status).toBe('CANCELLED');
  });

  it('retrying a declined card with a good card pays the same order', async () => {
    const c = await makeCustomer();
    await asEmployee();
    await startOrderFor(c.phoneNumber);
    await buildCart();
    await click('View Cart');
    await click('Proceed to payment');
    await payByCard('4000 0000 0000 0002');
    await waitText('Payment declined');
    await click('Try Again'); // same card, declined again
    await waitText('Payment declined');
    await page.keyboard.press('Escape');
    await fill('#pc-number', '4111111111114821');
    await click('Pay $');
    await waitText('Payment approved');
    const orders = (await api<{ id: number; customerId: number }[]>('GET', '/api/orders')).data.filter((o) => o.customerId === c.id);
    expect(orders).toHaveLength(1);
  });

  it('an approved card payment is saved with the type and amount', async () => {
    await asEmployee();
    const { id } = await placedOrder('card', 'Delivery');
    await waitText('$21.70');
    const pay = await getPayment(id);
    expect(pay.status).toBe(200);
    expect(pay.data.paymentMethod).toMatch(/^CARD_ORDER_/);
    expect(pay.data.amount).toBe(21.7);
    expect((await getOrder(id)).data.order).toMatchObject({ orderType: 'DELIVERY', totalAmount: 21.7, status: 'PLACED' });
  });

  it('card on file is offered for customers with a charge account', async () => {
    const withCard = await makeCustomer({ cardType: 'MASTERCARD' });
    await asEmployee();
    await startOrderFor(withCard.phoneNumber, 'Pickup');
    await openItem('Sides', 'Breadsticks');
    await click('View Cart');
    await click('Proceed to payment');
    await waitText('Mastercard charge account');
    await click('Card on File');
    await click('Charge $');
    await waitText('Payment approved');
    expect((await getPayment(await orderIdOnScreen())).data.paymentMethod).toMatch(/^CARD/);

    const noCard = await makeCustomer({ cardType: null });
    await click('Print receipt');
    await click('New order');
    await search(noCard.phoneNumber);
    await click('Start order');
    await openItem('Sides', 'Breadsticks');
    await click('View Cart');
    await click('Proceed to payment');
    expect(await hasText('Card on File')).toBe(false);
  });

  it('a cash order is saved unpaid, then the cash payment is recorded', async () => {
    await asManager();
    const { id } = await placedOrder('cash', 'Pickup');
    await waitText('Cash due');
    expect((await getPayment(id)).status).toBe(404);
    await finishToDashboard();
    await click('Order history');
    await fill('.history-search input', String(id));
    await page.waitForFunction(
      (i) => [...document.querySelectorAll('tbody tr')].some((r) => r.querySelector('td')?.textContent === String(i) && r.textContent!.includes('Cash Due')),
      { timeout: 8000 },
      id,
    );
    await openOrder(id);
    await waitText('Cash Due');
    await click('Record cash payment');
    await click('Cash Received');
    await waitText('Paid in cash');
    const pay = await getPayment(id);
    expect(pay.data.paymentMethod).toMatch(/^CASH_ORDER_/);
    expect(pay.data.amount).toBe(18.7);
  });
});

describe('Req 4 – printed receipts', () => {
  it('card receipt from the server: customer info, items, delivery, total and a signature line', async () => {
    await asEmployee();
    const { id, customer } = await placedOrder('card', 'Delivery');
    await click('Print receipt');
    await waitText('Ready to print');
    const text = await page.$eval('.receipt-text', (e) => e.textContent!);
    for (const t of [`Order #: ${id}`, `Customer: ${customer.firstName} ${customer.lastName}`, `Phone: ${customer.phoneNumber}`, 'Order Type: DELIVERY', 'Address: 214 Maple Ridge Dr', 'MEDIUM Cheese Pizza', 'BIG Soda', 'Delivery Fee: $3.00', 'TOTAL: $21.70', 'Payment: CARD', 'Signature:']) {
      expect(text).toContain(t);
    }
  });

  it('unpaid cash receipt shows the amount due and no signature line', async () => {
    await asEmployee();
    await placedOrder('cash', 'Pickup');
    await click('Print receipt');
    await waitText('Ready to print');
    const text = await page.$eval('.receipt-text', (e) => e.textContent!);
    expect(text).toContain('AMOUNT DUE: $18.70 (CASH)');
    expect(text).not.toContain('Signature');
  });

  it('Print opens the browser print dialog with the receipts', async () => {
    await asEmployee();
    await placedOrder('card', 'Pickup');
    await click('Print receipt');
    await waitText('Ready to print');
    await page.evaluate(() => {
      (window as unknown as { printed: number }).printed = 0;
      window.print = () => void (window as unknown as { printed: number }).printed++;
    });
    await click('Print');
    await waitText('Sent to printer');
    expect(await page.evaluate(() => (window as unknown as { printed: number }).printed)).toBe(1);
    expect(await page.$$eval('.print-area .paper', (els) => els.length)).toBe(2);
  });
});

describe('Orders – history, status, refunds', () => {
  it('order history shows the new order with the customer name and finds it by name', async () => {
    const c = await makeCustomer({ firstName: 'Quinn', lastName: `Zed${Date.now() % 10000}` });
    await asManager();
    const { id } = await placedOrder('card', 'Pickup', c);
    await finishToDashboard();
    await click('Order history');
    await fill('.history-search input', c.lastName);
    await waitText(String(id));
    expect(await hasText(`Quinn ${c.lastName}`)).toBe(true);
  });

  it('staff move an order through the kitchen statuses on the server', async () => {
    await asEmployee();
    const { id } = await placedOrder('card', 'Pickup');
    await finishToDashboard();
    await click("Today's orders");
    await openOrder(id);
    await click('Preparing');
    await expect.poll(async () => (await getOrder(id)).data.order.status).toBe('PREPARING');
    await click('Ready');
    await expect.poll(async () => (await getOrder(id)).data.order.status).toBe('READY');
  });

  it('employees do not see the refund button', async () => {
    await asEmployee();
    const { id } = await placedOrder('card', 'Pickup');
    await finishToDashboard();
    await click("Today's orders");
    await openOrder(id);
    expect(await hasText('Issue refund')).toBe(false);
  });

  it('a refund needs the manager password, refunds the full payment, and cannot be repeated', async () => {
    await asManager();
    const { id } = await placedOrder('card', 'Pickup');
    await finishToDashboard();
    await openOrder(id);
    await click('Issue refund');
    await fill('input[aria-label="Manager password"]', 'wrong');
    await click('Confirm');
    await waitText('Incorrect password');
    await click('Try Again');
    await fill('input[aria-label="Manager password"]', 'manager123');
    await click('Confirm');
    await waitText('The full payment is returned to the card');
    await click('Confirm refund');
    await click('Yes, Refund');
    await waitText('Refund issued');
    expect((await getPayment(id)).data.paymentMethod).toMatch(/_REFUNDED$/);
    await click('Back to Orders');
    await fill('.history-search input', String(id));
    await page.waitForFunction(
      (i) => [...document.querySelectorAll('tbody tr')].some((r) => r.querySelector('td')?.textContent === String(i) && r.textContent!.includes('Refunded')),
      { timeout: 8000 },
      id,
    );
    await openOrder(id);
    await waitText('Fully refunded');
  });

  it('cancelling an order marks it Cancelled on the server', async () => {
    await asManager();
    const { id } = await placedOrder('cash', 'Pickup');
    await finishToDashboard();
    await openOrder(id);
    await click('Cancel order');
    await click('Cancel Order');
    await waitText('Cancelled');
    expect((await getOrder(id)).data.order.status).toBe('CANCELLED');
  });

  it('reprints a receipt from order details', async () => {
    await asManager();
    const { id } = await placedOrder('card', 'Pickup');
    await finishToDashboard();
    await openOrder(id);
    await click('Reprint receipt');
    await waitText(`Order #: ${id}`);
    await click('Back to order');
    await waitText('Reprint receipt');
  });
});

describe('Manager – menu management', () => {
  it('edits a price on the server and the new price shows when ordering', async () => {
    await asManager();
    await click('Menu management');
    await waitText('Breadsticks');
    await page.evaluate(() => {
      const row = [...document.querySelectorAll('tbody tr')].find((r) => r.textContent!.includes('Breadsticks'))!;
      [...row.querySelectorAll('button')].find((b) => b.textContent!.includes('Edit'))!.click();
    });
    await fill('#me-price', '5.25');
    await click('Save item');
    await waitText('Menu updated');
    const menu = (await api<{ name: string; price: number }[]>('GET', '/api/menu')).data;
    expect(menu.find((m) => m.name === 'Breadsticks')!.price).toBe(5.25);
    await api('PUT', `/api/menu/${(menu as unknown as { id: number; name: string }[]).find((m) => m.name === 'Breadsticks')!.id}`, { name: 'Breadsticks', category: 'SIDE', price: 4.99 });
  });

  it('adds an item, rejects duplicates and bad prices, then deletes it', async () => {
    const name = `Test Calzone ${Date.now() % 100000}`;
    await asManager();
    await click('Menu management');
    await click('Add new item');
    await fill('#me-name', 'Cheese Pizza');
    await fill('#me-price', 'abc');
    await click('Save item');
    expect(await fieldErrors()).toEqual(['An item with this name already exists.', 'Enter a price like $12.99.']);
    await fill('#me-name', name);
    await page.select('#me-cat', 'Sides');
    await fill('#me-price', '8.50');
    await click('Save item');
    await waitText('Menu updated');
    let menu = (await api<{ id: number; name: string; category: string; price: number }[]>('GET', '/api/menu')).data;
    expect(menu.find((m) => m.name === name)).toMatchObject({ category: 'SIDE', price: 8.5 });
    await click('Back to Menu List');
    await waitText(name);
    await page.evaluate((n) => {
      const row = [...document.querySelectorAll('tbody tr')].find((r) => r.textContent!.includes(n))!;
      [...row.querySelectorAll('button')].find((b) => b.textContent!.includes('Delete'))!.click();
    }, name);
    await click('Yes, Delete');
    await page.waitForFunction((n) => !document.body.innerText.includes(n), { timeout: 8000 }, name);
    menu = (await api<{ id: number; name: string; category: string; price: number }[]>('GET', '/api/menu')).data;
    expect(menu.some((m) => m.name === name)).toBe(false);
  });

  it('uploads a photo for an item (kept on this computer) and rejects a non-image', async () => {
    await asManager();
    await click('Menu management');
    await waitText('Fudge Brownie');
    await page.evaluate(() => {
      const row = [...document.querySelectorAll('tbody tr')].find((r) => r.textContent!.includes('Fudge Brownie'))!;
      [...row.querySelectorAll('button')].find((b) => b.textContent!.includes('Edit'))!.click();
    });
    const input = (await page.waitForSelector('input[aria-label="Upload photo"]'))!;
    await input.uploadFile(fileURLToPath(new URL('../../package.json', import.meta.url)));
    await waitText('Choose an image file');
    await input.uploadFile(fileURLToPath(new URL('../../public/menu/ds-cookie.webp', import.meta.url)));
    await page.waitForFunction(() => document.querySelector<HTMLImageElement>('.preview-circle img')?.src.startsWith('data:image/'), { timeout: 8000 });
    await click('Save item');
    await waitText('Menu updated');
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('japapohns-menu-local') || '{}'));
    const entry = Object.values(stored as Record<string, { image?: string }>).find((v) => v.image?.startsWith('data:image/'));
    expect(entry).toBeTruthy();
    expect(entry!.image!.length).toBeLessThan(150_000);
  });
});

describe('Menu photos', () => {
  it('every item on the order menu shows a photo or drawing, and photos load', async () => {
    const c = await makeCustomer();
    await asEmployee();
    await startOrderFor(c.phoneNumber);
    for (const tab of ['Pizzas', 'Sides', 'Drinks', 'Desserts']) {
      await click(tab);
      await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>('.item-card img')].every((i) => i.complete), { timeout: 8000 });
      const broken = await page.$$eval('.item-card img', (imgs) => (imgs as HTMLImageElement[]).filter((i) => i.naturalWidth === 0).map((i) => i.alt));
      expect(broken).toEqual([]);
      expect(await page.$$eval('.item-card', (cards) => cards.every((c) => c.querySelector('img, svg')))).toBe(true);
    }
  });

  it('a photo that fails to load falls back to the drawing', async () => {
    const c = await makeCustomer();
    await asEmployee();
    await page.setRequestInterception(true);
    page.on('request', (r) => (r.url().includes('pz-cheese.webp') ? r.abort() : r.continue()));
    await startOrderFor(c.phoneNumber);
    await page.waitForFunction(() => !!document.querySelector('button[aria-label="Customize Cheese Pizza"] svg'), { timeout: 8000 });
  });
});

describe('No runtime errors', () => {
  it('a full order never logs a browser error', async () => {
    pageErrors.length = 0;
    await asEmployee();
    await placedOrder('card', 'Delivery');
    await click('Print receipt');
    await waitText('Ready to print');
    expect(pageErrors).toEqual([]);
  });
});
