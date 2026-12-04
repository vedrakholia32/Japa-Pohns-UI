import type { Account, CartLine, Crust, Customer, MenuItem, Order, OrderStatus, OrderType, Payment, Refund, Size, Topping } from './types';
import { computeTotals, lineFromItem, pizzaUnitPrice } from './lib/format';

export const SEED_ACCOUNTS: Account[] = [
  { username: 'apatel', password: 'japapohns', name: 'Alex Patel', role: 'employee' },
  { username: 'mgr.davis', password: 'manager01', name: 'Pat Davis', role: 'manager' },
];

export const SEED_MENU: MenuItem[] = [
  { id: 'pz-cheese', name: 'Cheese Pizza', category: 'Pizzas', price: 1299, available: true, art: 'cheese' },
  { id: 'pz-pepperoni', name: 'Pepperoni Pizza', category: 'Pizzas', price: 1449, available: true, art: 'pepperoni' },
  { id: 'pz-meat', name: 'Meat Lovers', category: 'Pizzas', price: 1699, available: true, art: 'meatLovers' },
  { id: 'pz-veggie', name: 'Veggie Supreme', category: 'Pizzas', price: 1399, available: true, art: 'veggie' },
  { id: 'pz-margherita', name: 'Margherita', category: 'Pizzas', price: 1349, available: true, art: 'margherita' },
  { id: 'pz-hawaiian', name: 'Hawaiian', category: 'Pizzas', price: 1499, available: true, art: 'hawaiian' },
  { id: 'sd-knots', name: 'Garlic Knots', category: 'Sides', price: 599, available: false, art: 'knots' },
  { id: 'sd-wings', name: 'Wings (10 pc)', short: 'Wings 10pc', category: 'Sides', price: 1099, available: true, art: 'wings' },
  { id: 'sd-breadsticks', name: 'Breadsticks', category: 'Sides', price: 499, available: true, art: 'breadsticks' },
  { id: 'sd-cheesybread', name: 'Cheesy Bread', category: 'Sides', price: 649, available: true, art: 'cheesyBread' },
  { id: 'dr-coke', name: 'Coca-Cola 2L', short: 'Coke 2L', category: 'Drinks', price: 349, available: true, art: 'cola' },
  { id: 'dr-sprite', name: 'Sprite 2L', category: 'Drinks', price: 349, available: true, art: 'sprite' },
  { id: 'dr-diet', name: 'Diet Coke 2L', category: 'Drinks', price: 349, available: true, art: 'dietCola' },
  { id: 'dr-water', name: 'Bottled Water', short: 'Water', category: 'Drinks', price: 149, available: true, art: 'water' },
  { id: 'ds-cinnamon', name: 'Cinnamon Sticks', category: 'Desserts', price: 549, available: true, art: 'cinnamon' },
  { id: 'ds-brownie', name: 'Fudge Brownie', category: 'Desserts', price: 399, available: true, art: 'brownie' },
  { id: 'ds-cookie', name: 'Chocolate Chip Cookie', short: 'Choc Cookie', category: 'Desserts', price: 249, available: true, art: 'cookie' },
];

export const SEED_CUSTOMERS: Customer[] = [
  {
    id: 'C-7Q2KX9', name: 'Sarah Miller', phone: '7705550142', address: '214 Maple Ridge Dr, Suwanee, GA',
    subdivision: 'Maple Ridge', intersection: 'Peachtree Pkwy & Lawrenceville Rd',
    card: { brand: 'Visa', last4: '4821' }, since: 2024, previousOrders: 12,
  },
  {
    id: 'C-3MZ81D', name: 'James Ortiz', phone: '7705550187', address: '88 Brookside Ct, Duluth, GA',
    subdivision: 'Brookside', intersection: 'Pleasant Hill Rd & Buford Hwy',
    card: { brand: 'Mastercard', last4: '1177' }, since: 2025, previousOrders: 5,
  },
  {
    id: 'C-9PL04R', name: 'Lena Cho', phone: '6785550123', address: '1520 Willow Bend Way, Suwanee, GA',
    subdivision: 'Willow Bend', intersection: 'McGinnis Ferry Rd & Satellite Blvd',
    card: { brand: 'Amex', last4: '3008' }, since: 2023, previousOrders: 21,
  },
  {
    id: 'C-1HV6TQ', name: 'Mark Reyes', phone: '4045550176', address: '3 Oak Hollow Ln, Lawrenceville, GA',
    subdivision: 'Oak Hollow', intersection: 'Sugarloaf Pkwy & Hwy 316', since: 2025, previousOrders: 3,
  },
  {
    id: 'C-5WB2NE', name: 'Ann Wells', phone: '7705550110', address: '402 Creekview Dr, Suwanee, GA',
    subdivision: 'Creekview', intersection: 'Old Peachtree Rd & Hwy 20',
    card: { brand: 'Visa', last4: '6650' }, since: 2022, previousOrders: 34,
  },
];

