import { useState, type FormEvent } from 'react';
import { useLoad, useStore } from '../store';
import { ApiError } from '../lib/api';
import { clock, displayName, isToday, lineOptions, money, orderLabel, parseMoney, shortDate, statusLabel, when } from '../lib/format';
import { BackButton, CancelButton, Header, LoadError, Loading, Modal, Screen, StatusText } from '../components/Layout';
import { FoodPhoto } from '../components/FoodArt';
import { photoToDataUrl } from '../lib/image';
import { DEFAULT_ART, lookFor } from '../data/menuLooks';
import { Icon } from '../components/Icon';
import { CATEGORIES, type Category, type MenuItem, type OrderStatus } from '../types';

/** Moves a live order along; Cancelled is offered separately. */
const NEXT_STATUSES: OrderStatus[] = ['PLACED', 'PREPARING', 'READY', 'COMPLETED'];


export function OrderHistory({ scope, refundHint }: { scope: 'today' | 'all'; refundHint?: boolean }) {
  const { go, user, listOrders, customerName } = useStore();
  const orders = useLoad(listOrders, []);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<number | null>(null);
  const manager = user?.role === 'manager';

  const q = query.trim().toLowerCase();
  const rows = (orders.data ?? [])
    .filter((o) => scope === 'all' || isToday(o.readyAt))
    .filter((o) => !q || String(o.id).includes(q) || customerName(o.customerId).toLowerCase().includes(q))
    .sort((a, b) => b.id - a.id);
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
        <button className="pill pill-icon" onClick={orders.reload} aria-label="Refresh orders" title="Refresh">
          <Icon name="undo" size={18} /> Refresh
        </button>
      </div>
      {orders.error && <LoadError message={orders.error} onRetry={orders.reload} />}
      <div className="card table-card">
        <table className="table">
          <thead>
            <tr>
              <th>Order #</th>
              <th>Customer</th>
              <th>Type</th>
              <th>Total</th>
              <th>Status</th>
              <th>Ready by</th>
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
                <td>{customerName(o.customerId)}</td>
                <td>{o.type === 'pickup' ? 'Pickup' : 'Delivery'}</td>
                <td>{money(o.total)}</td>
                <td>
                  <StatusText status={orderLabel(o)} />
                </td>
                <td>{when(o.readyAt)}</td>
              </tr>
            ))}
            {orders.loading && !orders.data && (
              <tr>
                <td colSpan={6}>
                  <Loading text="Loading orders…" />
                </td>
              </tr>
            )}
            {orders.data && rows.length === 0 && (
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
  const store = useStore();
  const { go, user, getOrder, setOrderStatus, pay, verifyPassword, fail } = store;
  const detail = useLoad(() => getOrder(orderId), [orderId]);
  const manager = user?.role === 'manager';
  const [pwOpen, setPwOpen] = useState(false);
  const [pw, setPw] = useState('');
  const [pwWrong, setPwWrong] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cashOpen, setCashOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const backScope = manager ? 'all' : 'today';

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      detail.reload();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  if (!detail.data) {
    return (
      <Screen header={<Header title="Order Details" />} footer={<BackButton onClick={() => go({ name: 'orders', scope: backScope })} />}>
        {detail.error ? <LoadError message={detail.error} onRetry={detail.reload} /> : <Loading text="Loading order…" />}
      </Screen>
    );
  }

  const order = detail.data;
  const customer = store.customer(order.customerId);
  const label = orderLabel(order);
  const cancelled = order.status === 'CANCELLED';
  const refundable = !!order.payment && !order.payment.refunded;
  const chipTone = label === 'Refunded' || cancelled ? 'red' : label === 'Cash Due' || order.status === 'PLACED' || order.status === 'PREPARING' ? 'orange' : 'green';
  const p = order.payment;

  return (
    <Screen header={<Header title="Order Details" />} footer={<BackButton onClick={() => go({ name: 'orders', scope: backScope })} />}>
      <div className="detail-layout">
        <section className="card detail-card">
          <div className="detail-head">
            <h1>Order #{order.id}</h1>
            <span className={`chip chip-${chipTone}`}>{label}</span>
          </div>
          <p className="detail-sub">
            {customer?.name ?? `Customer #${order.customerId}`} · {order.type === 'pickup' ? 'Pickup' : 'Delivery'}
            {order.type === 'delivery' && customer && ` · ${customer.address.split(',')[0]}`}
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
                    <td>{l.category === 'Pizzas' ? `${displayName(l.name)} (${lineOptions(l).split(' · ').join(', ')})` : l.size ? `${l.size} ${l.name}` : l.name}</td>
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
                Kitchen: {statusLabel(order.status)} · Ready by {shortDate(order.readyAt)}, {clock(order.readyAt)}
              </div>
              <div>
                {p ? `Paid ${p.method === 'cash' ? 'in cash' : 'by card'} · ${money(p.amount)} · ${when(p.paidAt)}` : cancelled ? 'Not paid' : `Cash due: ${money(order.total)}`}
              </div>
              {p?.refunded && <div className="red">Refunded {money(p.amount)}</div>}
            </div>
            <div className="detail-total">
              Total <span>{money(order.total)}</span>
            </div>
          </div>
        </section>

        <div className="detail-actions">
          {!cancelled && (
            <div className="status-picker" role="group" aria-label="Kitchen status">
              <div className="field-label">Kitchen status</div>
              <div className="opt-row cols-2">
                {NEXT_STATUSES.map((s) => (
                  <button key={s} className={`pill ${order.status === s ? 'active' : ''}`} disabled={busy || order.status === s} onClick={() => act(() => setOrderStatus(order.id, s))}>
                    {statusLabel(s)}
                  </button>
                ))}
              </div>
            </div>
          )}
          {!p && !cancelled && (
            <button className="btn btn-green btn-block btn-lg" disabled={busy} onClick={() => setCashOpen(true)}>
              <Icon name="dollar" size={24} /> Record cash payment
            </button>
          )}
          {manager && (
            <button
              className="btn btn-red btn-block btn-lg"
              disabled={!refundable || busy}
              onClick={() => {
                setPw('');
                setPwOpen(true);
              }}
            >
              <Icon name="card" size={24} /> {p?.refunded ? 'Fully refunded' : refundable ? 'Issue refund' : 'Nothing to refund'}
            </button>
          )}
          {!cancelled && order.status !== 'COMPLETED' && (
            <button className="btn btn-outline btn-block btn-lg" disabled={busy} onClick={() => setCancelOpen(true)}>
              <Icon name="x" size={22} /> Cancel order
            </button>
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
          onSubmit={async (e) => {
            e.preventDefault();
            setPwOpen(false);
            try {
              if (await verifyPassword(pw)) go({ name: 'refund', orderId: order.id });
              else setPwWrong(true);
            } catch (err) {
              fail(err);
            }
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
        open={cashOpen}
        onClose={() => setCashOpen(false)}
        tone="question"
        title={`Collect ${money(order.total)} cash?`}
        message={`Record that the customer paid ${money(order.total)} in cash for Order #${order.id}.`}
        actions={
          <>
            <button
              className="btn btn-green"
              onClick={() => {
                setCashOpen(false);
                act(() => pay(order.id, 'CASH'));
              }}
            >
              Cash Received
            </button>
            <button className="btn btn-outline" onClick={() => setCashOpen(false)}>
              Go Back
            </button>
          </>
        }
      />

      <Modal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        tone="warning"
        title="Cancel this order?"
        message={p && !p.refunded ? 'The kitchen will stop the order. It was already paid, so a manager should also issue a refund.' : 'The kitchen will stop the order.'}
        actions={
          <>
            <button
              className="btn btn-orange"
              onClick={() => {
                setCancelOpen(false);
                act(() => setOrderStatus(order.id, 'CANCELLED'));
              }}
            >
              Cancel Order
            </button>
            <button className="btn btn-outline" onClick={() => setCancelOpen(false)}>
              Keep Order
            </button>
          </>
        }
      />
    </Screen>
  );
}

export function IssueRefund({ orderId }: { orderId: number }) {
  const store = useStore();
  const { go, user, getOrder, refund, fail } = store;
  const detail = useLoad(() => getOrder(orderId), [orderId]);
  const [confirm, setConfirm] = useState(false);
  const [done, setDone] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  if (user?.role !== 'manager') return null;
  const back = () => go({ name: 'orderDetail', orderId });

  if (!detail.data) {
    return (
      <Screen header={<Header title="Issue Refund" />} footer={<BackButton onClick={back} />}>
        {detail.error ? <LoadError message={detail.error} onRetry={detail.reload} /> : <Loading text="Loading order…" />}
      </Screen>
    );
  }

  const order = detail.data;
  const p = order.payment;
  const amount = p?.amount ?? 0;
  const cash = p?.method === 'cash';
  const canRefund = !!p && !p.refunded;

  return (
    <Screen
      header={<Header title="Issue Refund" />}
      footer={
        <>
          <BackButton onClick={back} />
        </>
      }
    >
      <form
        className="card form-card refund-card"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          if (canRefund) setConfirm(true);
        }}
      >
        <h2 className="card-h2">
          Refund · Order #{order.id} · Paid {money(amount)}
        </h2>
        {!canRefund && <p className="field-error">{p?.refunded ? 'This order was already refunded.' : 'This order has not been paid, so there is nothing to refund.'}</p>}
        <label className="field-label mt-28" htmlFor="rf-amount">
          Refund amount (full payment)
        </label>
        <input id="rf-amount" className="input input-amount" value={money(amount)} readOnly />
        <p className="muted mt-20">
          The full payment is returned {cash ? 'in cash' : 'to the card'}. Order #{order.id} stays in history marked Refunded.
        </p>
        <div className="refund-actions">
          <button type="submit" className="btn btn-red btn-xwide" disabled={!canRefund || busy}>
            Confirm refund
          </button>
          <button type="button" className="btn btn-outline" onClick={back}>
            Keep order
          </button>
        </div>
      </form>

      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        tone="question"
        title={`Refund ${money(amount)}?`}
        message={cash ? `${money(amount)} will be returned as cash for Order #${order.id}.` : `${money(amount)} will be refunded to the card for Order #${order.id}.`}
        actions={
          <>
            <button
              className="btn btn-red"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await refund(order.id);
                  setConfirm(false);
                  setDone(amount);
                } catch (e) {
                  setConfirm(false);
                  fail(e instanceof ApiError && e.status === 409 ? new Error('This order was already refunded.') : e);
                } finally {
                  setBusy(false);
                }
              }}
            >
              Yes, Refund
            </button>
            <button className="btn btn-outline" onClick={() => setConfirm(false)}>
              Go Back
            </button>
          </>
        }
      />

      <Modal
        open={done !== null}
        tone="success"
        title="Refund issued"
        message={`${money(done ?? 0)} refunded ${cash ? 'to the customer in cash' : 'to the card'}. Order #${order.id} marked Refunded.`}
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
  const { menu, menuStatus, reloadMenu, go, setAvailable, deleteMenuItem, fail } = useStore();
  const [removing, setRemoving] = useState<MenuItem | null>(null);
  const items = [...menu].sort((a, b) => CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category) || a.name.localeCompare(b.name));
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
      {menuStatus === 'error' && <LoadError message="Couldn't load the menu from the server." onRetry={() => reloadMenu().catch(fail)} />}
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
                <td>
                  <span className="admin-item">
                    <span className="admin-thumb">
                      <FoodPhoto src={m.image} art={m.art} alt="" size={48} />
                    </span>
                    {m.name}
                  </span>
                </td>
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
                    <button className="text-action" onClick={() => setAvailable(m.id, !m.available)}>
                      <Icon name={m.available ? 'hide' : 'show'} size={18} /> {m.available ? 'Hide' : 'Show'}
                    </button>
                    <button className="text-action" onClick={() => setRemoving(m)}>
                      <Icon name="trash" size={18} /> Delete
                    </button>
                  </span>
                </td>
              </tr>
            ))}
            {menuStatus === 'loading' && items.length === 0 && (
              <tr>
                <td colSpan={5}>
                  <Loading text="Loading menu…" />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Modal
        open={!!removing}
        onClose={() => setRemoving(null)}
        tone="danger"
        icon="alert"
        title={`Delete ${removing?.name}?`}
        message="It is removed from the menu for everyone. Past orders keep their item names."
        actions={
          <>
            <button
              className="btn btn-red"
              onClick={async () => {
                const m = removing;
                setRemoving(null);
                if (m) await deleteMenuItem(m.id).catch(fail);
              }}
            >
              Yes, Delete
            </button>
            <button className="btn btn-outline" onClick={() => setRemoving(null)}>
              Cancel
            </button>
          </>
        }
      />
    </Screen>
  );
}

