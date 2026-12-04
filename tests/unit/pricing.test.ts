import { describe, expect, it } from 'vitest';
import {
  cardBrand,
  computeTotals,
  digitsOnly,
  formatPhone,
  lineShort,
  lineSummary,
  money,
  parseMoney,
  paymentLabel,
  pizzaUnitPrice,
  sameConfig,
} from '../../src/lib/format';
import type { CartLine } from '../../src/types';

const line = (over: Partial<CartLine>): CartLine => ({
  uid: 'x',
  itemId: 'pz-pepperoni',
  name: 'Pepperoni Pizza',
  category: 'Pizzas',
  art: 'pepperoni',
  unitPrice: 1599,
  qty: 1,
  size: 'Medium',
  crust: 'Thin',
  toppings: ['Extra Cheese'],
  ...over,
});

describe('Req 5 – menu pricing (sizes, crusts, toppings)', () => {
  it('medium pizza with no extras costs the base price', () => {
    expect(pizzaUnitPrice(1449, 'Medium', 'Hand-Tossed', [])).toBe(1449);
  });
  it('medium thin crust pepperoni with extra cheese = $15.99', () => {
    expect(pizzaUnitPrice(1449, 'Medium', 'Thin', ['Extra Cheese'])).toBe(1599);
  });
  it('size changes the price: Small −$2, Large +$2, X-Large +$4', () => {
    expect(pizzaUnitPrice(1299, 'Small', 'Thin', [])).toBe(1099);
    expect(pizzaUnitPrice(1299, 'Large', 'Thin', [])).toBe(1499);
    expect(pizzaUnitPrice(1299, 'X-Large', 'Thin', [])).toBe(1699);
  });
  it('deep dish adds $1.50 and every topping adds $1.50', () => {
    expect(pizzaUnitPrice(1299, 'Medium', 'Deep Dish', ['Mushrooms', 'Onions'])).toBe(1299 + 150 + 300);
  });
});

describe('Req 2 – bill calculation', () => {
  const deckCart = [
    line({}),
    line({ itemId: 'dr-coke', name: 'Coca-Cola 2L', short: 'Coke 2L', category: 'Drinks', unitPrice: 349, size: undefined, crust: undefined, toppings: undefined }),
    line({ itemId: 'pz-cheese', name: 'Cheese Pizza', unitPrice: 1499, qty: 2, size: 'Large', crust: 'Hand-Tossed', toppings: [] }),
  ];

  it('matches the Sprint 1 deck cart: 49.46 + 3.00 delivery + 3.46 tax = 55.92', () => {
    expect(computeTotals(deckCart, 'delivery')).toEqual({ subtotal: 4946, deliveryFee: 300, tax: 346, total: 5592 });
  });
  it('pickup orders have no delivery fee', () => {
    expect(computeTotals(deckCart, 'pickup')).toEqual({ subtotal: 4946, deliveryFee: 0, tax: 346, total: 5292 });
  });
  it('an empty cart totals $0, with no delivery fee', () => {
    expect(computeTotals([], 'delivery').total).toBe(0);
  });
  it('tax rounds to the nearest cent', () => {
    expect(computeTotals([line({ unitPrice: 1050 })], 'pickup').tax).toBe(74); // 73.5 -> 74
  });
});

describe('money helpers', () => {
  it('formats cents as dollars', () => {
    expect(money(5592)).toBe('$55.92');
    expect(money(123456)).toBe('$1,234.56');
    expect(money(-500)).toBe('-$5.00');
  });
  it('parses typed amounts and rejects junk', () => {
    expect(parseMoney('$14.49')).toBe(1449);
    expect(parseMoney('5')).toBe(500);
    expect(parseMoney('1,000.5')).toBe(100050);
    expect(parseMoney('abc')).toBeNaN();
    expect(parseMoney('1.234')).toBeNaN();
  });
});

describe('Req 1 – phone number is the customer key', () => {
  it('formats as (770) 555-0142 while typing', () => {
    expect(formatPhone('770')).toBe('(770');
    expect(formatPhone('770555')).toBe('(770) 555');
    expect(formatPhone('7705550142')).toBe('(770) 555-0142');
    expect(formatPhone('77055501429999')).toBe('(770) 555-0142');
  });
  it('strips formatting back to digits', () => {
    expect(digitsOnly('(770) 555-0142')).toBe('7705550142');
  });
});

describe('Req 2 – payment type labels', () => {
  it('detects the card brand from the number', () => {
    expect(cardBrand('4111111111114821')).toBe('Visa');
    expect(cardBrand('5500000000000004')).toBe('Mastercard');
    expect(cardBrand('340000000000009')).toBe('Amex');
  });
  it('labels card and cash payments', () => {
    expect(paymentLabel({ method: 'card', brand: 'Visa', last4: '4821' })).toBe('Visa ending 4821');
    expect(paymentLabel({ method: 'cash' })).toBe('Cash');
  });
});

describe('Req 4 – receipt and summary line text', () => {
  it('short receipt names', () => {
    expect(lineShort(line({}))).toBe('Med Pepperoni');
    expect(lineShort(line({ category: 'Drinks', name: 'Coca-Cola 2L', short: 'Coke 2L' }))).toBe('Coke 2L');
  });
  it('order summary shows size, crust and toppings', () => {
    expect(lineSummary(line({}))).toBe('Medium Pepperoni (Thin, Extra Cheese)');
  });
  it('identical pizzas count as the same cart line; different toppings do not', () => {
    expect(sameConfig(line({}), line({}))).toBe(true);
    expect(sameConfig(line({}), line({ toppings: ['Onions'] }))).toBe(false);
  });
});
