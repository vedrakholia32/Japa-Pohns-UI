import { useState, type FormEvent } from 'react';
import { useStore } from '../store';
import { clock, displayName, isToday, lineOptions, money, parseMoney, paymentLabel, shortDate } from '../lib/format';
import { BackButton, CancelButton, Header, Modal, Screen, StatusText } from '../components/Layout';
import { ItemArt } from '../components/FoodArt';
import { Icon } from '../components/Icon';
import { CATEGORIES, type ArtKey, type Category, type MenuItem, type Order } from '../types';

const refundedOf = (o: Order) => o.refunds.reduce((s, r) => s + r.amount, 0);

export function OrderHistory({ scope, refundHint }: { scope: 'today' | 'all'; refundHint?: boolean }) {
  const { data, go, user } = useStore();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<number | null>(null);
  const manager = user?.role === 'manager';

  const q = query.trim().toLowerCase();
  const rows = data.orders
    .filter((o) => scope === 'all' || isToday(o.createdAt))
    .filter((o) => !q || String(o.id).includes(q) || o.customerName.toLowerCase().includes(q))
    .sort((a, b) => b.createdAt - a.createdAt);
  const sel = rows.find((o) => o.id === selected) ?? null;

  return (
    <Screen
      header={<Header title={manager ? 'Order History' : "Today's Orders"} />}
      footer={
        <>
          <BackButton onClick={() => go({ name: 'dashboard' })} />
          <span className="foot-spacer" />
          <button className="btn btn-red btn-foot btn-xwide" disabled={!sel} onClick={() => sel && go({ name: 'orderDetail', orderId: sel.id })}>
            {sel ? `View order #${sel.id}` : 'Select an order'} <Icon name="arrowRight" size={22} />
          </button>
        </>
      }
    >
      {refundHint && (
        <div className="hint">
          <Icon name="undo" size={22} /> Select the order to refund, then choose <strong>Issue refund</strong>. A manager password is required.
        </div>
      )}
      <div className="history-bar">
        <div className="input-icon-wrap history-search">
          <Icon name="search" size={22} className="input-icon" />
          <input className="input input-with-icon" placeholder="Search order # or customer name" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <button className={`pill ${scope === 'all' ? 'active' : ''}`} onClick={() => go({ name: 'orders', scope: 'all', refundHint })}>
          All
        </button>
        <button className={`pill ${scope === 'today' ? 'active' : ''}`} onClick={() => go({ name: 'orders', scope: 'today', refundHint })}>
          Today
        </button>
      </div>
      <div className="card table-card">
        <table className="table">
          <thead>
            <tr>
              <th>Order #</th>
              <th>Customer</th>
              <th>Type</th>
              <th>Total</th>
              <th>Status</th>
              <th>Time</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((o) => (
              <tr
                key={o.id}
                className={`selectable ${selected === o.id ? 'selected' : ''}`}
                tabIndex={0}
                aria-selected={selected === o.id}
                onClick={() => setSelected(o.id)}
                onDoubleClick={() => go({ name: 'orderDetail', orderId: o.id })}
                onKeyDown={(e) => e.key === 'Enter' && go({ name: 'orderDetail', orderId: o.id })}
              >
                <td>{o.id}</td>
                <td>{o.customerName}</td>
                <td>{o.type === 'pickup' ? 'Pickup' : 'Delivery'}</td>
                <td>{money(o.total)}</td>
                <td>
                  <StatusText status={o.status} />
                </td>
                <td>{isToday(o.createdAt) ? clock(o.createdAt) : `${shortDate(o.createdAt)}, ${clock(o.createdAt)}`}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="muted center">
                  No orders match.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Screen>
  );
}

export function OrderDetail({ orderId }: { orderId: number }) {
  const { data, go, user, updateOrder } = useStore();
  const order = data.orders.find((o) => o.id === orderId);
  const manager = user?.role === 'manager';
  const [pwOpen, setPwOpen] = useState(false);
  const [pw, setPw] = useState('');
  const [pwWrong, setPwWrong] = useState(false);
  const [holdOpen, setHoldOpen] = useState(false);
  const [held, setHeld] = useState<'held' | 'released' | null>(null);

  if (!order) return null;
  const refunded = refundedOf(order);
  const refundable = order.payment.method === 'cash' && order.status === 'Cash Due' ? 0 : order.total - refunded;
  const onHold = order.status === 'On Hold';
  const closed = order.status === 'Refunded';

  const chipTone = order.status === 'Refunded' || order.status === 'Partially Refunded' ? 'red' : onHold || order.status === 'Preparing' || order.status === 'Cash Due' ? 'orange' : 'green';
  const backScope = manager ? 'all' : 'today';

  return (
    <Screen header={<Header title="Order Details" />} footer={<BackButton onClick={() => go({ name: 'orders', scope: backScope })} />}>
      <div className="detail-layout">
        <section className="card detail-card">
          <div className="detail-head">
            <h1>Order #{order.id}</h1>
            <span className={`chip chip-${chipTone}`}>{order.status}</span>
          </div>
          <p className="detail-sub">
            {order.customerName} · {order.type === 'pickup' ? 'Pickup' : 'Delivery'}
            {order.type === 'delivery' && ` · ${order.address.split(',')[0]}`}
          </p>
          <div className="card inner-table">
            <table className="table">
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Qty</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {order.lines.map((l) => (
                  <tr key={l.uid}>
                    <td>
                      {l.category === 'Pizzas' ? `${displayName(l.name)} (${lineOptions(l).split(' · ').join(', ')})` : l.name}
                    </td>
                    <td>{l.qty}</td>
                    <td>{money(l.unitPrice * l.qty)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="detail-foot">
            <div className="detail-meta">
              <div>
                {paymentLabel(order.payment)} · {shortDate(order.createdAt)}, {clock(order.createdAt)} · taken by {order.takenBy || '—'}
              </div>
              {order.refunds.map((r, i) => (
                <div key={i} className="red">
                  Refunded {money(r.amount)} — {r.reason}
                  {r.notes && ` (${r.notes})`} · {r.by}
                </div>
              ))}
            </div>
            <div className="detail-total">
              Total <span>{money(order.total)}</span>
            </div>
          </div>
        </section>

        <div className="detail-actions">
          {manager && (
            <>
              <button
                className="btn btn-red btn-block btn-lg"
                disabled={refundable <= 0}
                onClick={() => {
                  setPw('');
                  setPwOpen(true);
                }}
              >
                <Icon name="card" size={24} /> {closed ? 'Fully refunded' : refundable <= 0 ? 'Nothing to refund' : 'Issue refund'}
              </button>
              <button
                className="btn btn-outline btn-block btn-lg"
                disabled={closed}
                onClick={() => {
                  if (onHold) {
                    updateOrder(order.id, { status: order.statusBeforeHold ?? 'Paid', statusBeforeHold: undefined });
                    setHeld('released');
                  } else setHoldOpen(true);
                }}
              >
                <Icon name={onHold ? 'play' : 'pause'} size={22} /> {onHold ? 'Release hold' : 'Hold / stop order'}
              </button>
            </>
          )}
          <button className="btn btn-outline btn-block btn-lg" onClick={() => go({ name: 'receipt', orderId: order.id, context: 'history' })}>
            <Icon name="printer" size={22} /> Reprint receipt
          </button>
        </div>
      </div>

      <Modal
        open={pwOpen}
        onClose={() => setPwOpen(false)}
        tone="neutral"
        icon="lock"
        title="Manager password required"
        actions={
          <>
            <button className="btn btn-red" type="submit" form="pw-form">
              Confirm
            </button>
            <button className="btn btn-outline" onClick={() => setPwOpen(false)}>
              Cancel
            </button>
          </>
        }
      >
        <form
          id="pw-form"
          onSubmit={(e) => {
            e.preventDefault();
            setPwOpen(false);
            if (pw === user?.password) go({ name: 'refund', orderId: order.id });
            else setPwWrong(true);
          }}
        >
          <input className="input input-secret modal-input" type="password" aria-label="Manager password" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} />
        </form>
      </Modal>

      <Modal
        open={pwWrong}
        onClose={() => setPwWrong(false)}
        tone="danger"
        icon="x"
        title="Incorrect password"
        message="The password you entered is incorrect. Please try again."
        actions={
          <>
            <button
              className="btn btn-red"
              onClick={() => {
                setPwWrong(false);
                setPw('');
                setPwOpen(true);
              }}
            >
              Try Again
            </button>
            <button className="btn btn-outline" onClick={() => setPwWrong(false)}>
              Cancel
            </button>
          </>
        }
      />

      <Modal
        open={holdOpen}
        onClose={() => setHoldOpen(false)}
        tone="warning"
        title="Stop this order?"
        message="The kitchen will be notified and the order will be put on hold."
        actions={
          <>
            <button
              className="btn btn-orange"
              onClick={() => {
                updateOrder(order.id, { status: 'On Hold', statusBeforeHold: order.status });
                setHoldOpen(false);
                setHeld('held');
              }}
            >
              Hold Order
            </button>
            <button className="btn btn-outline" onClick={() => setHoldOpen(false)}>
              Cancel
            </button>
          </>
        }
      />

      <Modal
        open={!!held}
        tone="success"
        title={held === 'held' ? 'Order on hold' : 'Hold released'}
        message={held === 'held' ? `Order #${order.id} was paused and the kitchen has been notified.` : `Order #${order.id} is back in the kitchen queue.`}
        actions={
          <button className="btn btn-green" onClick={() => go({ name: 'orders', scope: backScope })}>
            Back to Orders
          </button>
        }
      />
    </Screen>
  );
}

const REASONS = ['Wrong order delivered', 'Late delivery', 'Quality issue', 'Missing items', 'Customer cancelled', 'Other'];

export function IssueRefund({ orderId }: { orderId: number }) {
  const { data, go, user, addRefund } = useStore();
  const order = data.orders.find((o) => o.id === orderId);
  const [full, setFull] = useState(true);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState(REASONS[0]!);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<number | null>(null);
  const [done, setDone] = useState<number | null>(null);

  if (!order || user?.role !== 'manager') return null;
  const refundable = order.total - refundedOf(order);
  const cash = order.payment.method === 'cash';
  const target = cash ? 'cash to the customer' : paymentLabel(order.payment);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const cents = full ? refundable : parseMoney(amount);
    if (!Number.isFinite(cents) || cents <= 0) return setError('Enter an amount greater than $0.00.');
    if (cents > refundable) return setError(`The most you can refund is ${money(refundable)}.`);
    setError(null);
    setConfirm(cents);
  };

  return (
    <Screen
      header={<Header title="Issue Refund" />}
      footer={
        <>
          <BackButton onClick={() => go({ name: 'orderDetail', orderId: order.id })} />
          <CancelButton onClick={() => go({ name: 'orderDetail', orderId: order.id })} />
          <span className="foot-spacer" />
          <button className="btn btn-red btn-foot btn-xwide" type="submit" form="refund-form">
            Confirm refund
          </button>
        </>
      }
    >
      <form id="refund-form" className="card form-card refund-card" onSubmit={submit} noValidate>
        <h2 className="card-h2">
          Refund · Order #{order.id} · Paid {money(order.total)}
        </h2>
        {refundable < order.total && <p className="muted">Already refunded {money(order.total - refundable)}. {money(refundable)} remaining.</p>}
        <div className="seg mt-20">
          <button type="button" className={`pill pill-wide ${full ? 'active' : ''}`} onClick={() => (setFull(true), setError(null))}>
            Full refund
          </button>
          <button type="button" className={`pill pill-wide ${!full ? 'active' : ''}`} onClick={() => (setFull(false), setAmount(''), setError(null))}>
            Partial refund
          </button>
        </div>
        <label className="field-label mt-28" htmlFor="rf-amount">
          Refund amount
        </label>
        <input
          id="rf-amount"
          className={`input input-amount ${error ? 'error' : ''}`}
          value={full ? money(refundable) : amount}
          readOnly={full}
          inputMode="decimal"
          placeholder="$0.00"
          onChange={(e) => (setAmount(e.target.value), setError(null))}
        />
        {error && <p className="field-error">{error}</p>}
        <label className="field-label mt-28" htmlFor="rf-reason">
          Reason
        </label>
        <select id="rf-reason" className="input select" value={reason} onChange={(e) => setReason(e.target.value)}>
          {REASONS.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
        <label className="field-label mt-28" htmlFor="rf-notes">
          Notes (optional)
        </label>
        <input id="rf-notes" className="input" placeholder="Add a note…" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </form>

      <Modal
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        tone="question"
        title={`Refund ${money(confirm ?? 0)}?`}
        message={cash ? `${money(confirm ?? 0)} will be returned as cash for Order #${order.id}.` : `${target} will be refunded for Order #${order.id}.`}
        actions={
          <>
            <button
              className="btn btn-red"
              onClick={() => {
                if (confirm === null) return;
                addRefund(order.id, { amount: confirm, reason, notes: notes.trim(), at: Date.now(), by: user.name });
                setDone(confirm);
                setConfirm(null);
              }}
            >
              Yes, Refund
            </button>
            <button className="btn btn-outline" onClick={() => setConfirm(null)}>
              Go Back
            </button>
          </>
        }
      />

      <Modal
        open={done !== null}
        tone="success"
        title="Refund issued"
        message={`${money(done ?? 0)} refunded to ${cash ? 'the customer in cash' : target}. Order #${order.id} marked ${(done ?? 0) >= refundable ? 'Refunded' : 'Partially Refunded'}.`}
        actions={
          <button className="btn btn-green" onClick={() => go({ name: 'orders', scope: 'all' })}>
            Back to Orders
          </button>
        }
      />
    </Screen>
  );
}

export function MenuAdmin() {
  const { data, go, saveMenuItem } = useStore();
  const items = [...data.menu].sort((a, b) => CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category));
  return (
    <Screen
      header={<Header title="Menu Management" />}
      footer={
        <>
          <BackButton onClick={() => go({ name: 'dashboard' })} />
          <span className="foot-spacer" />
          <button className="btn btn-green btn-foot btn-xwide" onClick={() => go({ name: 'menuEdit' })}>
            <Icon name="plus" size={22} /> Add new item
          </button>
        </>
      }
    >
      <div className="card table-card">
        <table className="table">
          <thead>
            <tr>
              <th>Item</th>
              <th>Category</th>
              <th>Price</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {items.map((m) => (
              <tr key={m.id}>
                <td>{m.name}</td>
                <td>{m.category}</td>
                <td>{money(m.price)}</td>
                <td>
                  <span className={`status ${m.available ? 'st-green' : 'st-gray'}`}>{m.available ? 'Available' : 'Hidden'}</span>
                </td>
                <td>
                  <span className="row-actions">
                    <button className="text-action" onClick={() => go({ name: 'menuEdit', itemId: m.id })}>
                      <Icon name="pencil" size={18} /> Edit
                    </button>
                    <button className="text-action" onClick={() => saveMenuItem({ ...m, available: !m.available })}>
                      <Icon name={m.available ? 'hide' : 'show'} size={18} /> {m.available ? 'Hide' : 'Show'}
                    </button>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Screen>
  );
}

const DEFAULT_ART: Record<Category, ArtKey> = { Pizzas: 'cheese', Sides: 'breadsticks', Drinks: 'cola', Desserts: 'cookie' };

export function MenuEdit({ itemId }: { itemId?: string }) {
  const { data, go, saveMenuItem } = useStore();
  const existing = data.menu.find((m) => m.id === itemId);
  const [name, setName] = useState(existing?.name ?? '');
  const [category, setCategory] = useState<Category>(existing?.category ?? 'Pizzas');
  const [price, setPrice] = useState(existing ? money(existing.price) : '');
  const [available, setAvailable] = useState(existing?.available ?? true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState<MenuItem | null>(null);

  const art = existing && existing.category === category ? existing.art : DEFAULT_ART[category];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const cents = parseMoney(price);
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = 'Item name is required.';
    else if (data.menu.some((m) => m.id !== existing?.id && m.name.toLowerCase() === name.trim().toLowerCase())) errs.name = 'An item with this name already exists.';
    if (!Number.isFinite(cents) || cents <= 0) errs.price = 'Enter a price like $12.99.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaved(saveMenuItem({ ...existing, id: existing?.id, name: name.trim(), category, price: cents, available, art }));
  };

  return (
    <Screen
      header={<Header title={existing ? 'Edit Menu Item' : 'Add Menu Item'} />}
      footer={
        <>
          <BackButton onClick={() => go({ name: 'menuAdmin' })} />
          <CancelButton onClick={() => go({ name: 'menuAdmin' })} />
          <span className="foot-spacer" />
          <button className="btn btn-green btn-foot btn-xwide" type="submit" form="menu-form">
            Save item
          </button>
        </>
      }
    >
      <div className="menu-edit">
        <form id="menu-form" className="card form-card" onSubmit={submit} noValidate>
          <label className="field-label" htmlFor="me-name">
            Item name
          </label>
          <input id="me-name" className={`input ${errors.name ? 'error' : ''}`} value={name} autoFocus onChange={(e) => (setName(e.target.value), setErrors({ ...errors, name: '' }))} />
          {errors.name && <p className="field-error">{errors.name}</p>}

          <label className="field-label mt-28" htmlFor="me-cat">
            Category
          </label>
          <select id="me-cat" className="input select" value={category} onChange={(e) => setCategory(e.target.value as Category)}>
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>

          <div className="form-2 mt-28">
            <div>
              <label className="field-label" htmlFor="me-price">
                Price{category === 'Pizzas' && <span className="label-note"> (medium)</span>}
              </label>
              <input
                id="me-price"
                className={`input ${errors.price ? 'error' : ''}`}
                inputMode="decimal"
                placeholder="$0.00"
                value={price}
                onChange={(e) => (setPrice(e.target.value), setErrors({ ...errors, price: '' }))}
                onBlur={() => Number.isFinite(parseMoney(price)) && setPrice(money(parseMoney(price)))}
              />
              {errors.price && <p className="field-error">{errors.price}</p>}
            </div>
            <div>
              <span className="field-label">Available</span>
              <button type="button" role="switch" aria-checked={available} className={`switch ${available ? 'on' : ''}`} onClick={() => setAvailable(!available)}>
                <span className="switch-text">{available ? 'ON' : 'OFF'}</span>
                <span className="switch-knob" />
              </button>
            </div>
          </div>
        </form>
        <div className="card preview-card">
          <div className="preview-circle">
            <ItemArt art={art} size={360} />
          </div>
          <div className="muted preview-label">Preview</div>
        </div>
      </div>

      <Modal
        open={!!saved}
        tone="success"
        title="Menu updated"
        message={saved?.available ? `${saved?.name} was saved and is live on the menu.` : `${saved?.name} was saved and is hidden from the menu.`}
        actions={
          <button className="btn btn-green" onClick={() => go({ name: 'menuAdmin' })}>
            Back to Menu List
          </button>
        }
      />
    </Screen>
  );
}