let uidCounter = 0;
const uid = () => `seed-${++uidCounter}`;

function item(id: string): MenuItem {
  const m = SEED_MENU.find((x) => x.id === id);
  if (!m) throw new Error(`Unknown menu item ${id}`);
  return m;
}

function pizza(id: string, qty: number, size: Size, crust: Crust, toppings: Topping[] = []): CartLine {
  const m = item(id);
  return { ...lineFromItem(m), uid: uid(), qty, size, crust, toppings, unitPrice: pizzaUnitPrice(m.price, size, crust, toppings) };
}

function other(id: string, qty: number): CartLine {
  return { ...lineFromItem(item(id)), uid: uid(), qty };
}

function order(
  id: number, customerId: string, type: OrderType, createdAt: number, status: OrderStatus,
  payment: Payment, lines: CartLine[], takenBy: string, refunds: Refund[] = [],
): Order {
  const c = SEED_CUSTOMERS.find((x) => x.id === customerId)!;
  return {
    id, customerId, customerName: c.name, customerPhone: c.phone, address: c.address, type, lines,
    ...computeTotals(lines, type), payment, status, createdAt, takenBy, refunds,
  };
}

export function seedOrders(now = Date.now()): Order[] {
  const min = 60_000;
  const day = 24 * 60 * min;
  const cheese = pizza('pz-cheese', 1, 'Large', 'Thin');
  const refundTotal = computeTotals([cheese], 'pickup').total;
  return [
    order(1041, 'C-3MZ81D', 'pickup', now - 7 * min, 'Preparing', { method: 'cardOnFile', brand: 'Mastercard', last4: '1177', approved: true },
      [pizza('pz-pepperoni', 1, 'Medium', 'Hand-Tossed'), other('sd-breadsticks', 1)], 'Alex Patel'),
    order(1040, 'C-9PL04R', 'delivery', now - 30 * min, 'Delivered', { method: 'cardOnFile', brand: 'Amex', last4: '3008', approved: true },
      [pizza('pz-meat', 1, 'Large', 'Hand-Tossed'), other('dr-coke', 1)], 'Alex Patel'),
    order(1039, 'C-1HV6TQ', 'pickup', now - 44 * min, 'Refunded', { method: 'card', brand: 'Visa', last4: '9012', approved: true },
      [cheese], 'Alex Patel',
      [{ amount: refundTotal, reason: 'Quality issue', notes: 'Burnt crust — customer returned it.', at: now - 38 * min, by: 'Pat Davis' }]),
    order(1038, 'C-5WB2NE', 'delivery', now - 62 * min, 'Delivered', { method: 'cardOnFile', brand: 'Visa', last4: '6650', approved: true },
      [pizza('pz-veggie', 1, 'Large', 'Thin'), pizza('pz-hawaiian', 1, 'Medium', 'Hand-Tossed')], 'Pat Davis'),
    order(1037, 'C-7Q2KX9', 'delivery', now - day - 95 * min, 'Delivered', { method: 'cardOnFile', brand: 'Visa', last4: '4821', approved: true },
      [pizza('pz-pepperoni', 1, 'Medium', 'Thin', ['Extra Cheese']), other('sd-wings', 1)], 'Alex Patel'),
    order(1036, 'C-3MZ81D', 'pickup', now - 2 * day - 40 * min, 'Picked Up', { method: 'cash', approved: true },
      [pizza('pz-margherita', 2, 'Medium', 'Thin'), other('dr-sprite', 1)], 'Alex Patel'),
  ];
}
