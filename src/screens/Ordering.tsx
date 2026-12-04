import { useCallback, useEffect, useState } from 'react';
import { useStore } from '../store';
import { computeTotals, CRUST_DELTA, displayName, lineFromItem, lineName, lineOptions, lineSummary, money, pizzaUnitPrice, SIZE_DELTA, TOPPING_PRICE } from '../lib/format';
import { BackButton, CancelButton, CancelOrderModal, Header, Modal, Screen, Toast } from '../components/Layout';
import { ItemArt, PizzaArt } from '../components/FoodArt';
import { Icon } from '../components/Icon';
import { CATEGORIES, CRUSTS, SIZES, TOPPINGS, type CartLine, type Category, type Crust, type Size, type Topping } from '../types';

/** Redirects to customer lookup when there is no order in progress. */
function useDraftGuard() {
  const { draft, go } = useStore();
  useEffect(() => {
    if (!draft) go({ name: 'lookup', mode: 'order' });
  }, [draft, go]);
  return draft;
}

export function useCustomerLabel() {
  const store = useStore();
  const c = store.customer(store.draft?.customerId);
  return `${c?.name ?? 'Customer'} · ${store.draft?.type === 'pickup' ? 'Pickup' : 'Delivery'}`;
}

export function MenuScreen({ toast: initialToast }: { toast?: string }) {
  const { data, go, addLine } = useStore();
  const draft = useDraftGuard();
  const label = useCustomerLabel();
  const [cat, setCat] = useState<Category>(() => (sessionStorage.getItem('jp-menu-cat') as Category) || 'Pizzas');
  const [toast, setToast] = useState<string | null>(initialToast ?? null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const clearToast = useCallback(() => setToast(null), []);

  if (!draft) return null;
  const items = data.menu.filter((m) => m.category === cat && m.available);
  const totals = computeTotals(draft.lines, draft.type);

  const pickCat = (c: Category) => {
    setCat(c);
    sessionStorage.setItem('jp-menu-cat', c);
  };

  return (
    <Screen
      header={<Header step={1} onHome={() => setCancelOpen(true)} />}
      footer={
        <>
          <BackButton onClick={() => go({ name: 'lookup', mode: 'order', customerId: draft.customerId })} />
          <CancelButton onClick={() => setCancelOpen(true)} />
        </>
      }
    >
      <div className="menu-layout">
        <div>
          <div className="tabs" role="tablist">
            {CATEGORIES.map((c) => (
              <button key={c} role="tab" aria-selected={cat === c} className={`pill pill-tab ${cat === c ? 'active' : ''}`} onClick={() => pickCat(c)}>
                {c}
              </button>
            ))}
          </div>
          <div className="item-grid">
            {items.map((m) => {
              const isPizza = m.category === 'Pizzas';
              const open = () =>
                isPizza
                  ? go({ name: 'customize', itemId: m.id })
                  : (addLine({ ...lineFromItem(m), qty: 1 }), setToast('Added to order'));
              return (
                <div key={m.id} className="item-card">
                  <button className="item-art" onClick={open} aria-label={isPizza ? `Customize ${m.name}` : `Add ${m.name}`}>
                    <ItemArt art={m.art} size={126} />
                  </button>
                  <div className="item-name">{isPizza ? displayName(m.name) : m.name}</div>
                  <div className="item-price">{money(m.price)}</div>
                  <button className="add-btn" onClick={open} aria-label={`Add ${m.name}`}>
                    <Icon name="plus" size={26} stroke={2.4} />
                  </button>
                </div>
              );
            })}
            {items.length === 0 && <p className="muted">No {cat.toLowerCase()} available right now.</p>}
          </div>
        </div>

        <aside className="card summary">
          <h2 className="summary-title">Order Summary</h2>
          <span className="chip-gray">{label}</span>
          <div className="summary-lines">
            {draft.lines.length === 0 ? (
              <div className="summary-empty">
                <Icon name="bag" size={72} stroke={1.8} />
                <span>No items yet</span>
              </div>
            ) : (
              draft.lines.map((l) => (
                <div key={l.uid} className="summary-line">
                  <span>
                    {l.qty > 1 && `${l.qty} × `}
                    {lineSummary(l)}
                  </span>
                  <strong>{money(l.unitPrice * l.qty)}</strong>
                </div>
              ))
            )}
          </div>
          <div className="summary-total">
            <span>Total</span>
            <span className="red">{money(totals.subtotal)}</span>
          </div>
          <button className={`btn btn-block ${draft.lines.length ? 'btn-red' : 'btn-outline'}`} onClick={() => go({ name: 'cart' })}>
            View Cart <Icon name="arrowRight" size={22} />
          </button>
        </aside>
      </div>
      <Toast text={toast} onDone={clearToast} />
      <CancelOrderModal open={cancelOpen} onClose={() => setCancelOpen(false)} />
    </Screen>
  );
}

export function Customize({ itemId }: { itemId: string }) {
  const { data, go, addLine } = useStore();
  const draft = useDraftGuard();
  const item = data.menu.find((m) => m.id === itemId);
  const [size, setSize] = useState<Size>('Medium');
  const [crust, setCrust] = useState<Crust>('Hand-Tossed');
  const [toppings, setToppings] = useState<Topping[]>([]);
  const [qty, setQty] = useState(1);
  const [cancelOpen, setCancelOpen] = useState(false);

  if (!draft || !item) return null;
  const unit = pizzaUnitPrice(item.price, size, crust, toppings);
  const toggle = (t: Topping) => setToppings((ts) => (ts.includes(t) ? ts.filter((x) => x !== t) : TOPPINGS.filter((x) => x === t || ts.includes(x))));
  const delta = (cents: number) => (cents === 0 ? '' : `${cents > 0 ? '+' : '−'}${money(Math.abs(cents))}`);

  return (
    <Screen
      header={<Header step={1} onHome={() => setCancelOpen(true)} />}
      footer={
        <>
          <BackButton onClick={() => go({ name: 'menu' })} />
          <CancelButton onClick={() => setCancelOpen(true)} />
        </>
      }
    >
      <div className="customize">
        <div className="card customize-art">
          <PizzaArt art={item.art} extras={toppings} size={440} className="hero-pizza" />
          <div className="customize-name">{item.name.endsWith('Pizza') ? item.name : `${item.name} Pizza`}</div>
        </div>
        <div className="card customize-opts">
          <div className="opt-group">
            <div className="field-label">Size</div>
            <div className="opt-row cols-4">
              {SIZES.map((s) => (
                <button key={s} className={`pill ${size === s ? 'active' : ''}`} onClick={() => setSize(s)} title={delta(SIZE_DELTA[s]) || 'Base price'}>
                  {s}
                </button>
              ))}
            </div>
          </div>
          <div className="opt-group">
            <div className="field-label">Crust</div>
            <div className="opt-row cols-3">
              {CRUSTS.map((c) => (
                <button key={c} className={`pill ${crust === c ? 'active' : ''}`} onClick={() => setCrust(c)} title={delta(CRUST_DELTA[c]) || 'No charge'}>
                  {c}
                </button>
              ))}
            </div>
          </div>
          <div className="opt-group">
            <div className="field-label">
              Extra toppings <span className="label-note">+{money(TOPPING_PRICE)} each</span>
            </div>
            <div className="opt-row cols-3">
              {TOPPINGS.map((t) => (
                <button key={t} className={`pill ${toppings.includes(t) ? 'active' : ''}`} aria-pressed={toppings.includes(t)} onClick={() => toggle(t)}>
                  {t}
                </button>
              ))}
            </div>
          </div>
          <div className="qty-row">
            <span className="qty-label">Quantity</span>
            <button className="round-btn" aria-label="Decrease quantity" disabled={qty <= 1} onClick={() => setQty(qty - 1)}>
              <Icon name="minus" size={22} />
            </button>
            <span className="qty-value">{qty}</span>
            <button className="round-btn" aria-label="Increase quantity" onClick={() => setQty(qty + 1)}>
              <Icon name="plus" size={22} />
            </button>
          </div>
          <button
            className="btn btn-green btn-block btn-lg"
            onClick={() => {
              addLine({ ...lineFromItem(item), unitPrice: unit, qty, size, crust, toppings });
              go({ name: 'menu', toast: 'Added to order' });
            }}
          >
            Add to order · {money(unit * qty)}
          </button>
        </div>
      </div>
      <CancelOrderModal open={cancelOpen} onClose={() => setCancelOpen(false)} />
    </Screen>
  );
}

export function TotalsCard({ subtotal, deliveryFee, tax, total, showFee }: { subtotal: number; deliveryFee: number; tax: number; total: number; showFee: boolean }) {
  return (
    <div className="card totals">
      <div className="totals-row">
        <span>Subtotal</span>
        <span>{money(subtotal)}</span>
      </div>
      {showFee && (
        <div className="totals-row">
          <span>Delivery fee</span>
          <span>{money(deliveryFee)}</span>
        </div>
      )}
      <div className="totals-row">
        <span>Tax (7%)</span>
        <span>{money(tax)}</span>
      </div>
      <div className="totals-total">
        <span>Total</span>
        <span className="red">{money(total)}</span>
      </div>
    </div>
  );
}

export function Cart() {
  const { go, setLineQty, removeLine } = useStore();
  const draft = useDraftGuard();
  const label = useCustomerLabel();
  const [removing, setRemoving] = useState<CartLine | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);

  if (!draft) return null;
  const totals = computeTotals(draft.lines, draft.type);

  if (draft.lines.length === 0) {
    return (
      <Screen header={<Header step={2} onHome={() => go({ name: 'dashboard' })} />} footer={<BackButton onClick={() => go({ name: 'menu' })} />}>
        <div className="empty-state">
          <div className="empty-icon">
            <Icon name="bag" size={80} stroke={1.8} />
          </div>
          <h2>Your cart is empty</h2>
          <p>Add items from the menu to continue.</p>
          <button className="btn btn-red btn-wide" onClick={() => go({ name: 'menu' })}>
            Browse menu
          </button>
        </div>
      </Screen>
    );
  }

  return (
    <Screen
      header={<Header step={2} onHome={() => setCancelOpen(true)} />}
      footer={
        <>
          <BackButton onClick={() => go({ name: 'menu' })} />
          <CancelButton onClick={() => setCancelOpen(true)} />
          <span className="foot-spacer" />
          <button className="btn btn-green btn-foot btn-pay" onClick={() => go({ name: 'payMethod' })}>
            Proceed to payment <Icon name="arrowRight" size={22} />
          </button>
        </>
      }
    >
      <div className="cart-head">
        <h1 className="page-h2">Your cart</h1>
        <span className="cart-who">{label}</span>
      </div>
      <div className="cart-layout">
        <div>
          <div className="card table-card">
            <table className="table cart-table">
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Options</th>
                  <th>Price</th>
                  <th>Qty</th>
                  <th>Total</th>
                  <th aria-label="Remove" />
                </tr>
              </thead>
              <tbody>
                {draft.lines.map((l) => (
                  <tr key={l.uid}>
                    <td>{lineName(l)}</td>
                    <td>{lineOptions(l)}</td>
                    <td>{money(l.unitPrice)}</td>
                    <td>
                      <span className="qty-inline">
                        <button aria-label={`Decrease ${l.name}`} disabled={l.qty <= 1} onClick={() => setLineQty(l.uid, l.qty - 1)}>
                          −
                        </button>
                        <span>{l.qty}</span>
                        <button aria-label={`Increase ${l.name}`} onClick={() => setLineQty(l.uid, l.qty + 1)}>
                          +
                        </button>
                      </span>
                    </td>
                    <td>{money(l.unitPrice * l.qty)}</td>
                    <td>
                      <button className="x-btn" aria-label={`Remove ${l.name}`} onClick={() => setRemoving(l)}>
                        <Icon name="x" size={22} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button className="btn btn-outline btn-add-more" onClick={() => go({ name: 'menu' })}>
            <Icon name="plus" size={22} /> Add more items
          </button>
        </div>
        <div className="cart-side">
          <TotalsCard {...totals} showFee={draft.type === 'delivery'} />
        </div>
      </div>

      <Modal
        open={!!removing}
        onClose={() => setRemoving(null)}
        tone="question"
        title="Remove item?"
        message={`Remove ${removing?.name} from the order?`}
        actions={
          <>
            <button
              className="btn btn-red"
              onClick={() => {
                if (removing) removeLine(removing.uid);
                setRemoving(null);
              }}
            >
              Remove
            </button>
            <button className="btn btn-outline" onClick={() => setRemoving(null)}>
              Keep Item
            </button>
          </>
        }
      />
      <CancelOrderModal open={cancelOpen} onClose={() => setCancelOpen(false)} />
    </Screen>
  );
}
