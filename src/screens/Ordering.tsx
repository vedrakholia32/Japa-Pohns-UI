import { useCallback, useEffect, useState } from 'react';
import { useLoad, useStore } from '../store';
import {
  computeTotals,
  displayName,
  DRINK_SIZE_DELTA,
  drinkUnitPrice,
  hasOptions,
  lineFromItem,
  lineName,
  lineOptions,
  lineSummary,
  money,
  pizzaUnitPrice,
  SIZE_DELTA,
  TOPPING_PRICE,
} from '../lib/format';
import { BackButton, CancelButton, CancelOrderModal, Header, LoadError, Loading, Modal, Screen, Toast } from '../components/Layout';
import { FoodPhoto } from '../components/FoodArt';
import { Icon } from '../components/Icon';
import {
  CATEGORIES,
  CRUSTS,
  DRINK_SIZES,
  SAUCES,
  SIZES,
  TOPPINGS,
  type CartLine,
  type Category,
  type Crust,
  type Draft,
  type DrinkSize,
  type Sauce,
  type Size,
  type Topping,
  type Totals,
} from '../types';

/** Redirects to customer lookup when there is no order in progress. */
function useDraftGuard() {
  const { draft, go } = useStore();
  useEffect(() => {
    if (!draft) go({ name: 'lookup', mode: 'order' });
  }, [draft, go]);
  return draft;
}

/**
 * Totals for the cart from the server's /api/orders/calculate. Shows the same numbers
 * worked out locally while the server answers, and the server's error if it rejects the cart.
 */
export function useQuote(draft: Draft | null): { totals: Totals; error?: string } {
  const { quote } = useStore();
  const key = draft ? JSON.stringify([draft.customerId, draft.type, draft.lines.map((l) => [l.itemId, l.qty, l.size, l.crust, l.sauce, l.toppings])]) : '';
  const q = useLoad(() => (draft && draft.lines.length ? quote(draft) : Promise.resolve(null)), [key]);
  const local = draft ? computeTotals(draft.lines, draft.type) : computeTotals([], 'pickup');
  return { totals: q.data ?? local, error: q.error };
}

export function useCustomerLabel() {
  const store = useStore();
  const c = store.customer(store.draft?.customerId);
  return `${c?.name ?? 'Customer'} · ${store.draft?.type === 'pickup' ? 'Pickup' : 'Delivery'}`;
}

