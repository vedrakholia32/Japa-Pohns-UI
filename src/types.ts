export type Role = 'employee' | 'manager';

/** The signed-in user. The token goes in the X-Session-Token header on every API call. */
export interface Account {
  username: string;
  name: string;
  role: Role;
  token: string;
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

/**
 * MenuItem from GET /api/menu. Prices are in cents; for pizzas and drinks `price` is the
 * Small price. `available`, `art` and `image` are kept in this browser only.
 */
export interface MenuItem {
  id: string;
  name: string;
  /** Short name printed on the kitchen ticket, e.g. "Coke 2L". */
  short?: string;
  category: Category;
  price: number;
  available: boolean;
  /** Drawn fallback, used when there is no photo or it fails to load. */
  art: ArtKey;
  /** Photo URL (bundled file or an uploaded data URL). */
  image?: string;
}

/** Customer from /api/customers. The phone number is the lookup key. */
export interface Customer {
  id: string;
  firstName: string;
  lastName: string;
  /** "First Last" */
  name: string;
  phone: string; // 10 digits
  address: string;
  subdivision: string;
  intersection: string;
  /** Charge account card type, e.g. "VISA"; empty when none. */
  cardType: string;
  notes: string;
}

// Options and their prices come from the backend's OrderService.
export type Size = 'Small' | 'Medium' | 'Large' | 'X-Large';
export type DrinkSize = 'Small' | 'Medium' | 'Big';
export type Crust = 'Thin' | 'Regular' | 'Pan' | 'Thick' | 'NY';
export type Sauce = 'Marinara' | 'Alfredo' | 'BBQ';
export const SIZES: Size[] = ['Small', 'Medium', 'Large', 'X-Large'];
export const DRINK_SIZES: DrinkSize[] = ['Small', 'Medium', 'Big'];
export const CRUSTS: Crust[] = ['Thin', 'Regular', 'Pan', 'Thick', 'NY'];
export const SAUCES: Sauce[] = ['Marinara', 'Alfredo', 'BBQ'];
export const TOPPINGS = [
  'Cheese',
  'Pepperoni',
  'Sausage',
  'Italian Sausage',
  'Bacon',
  'Beef',
  'Chicken',
  'Mushroom',
  'Onion',
  'Pepper',
  'Olives',
  'Pineapple',
  'Jalapeño',
] as const;
export type Topping = (typeof TOPPINGS)[number];

/** One line of the cart / order. */
export interface CartLine {
  uid: string;
  itemId: string;
  name: string;
  short?: string;
  category: Category;
  art: ArtKey;
  unitPrice: number;
  qty: number;
  size?: Size | DrinkSize;
  crust?: Crust;
  sauce?: Sauce;
  toppings?: Topping[];
}

export type OrderType = 'pickup' | 'delivery';
export type PaymentMethod = 'card' | 'cardOnFile' | 'cash';

/** Backend order statuses. */
export type OrderStatus = 'PLACED' | 'PREPARING' | 'READY' | 'COMPLETED' | 'CANCELLED';

/** Payment from /api/payments. */
export interface PaymentRecord {
  id: number;
  method: 'card' | 'cash';
  amount: number;
  paidAt: number;
  refunded: boolean;
}

/** An order as GET /api/orders lists it. */
export interface OrderSummary {
  id: number;
  customerId: string;
  type: OrderType;
  status: OrderStatus;
  total: number;
  /** When the order is due for pickup or delivery. */
  readyAt: number;
  itemsText: string;
  /** null when unpaid; left out when it was not loaded. */
  payment?: PaymentRecord | null;
}

/** An order with its lines, money breakdown and payment. */
export interface OrderDetail extends OrderSummary {
  lines: CartLine[];
  subtotal: number;
  deliveryFee: number;
  tax: number;
  payment: PaymentRecord | null;
}

export interface Totals {
  subtotal: number;
  deliveryFee: number;
  tax: number;
  total: number;
}

/** The order being built in the Customer → Menu → Cart → Payment flow. */
export interface Draft {
  customerId: string;
  type: OrderType;
  lines: CartLine[];
  /** Set once the order is saved on the server (before payment), so a retried card does not create a second order. */
  placed?: { orderId: number; total: number };
}

export type FlowMode = 'order' | 'records';

export type Route =
  | { name: 'splash' }
  | { name: 'signin'; role?: Role }
  | { name: 'goodbye' }
  | { name: 'dashboard' }
  | { name: 'lookup'; mode: FlowMode; customerId?: string; notice?: string }
  | { name: 'customerForm'; mode: FlowMode; customerId?: string; phone?: string }
  | { name: 'menu'; toast?: string }
  | { name: 'customize'; itemId: string }
  | { name: 'cart' }
  | { name: 'payMethod' }
  | { name: 'payCard' }
  | { name: 'approved'; orderId: number; total: number; type: OrderType; cash: boolean }
  | { name: 'receipt'; orderId: number; context: 'checkout' | 'history' }
  | { name: 'orders'; scope: 'today' | 'all'; refundHint?: boolean }
  | { name: 'orderDetail'; orderId: number }
  | { name: 'refund'; orderId: number }
  | { name: 'menuAdmin' }
  | { name: 'menuEdit'; itemId?: string };
