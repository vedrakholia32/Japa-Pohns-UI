/**
 * End-to-end tests: drive the built app in headless Chrome, grouped by the
 * five requirements in the SWE 3313 project brief, plus login and manager tools.
 *
 * Run with `npm run test:e2e` (builds first). Set CHROME_PATH if Chrome is not
 * in the default macOS location.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import puppeteer, { type Browser, type BrowserContext, type Page } from 'puppeteer-core';
import { preview, type PreviewServer } from 'vite';

const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SARAH = '7705550142';
const UNKNOWN = '7705550199';

let server: PreviewServer;
let browser: Browser;
let page: Page;
let context: BrowserContext | undefined;
let base = '';
const pageErrors: string[] = [];

beforeAll(async () => {
  server = await preview({ preview: { port: 0, strictPort: false, open: false }, logLevel: 'silent' });
  base = server.resolvedUrls!.local[0]!;
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, defaultViewport: { width: 1456, height: 816 } });
}, 30_000);

afterAll(async () => {
  await browser?.close();
  await new Promise<void>((r) => server?.httpServer.close(() => r()));
});

// ---------- helpers ----------
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Every test starts in a brand-new browser profile: empty storage, seed data. */
async function fresh() {
  await context?.close();
  context = await browser.createBrowserContext();
  page = await context.newPage();
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && pageErrors.push(m.text()));
  await page.goto(base);
  await waitText('Start');
}

