export type Role = 'employee' | 'manager';

/** UserAccount (System Design §IIb). Passwords are plain text only because this is a front-end demo. */
export interface Account {
  username: string;
  password: string;
  name: string;
  role: Role;
}

export type Category = 'Pizzas' | 'Sides' | 'Drinks' | 'Desserts';
export const CATEGORIES: Category[] = ['Pizzas', 'Sides', 'Drinks', 'Desserts'];

export type ArtKey =
  | 'cheese'
  | 'pepperoni'
  | 'meatLovers'
  | 'veggie'
  | 'margherita'
  | 'hawaiian'
  | 'knots'
  | 'wings'
  | 'breadsticks'
  | 'cheesyBread'
  | 'cola'
  | 'sprite'
  | 'dietCola'
  | 'water'
  | 'cinnamon'
  | 'brownie'
  | 'cookie';

/** MenuItem. Prices are stored in cents. For pizzas `price` is the Medium price. */
export interface MenuItem {
  id: string;
  name: string;
  /** Short name printed on receipts, e.g. "Coke 2L". */
  short?: string;
  category: Category;
  price: number;
  available: boolean;
  art: ArtKey;
}

export interface CardOnFile {
  brand: string;
  last4: string;
}

/** Customer. Keyed by a separate ID rather than the phone number (Project Plan, data management). */
export interface Customer {
  id: string;
  name: string;
  phone: string; // 10 digits
  address: string;
  subdivision: string;
  intersection: string;
  card?: CardOnFile;
  since: number;
  previousOrders: number;
}

export type Size = 'Small' | 'Medium' | 'Large' | 'X-Large';
export type Crust = 'Thin' | 'Hand-Tossed' | 'Deep Dish';
export const SIZES: Size[] = ['Small', 'Medium', 'Large', 'X-Large'];
export const CRUSTS: Crust[] = ['Thin', 'Hand-Tossed', 'Deep Dish'];
export const TOPPINGS = ['Extra Cheese', 'Mushrooms', 'Onions', 'Sausage', 'Olives', 'Peppers'] as const;
export type Topping = (typeof TOPPINGS)[number];

/** OrderItem */
export interface CartLine {
  uid: string;
  itemId: string;
  name: string;
  short?: string;
  category: Category;
  art: ArtKey;
  unitPrice: number;
  qty: number;
  size?: Size;
  crust?: Crust;
  toppings?: Topping[];
}

export type OrderType = 'pickup' | 'delivery';
export type PaymentMethod = 'card' | 'cardOnFile' | 'cash';

export interface Payment {
  method: PaymentMethod;
  brand?: string;
  last4?: string;
  approved: boolean;
}

export type OrderStatus =
  | 'Paid'
  | 'Cash Due'
  | 'Preparing'
  | 'Delivered'
  | 'Picked Up'
  | 'On Hold'
  | 'Refunded'
  | 'Partially Refunded';

export interface Refund {
  amount: number;
  reason: string;
  notes: string;
  at: number;
  by: string;
}

export interface Order {
  id: number;
  customerId: string;
  customerName: string;
  customerPhone: string;
  address: string;
  type: OrderType;
  lines: CartLine[];
  subtotal: number;
  deliveryFee: number;
  tax: number;
  total: number;
  payment: Payment;
  status: OrderStatus;
  statusBeforeHold?: OrderStatus;
  createdAt: number;
  takenBy: string;
  refunds: Refund[];
}

/** The order being built in the Customer → Menu → Cart → Payment flow. */
export interface Draft {
  customerId: string;
  type: OrderType;
  lines: CartLine[];
}

export type FlowMode = 'order' | 'records';

export type Route =
  | { name: 'splash' }
  | { name: 'signin'; role: Role }
  | { name: 'goodbye' }
  | { name: 'dashboard' }
  | { name: 'lookup'; mode: FlowMode; customerId?: string }
  | { name: 'customerForm'; mode: FlowMode; customerId?: string; phone?: string }
  | { name: 'menu'; toast?: string }
  | { name: 'customize'; itemId: string }
  | { name: 'cart' }
  | { name: 'payMethod' }
  | { name: 'payCard' }
  | { name: 'approved'; orderId: number }
  | { name: 'receipt'; orderId: number; context: 'checkout' | 'history' }
  | { name: 'orders'; scope: 'today' | 'all'; refundHint?: boolean }
  | { name: 'orderDetail'; orderId: number }
  | { name: 'refund'; orderId: number }
  | { name: 'menuAdmin' }
  | { name: 'menuEdit'; itemId?: string };