export function MenuScreen({ toast: initialToast }: { toast?: string }) {
  const { menu, menuStatus, reloadMenu, go, addLine, fail } = useStore();
  const draft = useDraftGuard();
  const label = useCustomerLabel();
  const [cat, setCat] = useState<Category>(() => (sessionStorage.getItem('jp-menu-cat') as Category) || 'Pizzas');
  const [toast, setToast] = useState<string | null>(initialToast ?? null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const clearToast = useCallback(() => setToast(null), []);

  if (!draft) return null;
  const items = menu.filter((m) => m.category === cat && m.available);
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
              const pick = hasOptions(m);
              const open = () => (pick ? go({ name: 'customize', itemId: m.id }) : (addLine({ ...lineFromItem(m), qty: 1 }), setToast('Added to order')));
              return (
                <div key={m.id} className="item-card">
                  <button className="item-art" onClick={open} aria-label={pick ? `Customize ${m.name}` : `Add ${m.name}`}>
                    <FoodPhoto src={m.image} art={m.art} alt={m.name} size={126} />
                  </button>
                  <div className="item-name">{isPizza ? displayName(m.name) : m.name}</div>
                  <div className="item-price">
                    {pick && <span className="from">from </span>}
                    {money(m.price)}
                  </div>
                  <button className="add-btn" onClick={open} aria-label={`Add ${m.name}`}>
                    <Icon name="plus" size={26} stroke={2.4} />
                  </button>
                </div>
              );
            })}
            {menuStatus === 'loading' && menu.length === 0 && <Loading text="Loading menu…" />}
            {menuStatus === 'error' && <LoadError message="Couldn't load the menu from the server." onRetry={() => reloadMenu().catch(fail)} />}
            {menuStatus === 'ready' && items.length === 0 && <p className="muted">No {cat.toLowerCase()} available right now.</p>}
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
  const { menu, go, addLine } = useStore();
  const draft = useDraftGuard();
  const item = menu.find((m) => m.id === itemId);
  const [size, setSize] = useState<Size>('Medium');
  const [drinkSize, setDrinkSize] = useState<DrinkSize>('Medium');
  const [crust, setCrust] = useState<Crust>('Regular');
  const [sauce, setSauce] = useState<Sauce>('Marinara');
  const [toppings, setToppings] = useState<Topping[]>([]);
  const [qty, setQty] = useState(1);
  const [cancelOpen, setCancelOpen] = useState(false);

  if (!draft || !item) return null;
  const pizza = item.category === 'Pizzas';
  const unit = pizza ? pizzaUnitPrice(item.price, size, toppings) : drinkUnitPrice(item.price, drinkSize);
  const toggle = (t: Topping) => setToppings((ts) => (ts.includes(t) ? ts.filter((x) => x !== t) : TOPPINGS.filter((x) => x === t || ts.includes(x))));
  const delta = (cents: number) => (cents === 0 ? '' : `+${money(cents)}`);

  const add = () => {
    const line = pizza ? { size, crust, sauce, toppings } : { size: drinkSize };
    addLine({ ...lineFromItem(item), unitPrice: unit, qty, ...line });
    go({ name: 'menu', toast: 'Added to order' });
  };

  return (
    <Screen
      header={<Header step={1} onHome={() => setCancelOpen(true)} />}
      footer={
        <>
          <BackButton onClick={() => go({ name: 'menu' })} />
          <CancelButton onClick={() => setCancelOpen(true)} />
          <span className="foot-spacer" />
          <div className="qty-row qty-foot">
            <span className="qty-label">Qty</span>
            <button className="round-btn" aria-label="Decrease quantity" disabled={qty <= 1} onClick={() => setQty(qty - 1)}>
              <Icon name="minus" size={22} />
            </button>
            <span className="qty-value">{qty}</span>
            <button className="round-btn" aria-label="Increase quantity" onClick={() => setQty(qty + 1)}>
              <Icon name="plus" size={22} />
            </button>
          </div>
          <button className="btn btn-green btn-foot btn-xwide" onClick={add}>
            Add to order · {money(unit * qty)}
          </button>
        </>
      }
    >
      <div className="customize">
        <div className="card customize-art">
          <div className="customize-photo-wrap">
            <FoodPhoto src={item.image} art={item.art} alt={item.name} extras={pizza ? toppings : undefined} size={440} className="hero-pizza customize-photo" />
            {item.image && pizza && toppings.length > 0 && (
              <div className="topping-chips" aria-label="Extra toppings">
                {toppings.map((t) => (
                  <span key={t} className="topping-chip">
                    + {t}
                  </span>
                ))}
              </div>
            )}
          </div>
          <div className="customize-name">{!pizza || item.name.endsWith('Pizza') ? item.name : `${item.name} Pizza`}</div>
        </div>
        <div className="card customize-opts">
          {pizza ? (
            <>
              <div className="opt-group">
                <div className="field-label">Size</div>
                <div className="opt-row cols-4">
                  {SIZES.map((s) => (
                    <button key={s} className={`pill ${size === s ? 'active' : ''}`} onClick={() => setSize(s)} title={delta(SIZE_DELTA[s]) || 'Base price'}>
                      {s}
                      {SIZE_DELTA[s] > 0 && <span className="pill-note"> {delta(SIZE_DELTA[s])}</span>}
                    </button>
                  ))}
                </div>
              </div>
              <div className="opt-group">
                <div className="field-label">Crust</div>
                <div className="opt-row cols-5">
                  {CRUSTS.map((c) => (
                    <button key={c} className={`pill ${crust === c ? 'active' : ''}`} onClick={() => setCrust(c)}>
                      {c}
                    </button>
                  ))}
                </div>
              </div>
              <div className="opt-group">
                <div className="field-label">Sauce</div>
                <div className="opt-row cols-3">
                  {SAUCES.map((x) => (
                    <button key={x} className={`pill ${sauce === x ? 'active' : ''}`} onClick={() => setSauce(x)}>
                      {x}
                    </button>
                  ))}
                </div>
              </div>
              <div className="opt-group">
                <div className="field-label">
                  Toppings <span className="label-note">+{money(TOPPING_PRICE)} each</span>
                </div>
                <div className="opt-row cols-4 opt-compact">
                  {TOPPINGS.map((t) => (
                    <button key={t} className={`pill ${toppings.includes(t) ? 'active' : ''}`} aria-pressed={toppings.includes(t)} onClick={() => toggle(t)}>
                      {t}
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="opt-group">
              <div className="field-label">Size</div>
              <div className="opt-row cols-3">
                {DRINK_SIZES.map((s) => (
                  <button key={s} className={`pill ${drinkSize === s ? 'active' : ''}`} onClick={() => setDrinkSize(s)} title={delta(DRINK_SIZE_DELTA[s]) || 'Base price'}>
                    {s}
                    {DRINK_SIZE_DELTA[s] > 0 && <span className="pill-note"> {delta(DRINK_SIZE_DELTA[s])}</span>}
                  </button>
                ))}
              </div>
            </div>
          )}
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
  const { totals, error: quoteError } = useQuote(draft);
  const [removing, setRemoving] = useState<CartLine | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);

  if (!draft) return null;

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
          {quoteError && (
            <p className="field-error" role="alert">
              Server: {quoteError}
            </p>
          )}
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