/** Click the last enabled element whose text is exactly `text` (else contains it). */
async function click(text: string, selector = 'button') {
  await page.waitForFunction(
    (t, s) => [...document.querySelectorAll<HTMLButtonElement>(s)].some((e) => !e.disabled && e.textContent!.trim().includes(t)),
    { timeout: 5000 },
    text,
    selector,
  ).catch(() => {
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

async function waitText(text: string, timeout = 5000) {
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
  await waitText('Login Successful');
  await click('Continue');
  await waitText(username === 'mgr.davis' ? 'Manager dashboard' : 'Start new order');
}
const asEmployee = async () => (await fresh(), await login('apatel', 'japapohns'));
const asManager = async () => (await fresh(), await login('mgr.davis', 'manager01'));

async function search(phone: string) {
  await fill('input[inputmode=tel]', phone);
  await click('Search');
}

async function startOrderFor(phone: string, type: 'Pickup' | 'Delivery' = 'Delivery') {
  await click('Start new order');
  await search(phone);
  await waitText('Start order', 3000);
  await click(type);
  await click('Start order');
  await waitText('Order Summary');
}

async function addPizza(index: number, opts: { size?: string; crust?: string; toppings?: string[]; qty?: number } = {}) {
  await click('Pizzas');
  await page.evaluate((i) => document.querySelectorAll<HTMLButtonElement>('.item-card .add-btn')[i]!.click(), index);
  await waitText('Add to order');
  if (opts.size) await click(opts.size);
  if (opts.crust) await click(opts.crust);
  for (const t of opts.toppings ?? []) await click(t);
  for (let q = 1; q < (opts.qty ?? 1); q++) await page.click('button[aria-label="Increase quantity"]');
  await click('Add to order');
  await waitText('Order Summary');
}

async function addItem(category: string, name: string) {
  await click(category);
  await page.click(`button.add-btn[aria-label="Add ${name}"]`);
  await sleep(60);
}

/** Builds the exact cart from the Sprint 1 deck ($55.92 delivered). */
async function buildDeckCart() {
  await addPizza(1, { crust: 'Thin', toppings: ['Extra Cheese'] }); // Medium pepperoni, thin, extra cheese
  await addItem('Drinks', 'Coca-Cola 2L');
  await addPizza(0, { size: 'Large', qty: 2 }); // 2 large cheese
}

async function payByCard(number: string) {
  await click('Proceed to payment');
  await waitText('Select payment method');
  await click('Credit / Debit Card', '.pay-option');
  await click('Continue');
  await fill('#pc-number', number);
  await fill('#pc-expiry', '0830');
  await fill('#pc-cvv', '123');
  await fill('#pc-zip', '30024');
  await click('Pay $');
}

const storedOrders = () =>
  page.evaluate(() => JSON.parse(localStorage.getItem('japapohns-pos-v1') ?? '{"orders":[]}').orders as Array<Record<string, any>>);

beforeEach(() => {
  pageErrors.length = 0;
});

// =====================================================================
describe('Login and access control', () => {
  it('shows attempts remaining after a wrong password', async () => {
    await fresh();
    await click('Start');
    await fill('#username', 'apatel');
    await fill('#password', 'wrong');
    await click('Log In');
    await waitText('2 attempts remaining');
  });

  it('locks the account after 3 failures, even with the right password afterwards', async () => {
    await fresh();
    await click('Start');
    await fill('#username', 'apatel');
    for (let i = 0; i < 3; i++) {
      await fill('#password', 'wrong');
      await click('Log In');
    }
    await waitText('Maximum Attempts Reached');
    await click('OK');
    await fill('#password', 'japapohns');
    await click('Log In');
    await sleep(200);
    expect(await hasText('Login Successful')).toBe(false);
  });

  it('employee logs in, sees the employee dashboard, and logs out', async () => {
    await asEmployee();
    expect(await hasText('Customer records')).toBe(true);
    expect(await hasText('Menu management')).toBe(false);
    await click('Log out');
    await waitText('Start');
  });

  it('manager logs in and sees manager tools', async () => {
    await asManager();
    for (const t of ['Order history', 'Refunds', 'Menu management', 'Customer records']) expect(await hasText(t)).toBe(true);
  });

  it('employees cannot refund or hold orders', async () => {
    await asEmployee();
    await click("Today's orders", '.action-card, button, [role=button]');
    await page.evaluate(() => document.querySelector<HTMLElement>('tr.selectable')!.click());
    await click('View order');
    await waitText('Reprint receipt');
    expect(await hasText('Issue refund')).toBe(false);
    expect(await hasText('Hold / stop order')).toBe(false);
  });
});

// =====================================================================
describe('Req 1 – customer records keyed by phone number', () => {
  it('rejects a phone number that is not 10 digits', async () => {
    await asEmployee();
    await click('Start new order');
    await search('77055');
    expect(await fieldErrors()).toContain('Enter a 10-digit phone number.');
  });

  it('creates a new customer with address, locating info and charge account', async () => {
    await asEmployee();
    await click('Start new order');
    await search(UNKNOWN);
    await waitText('No customer found');
    expect(await modalTitle()).toBe('New customer?');
    await click('Create Customer');

    // phone is pre-filled from the search
    expect(await page.$eval('#cf-phone', (e) => (e as HTMLInputElement).value)).toBe('(770) 555-0199');

    // required fields are validated
    await click('Save customer');
    expect(await fieldErrors()).toEqual(expect.arrayContaining(['Name is required.', 'Address is required for delivery.']));

    await fill('#cf-name', 'Test Customer');
    await fill('#cf-address', '12 Elm St, Suwanee, GA');
    await fill('#cf-subdivision', 'Elm Park');
    await fill('#cf-intersection', 'Peachtree Pkwy & Main St');
    await page.select('#cf-brand', 'Mastercard');
    await click('Save customer');
    expect(await fieldErrors()).toContain('Enter the last 4 digits.');
    await fill('input[aria-label="Card last 4 digits"]', '5454');
    await click('Save customer');
    await waitText('Customer Saved');

    // the record is now found by phone
    await page.reload(); // still signed in; lands on the dashboard
    await waitText('Customer records');
    await click('Customer records');
    await search(UNKNOWN);
    await waitText('Test Customer', 3000);
    for (const t of ['12 Elm St, Suwanee, GA', 'Elm Park', 'Peachtree Pkwy & Main St']) expect(await hasText(t)).toBe(true);
  });

  it('will not save two customers with the same phone number', async () => {
    await asEmployee();
    await click('Start new order');
    await search(UNKNOWN);
    await click('Create Customer');
    await fill('#cf-phone', SARAH);
    await fill('#cf-name', 'Someone Else');
    await fill('#cf-address', '1 Test Rd');
    await click('Save customer');
    expect(await fieldErrors()).toContain('This number belongs to Sarah Miller.');
  });

  it('edits an existing customer', async () => {
    await asEmployee();
    await click('Customer records');
    await search(SARAH);
    await waitText('Sarah Miller', 3000);
    await waitText('Edit', 3000);
    await click('Edit');
    await fill('#cf-subdivision', 'Maple Ridge North');
    await click('Save changes');
    await waitText('Changes Saved');
    await click('Back to Customer');
    await waitText('Maple Ridge North', 3000);
  });

  it('deletes a customer after confirmation', async () => {
    await asEmployee();
    await click('Customer records');
    await search(SARAH);
    await waitText('Delete', 3000);
    await click('Delete');
    expect(await modalTitle()).toBe('Delete customer?');
    await click('Yes, Delete');
    await waitText('Customer Deleted');
    await click('Back to Lookup');
    await search(SARAH);
    await waitText('No customer found');
  });
});

// =====================================================================
describe('Req 3 – existing customer info comes up for each transaction', () => {
  it('shows address and delivery info for an established customer', async () => {
    await asEmployee();
    await click('Start new order');
    await search(SARAH);
    await waitText('Customer found');
    await waitText('Sarah Miller', 3000);
    for (const t of ['(770) 555-0142', '214 Maple Ridge Dr, Suwanee, GA', 'Maple Ridge', 'Peachtree Pkwy & Lawrenceville Rd'])
      expect(await hasText(t)).toBe(true);
  });
});

// =====================================================================
describe('Req 5 – menu and fast order entry', () => {
  it('has pizzas, sides, drinks and desserts; hidden items are not shown', async () => {
    await asEmployee();
    await startOrderFor(SARAH);
    for (const c of ['Pizzas', 'Sides', 'Drinks', 'Desserts']) expect(await page.$$eval('[role=tab]', (els) => els.map((e) => e.textContent))).toContain(c);
    await click('Sides');
    expect(await hasText('Wings (10 pc)')).toBe(true);
    expect(await hasText('Garlic Knots')).toBe(false);
    await click('Drinks');
    expect(await hasText('Coca-Cola 2L')).toBe(true);
  });

  it('customizes a medium thin crust pepperoni with extra cheese ($15.99)', async () => {
    await asEmployee();
    await startOrderFor(SARAH);
    await page.evaluate(() => document.querySelectorAll<HTMLButtonElement>('.item-card .add-btn')[1]!.click());
    await waitText('Pepperoni Pizza');
    for (const s of ['Small', 'Medium', 'Large', 'X-Large', 'Thin', 'Hand-Tossed', 'Deep Dish', 'Extra Cheese', 'Mushrooms']) expect(await hasText(s)).toBe(true);
    await click('Thin');
    await click('Extra Cheese');
    await waitText('Add to order · $15.99');
    await click('Add to order');
    await waitText('Medium Pepperoni (Thin, Extra Cheese)');
    await waitText('Added to order');
  });

  it('adding the same item twice increases the quantity instead of a new line', async () => {
    await asEmployee();
    await startOrderFor(SARAH);
    await addItem('Drinks', 'Coca-Cola 2L');
    await addItem('Drinks', 'Coca-Cola 2L');
    await waitText('2 × Coca-Cola 2L');
  });

  it('cart: change quantity, remove an item, and show the empty state', async () => {
    await asEmployee();
    await startOrderFor(SARAH);
    await addItem('Drinks', 'Sprite 2L');
    await click('View Cart');
    await waitText('Your cart');
    await page.click('button[aria-label^="Increase"]');
    await waitText('$6.98');
    await page.evaluate(() => document.querySelector<HTMLButtonElement>('.x-btn')!.click());
    expect(await modalTitle()).toBe('Remove item?');
    await click('Remove');
    await waitText('Your cart is empty');
  });

  it('cancelling an order discards the cart', async () => {
    await asEmployee();
    await startOrderFor(SARAH);
    await addItem('Drinks', 'Sprite 2L');
    await click('Cancel');
    expect(await modalTitle()).toBe('Cancel this order?');
    await click('Yes, Cancel Order');
    await waitText('Start new order');
    await startOrderFor(SARAH);
    expect(await hasText('No items yet')).toBe(true);
  });
});

// =====================================================================
describe('Req 2 – bills and payments (cash or credit card)', () => {
  it('calculates the deck order exactly: $49.46 + $3.00 delivery + $3.46 tax = $55.92', async () => {
    await asEmployee();
    await startOrderFor(SARAH, 'Delivery');
    await buildDeckCart();
    await click('View Cart');
    for (const t of ['$49.46', '$3.00', '$3.46', '$55.92']) expect(await hasText(t)).toBe(true);
  });

  it('pickup orders have no delivery fee', async () => {
    await asEmployee();
    await startOrderFor(SARAH, 'Pickup');
    await buildDeckCart();
    await click('View Cart');
    expect(await hasText('Delivery fee')).toBe(false);
    expect(await hasText('$52.92')).toBe(true);
  });

  it('validates the card form', async () => {
    await asEmployee();
    await startOrderFor(SARAH);
    await addItem('Drinks', 'Sprite 2L');
    await click('View Cart');
    await click('Proceed to payment');
    await click('Credit / Debit Card', '.pay-option');
    await click('Continue');
    await fill('#pc-name', '');
    await click('Pay $');
    expect(await fieldErrors()).toEqual(
      expect.arrayContaining(['Enter a valid card number.', 'Enter the name on the card.', 'Use MM / YY, not expired.', '3–4 digits.', '5-digit ZIP.']),
    );
  });

  it('a declined card shows the declined screen and no order is saved', async () => {
    await asEmployee();
    await startOrderFor(SARAH);
    await buildDeckCart();
    await click('View Cart');
    await payByCard('4111111111110002');
    await waitText('Processing payment');
    await waitText('Payment declined', 4000);
    expect(await modalTitle()).toBe('Payment declined');
    expect((await storedOrders()).some((o) => o.customerName === 'Sarah Miller' && o.id >= 1042)).toBe(false);
  });

  it('an approved card payment records the card type and amount', async () => {
    await asEmployee();
    await startOrderFor(SARAH);
    await buildDeckCart();
    await click('View Cart');
    await payByCard('4111111111114821');
    await waitText('Payment approved', 4000);
    await waitText('Order #1042 · $55.92 · Delivery');
    const order = (await storedOrders()).find((o) => o.id === 1042)!;
    expect(order.status).toBe('Paid');
    expect(order.total).toBe(5592);
    expect(order.payment).toMatchObject({ method: 'card', brand: 'Visa', last4: '4821' });
  });

  it('card on file is offered for customers who have one', async () => {
    await asEmployee();
    await startOrderFor(SARAH);
    await addItem('Drinks', 'Sprite 2L');
    await click('View Cart');
    await click('Proceed to payment');
    await waitText('Card on File');
    await waitText('Visa ending 4821');
    await click('Card on File', '.pay-option');
    await click('Continue');
    await waitText('Payment approved', 4000);
  });

  it('a cash payment is recorded as cash due', async () => {
    await asEmployee();
    await startOrderFor(SARAH, 'Pickup');
    await addItem('Drinks', 'Sprite 2L');
    await click('View Cart');
    await click('Proceed to payment');
    await click('Cash', '.pay-option');
    await click('Send to kitchen');
    await waitText('Order sent to kitchen', 4000);
    const order = (await storedOrders()).find((o) => o.id === 1042)!;
    expect(order.payment.method).toBe('cash');
    expect(order.status).toBe('Cash Due');
    expect(order.total).toBe(373); // 3.49 + 7% tax, no delivery fee
  });

  it('orders are still there after the page reloads', async () => {
    await asEmployee();
    await startOrderFor(SARAH);
    await addItem('Drinks', 'Sprite 2L');
    await click('View Cart');
    await payByCard('4111111111114821');
    await waitText('Payment approved', 4000);
    await page.reload();
    expect((await storedOrders()).some((o) => o.id === 1042)).toBe(true);
  });
});

// =====================================================================
describe('Req 4 – printed receipts', () => {
  it('card receipt: customer info, items, delivery, total and a signature line', async () => {
    await asEmployee();
    await startOrderFor(SARAH, 'Delivery');
    await buildDeckCart();
    await click('View Cart');
    await payByCard('4111111111114821');
    await waitText('Payment approved', 4000);
    await click('Print receipt');
    await waitText('Receipts sent to printer', 4000);
    const text = await bodyText();
    for (const t of ['KITCHEN COPY', 'CUSTOMER COPY', 'Order #1042 · Delivery', 'Sarah Miller', '214 Maple Ridge Dr', '1 Med Pepperoni', '1 Coke 2L', '2 Lg Cheese', 'TOTAL', '$55.92', 'PAID · Visa 4821', 'Signature:'])
      expect(text.toUpperCase()).toContain(t.toUpperCase());
  });

  it('cash receipt: shows amount due and has no signature line', async () => {
    await asEmployee();
    await startOrderFor(SARAH, 'Pickup');
    await addItem('Drinks', 'Sprite 2L');
    await click('View Cart');
    await click('Proceed to payment');
    await click('Cash', '.pay-option');
    await click('Send to kitchen');
    await waitText('Order sent to kitchen', 4000);
    await click('Print receipt');
    await waitText('Receipts sent to printer', 4000);
    expect(await hasText('Order #1042 · Pickup')).toBe(true);
    expect(await hasText('CASH DUE AT PICKUP')).toBe(true);
    expect(await hasText('Signature:')).toBe(false);
  });

  it('printer offline: shows an error and lets the user skip printing', async () => {
    await fresh();
    await click('Help');
    await page.click('.check-row input');
    await click('Got it');
    await login('apatel', 'japapohns');
    await startOrderFor(SARAH);
    await addItem('Drinks', 'Sprite 2L');
    await click('View Cart');
    await payByCard('4111111111114821');
    await waitText('Payment approved', 4000);
    await click('Print receipt');
    await waitText('Printer not responding', 4000);
    await click('Skip Printing');
    await waitText('Printing skipped');
  });
});

// =====================================================================
describe('Manager – orders, refunds and holds', () => {
  async function openOrder(id: number) {
    if (!(await page.$('input[placeholder^="Search order"]'))) await click('Order history');
    await fill('input[placeholder^="Search order"]', String(id));
    await page.evaluate(() => document.querySelector<HTMLElement>('tr.selectable')!.click());
    await click(`View order #${id}`);
    await waitText(`Order #${id}`);
  }

  it('searches order history by customer name', async () => {
    await asManager();
    await click('Order history');
    await fill('input[placeholder^="Search order"]', 'sarah');
    const names = await page.$$eval('tr.selectable td:nth-child(2)', (tds) => tds.map((t) => t.textContent));
    expect(names.length).toBeGreaterThan(0);
    expect(names.every((n) => n === 'Sarah Miller')).toBe(true);
  });

  it('refunds need the manager password', async () => {
    await asManager();
    await openOrder(1041);
    await click('Issue refund');
    expect(await modalTitle()).toBe('Manager password required');
    await page.type('#pw-form input', 'nope');
    await click('Confirm');
    await waitText('Incorrect password');
  });

  it('partial refund: rejects too much, then refunds $5.00', async () => {
    await asManager();
    await openOrder(1041);
    await click('Issue refund');
    await page.type('#pw-form input', 'manager01');
    await click('Confirm');
    await waitText('Refund · Order #1041');
    await click('Partial refund');
    await fill('#rf-amount', '9999');
    await click('Confirm refund');
    expect((await fieldErrors())[0]).toMatch(/^The most you can refund is/);
    await fill('#rf-amount', '5.00');
    await click('Confirm refund');
    expect(await modalTitle()).toBe('Refund $5.00?');
    await click('Yes, Refund');
    await waitText('Refund issued');
    const order = (await storedOrders()).find((o) => o.id === 1041)!;
    expect(order.status).toBe('Partially Refunded');
    expect(order.refunds[0].amount).toBe(500);
  });

  it('full refund marks the order Refunded and blocks a second refund', async () => {
    await asManager();
    await openOrder(1040);
    await click('Issue refund');
    await page.type('#pw-form input', 'manager01');
    await click('Confirm');
    await click('Confirm refund');
    await click('Yes, Refund');
    await waitText('Refund issued');
    await click('Back to Orders');
    await openOrder(1040);
    await waitText('Fully refunded');
    expect(await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent!.includes('Fully refunded'))!.disabled)).toBe(true);
  });

  it('holds an order and releases it again', async () => {
    await asManager();
    await openOrder(1041);
    const before = (await storedOrders()).find((o) => o.id === 1041)?.status;
    await click('Hold / stop order');
    expect(await modalTitle()).toBe('Stop this order?');
    await click('Hold Order');
    await waitText('Order on hold');
    expect((await storedOrders()).find((o) => o.id === 1041)!.status).toBe('On Hold');
    await click('Back to Orders');
    await openOrder(1041);
    await click('Release hold');
    await waitText('Hold released');
    expect((await storedOrders()).find((o) => o.id === 1041)!.status).toBe(before ?? 'Paid');
  });

  it('reprints a receipt from order details', async () => {
    await asManager();
    await openOrder(1041);
    await click('Reprint receipt');
    await waitText('Receipts sent to printer', 4000);
    await click('Back to order');
    await waitText('Order #1041');
  });
});

// =====================================================================
describe('Manager – menu management', () => {
  it('edits a price and the new price shows when ordering', async () => {
    await asManager();
    await click('Menu management');
    await page.evaluate(() => {
      const row = [...document.querySelectorAll('tr')].find((r) => r.textContent!.includes('Cheese Pizza'))!;
      row.querySelector<HTMLButtonElement>('.text-action')!.click();
    });
    await waitText('Edit Menu Item');
    await fill('#me-price', '13.99');
    await click('Save item');
    await waitText('Menu updated');
    await click('Back to Menu List');
    await waitText('$13.99');
    await click('Back');
    await startOrderFor(SARAH);
    await waitText('$13.99');
  });

  it('hides an item so it disappears from the order menu, and shows it again', async () => {
    await asManager();
    await click('Menu management');
    const toggle = () =>
      page.evaluate(() => {
        const row = [...document.querySelectorAll('tr')].find((r) => r.textContent!.includes('Sprite 2L'))!;
        row.querySelectorAll<HTMLButtonElement>('.text-action')[1]!.click();
      });
    await toggle();
    await waitText('Hidden');
    await click('Back');
    await startOrderFor(SARAH);
    await click('Drinks');
    expect(await hasText('Sprite 2L')).toBe(false);
    await click('Yes, Cancel Order').catch(() => {});
    await page.evaluate(() => document.querySelector<HTMLButtonElement>('button[aria-label="Home"]')!.click());
    await click('Yes, Cancel Order').catch(() => {});
    await click('Menu management');
    await toggle();
    await click('Back');
    await startOrderFor(SARAH);
    await click('Drinks');
    expect(await hasText('Sprite 2L')).toBe(true);
  });

  it('adds a new item and rejects duplicates and bad prices', async () => {
    await asManager();
    await click('Menu management');
    await click('Add new item');
    await fill('#me-name', 'Sprite 2L');
    await fill('#me-price', 'abc');
    await click('Save item');
    expect(await fieldErrors()).toEqual(['An item with this name already exists.', 'Enter a price like $12.99.']);
    await fill('#me-name', 'Root Beer 2L');
    await page.select('#me-cat', 'Drinks');
    await fill('#me-price', '3.29');
    await click('Save item');
    await waitText('Menu updated');
    await click('Back to Menu List');
    await waitText('Root Beer 2L');
  });
});

// =====================================================================
describe('No runtime errors', () => {
  it('a full order never logs a browser error', async () => {
    await asEmployee();
    await startOrderFor(SARAH);
    await buildDeckCart();
    await click('View Cart');
    await payByCard('4111111111114821');
    await waitText('Payment approved', 4000);
    await click('Print receipt');
    await waitText('Receipts sent to printer', 4000);
    expect(pageErrors).toEqual([]);
  });
});
