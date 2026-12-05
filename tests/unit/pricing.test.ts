import { describe, expect, it } from 'vitest';
import {
  cardBrand,
  cardLabel,
  computeTotals,
  digitsOnly,
  drinkUnitPrice,
  formatPhone,
  lineShort,
  lineSummary,
  money,
  parseMoney,
  pizzaUnitPrice,
  sameConfig,
  taxOf,
  toCents,
  toDollars,
} from '../../src/lib/format';
import { categoryIn, linesFromOrder } from '../../src/lib/api';
import type { CartLine } from '../../src/types';

const line = (over: Partial<CartLine>): CartLine => ({
  uid: 'x',
  itemId: '2',
  name: 'Pepperoni Pizza',
  category: 'Pizzas',
  art: 'pepperoni',
  unitPrice: 1499,
  qty: 1,
  size: 'Medium',
  crust: 'Thin',
  sauce: 'Marinara',
  toppings: ['Cheese'],
  ...over,
});

describe('Req 5 – menu pricing matches the backend OrderService', () => {
  it('a small pizza with no toppings costs the base price', () => {
    expect(pizzaUnitPrice(1099, 'Small', [])).toBe(1099);
  });
  it('size changes the price: Medium +$2, Large +$4, X-Large +$6', () => {
    expect(pizzaUnitPrice(1099, 'Medium', [])).toBe(1299);
    expect(pizzaUnitPrice(1099, 'Large', [])).toBe(1499);
    expect(pizzaUnitPrice(1099, 'X-Large', [])).toBe(1699);
  });
  it('every topping adds $1.00', () => {
    expect(pizzaUnitPrice(1099, 'Medium', ['Pepperoni', 'Mushroom'])).toBe(1499);
  });
  it('drink sizes: Medium +$0.50, Big +$1.00', () => {
    expect(drinkUnitPrice(249, 'Small')).toBe(249);
    expect(drinkUnitPrice(249, 'Medium')).toBe(299);
    expect(drinkUnitPrice(249, 'Big')).toBe(349);
  });
});

describe('Req 2 – bill calculation', () => {
  const cart = [line({ unitPrice: 1399 }), line({ itemId: '3', name: 'Soda', category: 'Drinks', unitPrice: 349, size: 'Big', crust: undefined, sauce: undefined, toppings: undefined })];

  it('delivery: 17.48 + 3.00 delivery + 1.22 tax = 21.70 (same as /api/orders/calculate)', () => {
    expect(computeTotals(cart, 'delivery')).toEqual({ subtotal: 1748, deliveryFee: 300, tax: 122, total: 2170 });
  });
  it('pickup orders have no delivery fee', () => {
    expect(computeTotals(cart, 'pickup')).toEqual({ subtotal: 1748, deliveryFee: 0, tax: 122, total: 1870 });
  });
  it('an empty cart totals $0, with no delivery fee', () => {
    expect(computeTotals([], 'delivery').total).toBe(0);
  });
  it('tax rounds half up to the cent, like BigDecimal HALF_UP', () => {
    expect(taxOf(1050)).toBe(74); // 73.5 -> 74
    expect(taxOf(1749)).toBe(122); // 122.43 -> 122
    expect(taxOf(5)).toBe(0); // 0.35 -> 0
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
  it('converts between API dollars and cents without float drift', () => {
    expect(toCents(10.99)).toBe(1099);
    expect(toCents(0.29)).toBe(29);
    expect(toCents('21.70')).toBe(2170);
    expect(toDollars(1099)).toBe(10.99);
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
  it('labels charge account card types', () => {
    expect(cardLabel('VISA')).toBe('Visa');
    expect(cardLabel('mastercard')).toBe('Mastercard');
  });
  it('detects the card brand from the number', () => {
    expect(cardBrand('4111111111114821')).toBe('Visa');
    expect(cardBrand('5500000000000004')).toBe('Mastercard');
    expect(cardBrand('340000000000009')).toBe('Amex');
  });
});

describe('Req 4 – receipt and summary line text', () => {
  it('kitchen ticket short names', () => {
    expect(lineShort(line({}))).toBe('Med Pepperoni');
    expect(lineShort(line({ category: 'Drinks', name: 'Soda', size: 'Big', crust: undefined, sauce: undefined, toppings: undefined }))).toBe('Big Soda');
  });
  it('order summary shows size, crust, sauce and toppings', () => {
    expect(lineSummary(line({}))).toBe('Medium Pepperoni (Thin, Marinara, Cheese)');
  });
  it('identical pizzas count as the same cart line; a different sauce does not', () => {
    expect(sameConfig(line({}), line({}))).toBe(true);
    expect(sameConfig(line({}), line({ sauce: 'BBQ' }))).toBe(false);
  });
});

describe('API mapping', () => {
  it('maps backend categories to menu tabs', () => {
    expect(categoryIn('PIZZA')).toBe('Pizzas');
    expect(categoryIn('BEVERAGE')).toBe('Drinks');
    expect(categoryIn('DESSERT')).toBe('Desserts');
    expect(categoryIn('SIDE')).toBe('Sides');
    expect(categoryIn('anything else')).toBe('Sides');
  });

  it('rebuilds order lines from the order text and item rows', () => {
    const text = '2 x MEDIUM Cheese Pizza\n      Pepperoni\n      Mushroom\n1 x BIG Soda\n1 x Garlic Knots\n';
    const items = [
      { id: 7, crustType: 'THIN', itemPrice: 14.99, toppings: 'Pepperoni, Mushroom', quantity: 2, sauceType: 'MARINARA', size: 'MEDIUM', orderId: 4 },
      { id: 8, crustType: null, itemPrice: 3.49, toppings: null, quantity: 1, sauceType: null, size: 'BIG', orderId: 4 },
      { id: 9, crustType: null, itemPrice: 5.99, toppings: '', quantity: 1, sauceType: null, size: null, orderId: 4 },
    ];
    const lines = linesFromOrder(text, items, []);
    expect(lines.map((l) => [l.name, l.category, l.qty, l.unitPrice, l.size, l.crust, l.sauce, l.toppings])).toEqual([
      ['Cheese Pizza', 'Pizzas', 2, 1499, 'Medium', 'Thin', 'Marinara', ['Pepperoni', 'Mushroom']],
      ['Soda', 'Drinks', 1, 349, 'Big', undefined, undefined, []],
      ['Garlic Knots', 'Sides', 1, 599, undefined, undefined, undefined, []],
    ]);
  });
});