export function MenuEdit({ itemId }: { itemId?: string }) {
  const { menu, go, saveMenuItem, fail } = useStore();
  const existing = menu.find((m) => m.id === itemId);
  const [name, setName] = useState(existing?.name ?? '');
  const [category, setCategory] = useState<Category>(existing?.category ?? 'Pizzas');
  const [price, setPrice] = useState(existing ? money(existing.price) : '');
  const [available, setAvailableState] = useState(existing?.available ?? true);
  const [image, setImage] = useState(existing?.image);
  const [touchedImage, setTouchedImage] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState<MenuItem | null>(null);
  const [busy, setBusy] = useState(false);

  // New items pick up a bundled photo from their name until the manager chooses one.
  const shownImage = touchedImage || existing ? image : lookFor(name, category).image;
  const art = existing && existing.category === category ? existing.art : name ? lookFor(name, category).art : DEFAULT_ART[category];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const cents = parseMoney(price);
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = 'Item name is required.';
    else if (menu.some((m) => m.id !== existing?.id && m.name.toLowerCase() === name.trim().toLowerCase())) errs.name = 'An item with this name already exists.';
    if (!Number.isFinite(cents) || cents <= 0) errs.price = 'Enter a price like $12.99.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      setSaved(await saveMenuItem({ id: existing?.id, name: name.trim(), category, price: cents, available, image: shownImage }));
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      header={<Header title={existing ? 'Edit Menu Item' : 'Add Menu Item'} />}
      footer={
        <>
          <BackButton onClick={() => go({ name: 'menuAdmin' })} />
          <CancelButton onClick={() => go({ name: 'menuAdmin' })} />
          <span className="foot-spacer" />
          <button className="btn btn-green btn-foot btn-xwide" type="submit" form="menu-form" disabled={busy}>
            {busy ? 'Saving…' : 'Save item'}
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
                Price{(category === 'Pizzas' || category === 'Drinks') && <span className="label-note"> (small)</span>}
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
              <button type="button" role="switch" aria-checked={available} className={`switch ${available ? 'on' : ''}`} onClick={() => setAvailableState(!available)}>
                <span className="switch-text">{available ? 'ON' : 'OFF'}</span>
                <span className="switch-knob" />
              </button>
            </div>
          </div>
        </form>
        <div className="card preview-card">
          <div className="preview-circle">
            <FoodPhoto key={shownImage ?? art} src={shownImage} art={art} alt={name || 'New item'} size={360} />
          </div>
          <div className="photo-actions">
            <label className="btn btn-outline btn-foot">
              <Icon name="upload" size={20} /> {shownImage ? 'Change photo' : 'Upload photo'}
              <input
                type="file"
                accept="image/*"
                className="visually-hidden"
                aria-label="Upload photo"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  try {
                    setImage(await photoToDataUrl(file));
                    setTouchedImage(true);
                    setErrors((er) => ({ ...er, image: '' }));
                  } catch (err) {
                    setErrors((er) => ({ ...er, image: (err as Error).message }));
                  }
                }}
              />
            </label>
            {shownImage && (
              <button
                type="button"
                className="btn btn-soft btn-foot"
                onClick={() => {
                  setImage(undefined);
                  setTouchedImage(true);
                }}
              >
                <Icon name="trash" size={20} /> Remove
              </button>
            )}
          </div>
          {errors.image && <p className="field-error center">{errors.image}</p>}
          <div className="muted preview-label">{shownImage ? 'Photo preview (saved on this computer)' : 'No photo yet — showing a drawing'}</div>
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
