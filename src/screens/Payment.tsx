import { useEffect, useState, type FormEvent } from 'react';
import { useLoad, useStore } from '../store';
import { ApiError } from '../lib/api';
import { cardBrand, cardLabel, clock, digitsOnly, formatPhone, lineOptions, lineShort, money } from '../lib/format';
import { BackButton, CancelButton, CancelOrderModal, Header, LoadError, Loading, Modal, Screen } from '../components/Layout';
import { Icon, type IconName } from '../components/Icon';
import { TotalsCard, useQuote } from './Ordering';
import type { Customer, OrderDetail, OrderType, PaymentMethod } from '../types';

function Processing({ title, sub }: { title: string; sub: string }) {
  return (
    <Screen header={<Header step={3} hideUser />}>
      <div className="processing">
        <div className="spinner" aria-hidden="true" />
        <h1>{title}</h1>
        <p>{sub}</p>
      </div>
    </Screen>
  );
}

/**
 * Saves the order (POST /api/orders), then for card payments records the payment
 * (POST /api/payments). Cash orders are paid later from Order Details.
 */
function usePaymentRunner() {
  const { placeOrder, pay, finishDraft, draft, go, fail } = useStore();
  const [busy, setBusy] = useState(false);

  const run = async (method: PaymentMethod, approved: boolean, onDecline: () => void) => {
    if (!draft) return;
    const type = draft.type;
    setBusy(true);
    try {
      const { orderId, total } = await placeOrder();
      if (method !== 'cash') await pay(orderId, 'CARD', approved);
      finishDraft();
      go({ name: 'approved', orderId, total, type, cash: method === 'cash' });
    } catch (e) {
      setBusy(false);
      if (e instanceof ApiError && e.status === 402) onDecline();
      else fail(e);
    }
  };
  return { busy, run };
}

/** Sends the cashier back to the cart when there is nothing to pay for. */
function useEmptyCartGuard() {
  const { draft, go } = useStore();
  const empty = !draft || draft.lines.length === 0;
  useEffect(() => {
    if (empty) go({ name: 'cart' });
  }, [empty, go]);
}

export function PayMethod() {
  const store = useStore();
  const { draft, go } = store;
  const customer = store.customer(draft?.customerId);
  const [method, setMethod] = useState<PaymentMethod>('card');
  const [cancelOpen, setCancelOpen] = useState(false);
  const { busy, run } = usePaymentRunner();
  const { totals } = useQuote(draft);

  useEmptyCartGuard();
  if (!draft || draft.lines.length === 0) return null;
  if (busy) return method === 'cash' ? <Processing title="Sending order…" sub="Sending the ticket to the kitchen." /> : <Processing title="Processing payment…" sub="Please do not close this window." />;

  const options: { id: PaymentMethod; icon: IconName; title: string; sub: string }[] = [
    { id: 'card', icon: 'card', title: 'Credit / Debit Card', sub: 'Visa · Mastercard · Amex' },
    ...(customer?.cardType ? [{ id: 'cardOnFile' as const, icon: 'bookmark' as IconName, title: 'Card on File', sub: `${cardLabel(customer.cardType)} charge account` }] : []),
    { id: 'cash', icon: 'dollar', title: 'Cash', sub: draft.type === 'pickup' ? 'Pay at pickup' : 'Pay at pickup / delivery' },
  ];

  const next = () => {
    if (method === 'card') go({ name: 'payCard' });
    else run(method, true, () => {});
  };

  return (
    <Screen
      header={<Header step={3} onHome={() => setCancelOpen(true)} />}
      footer={
        <>
          <BackButton onClick={() => go({ name: 'cart' })} />
          <CancelButton onClick={() => setCancelOpen(true)} />
        </>
      }
    >
      <h1 className="page-h2">Select payment method</h1>
      <div className="pay-layout">
        <div className="pay-options" role="radiogroup" aria-label="Payment method">
          {options.map((o) => (
            <button key={o.id} role="radio" aria-checked={method === o.id} className={`pay-option ${method === o.id ? 'active' : ''}`} onClick={() => setMethod(o.id)}>
              <span className="pay-icon">
                <Icon name={o.icon} size={34} />
              </span>
              <span className="pay-text">
                <span className="pay-title">{o.title}</span>
                <span className="pay-sub">{o.sub}</span>
              </span>
              <span className="radio-dot">{method === o.id && <Icon name="check" size={16} stroke={3} />}</span>
            </button>
          ))}
        </div>
        <div className="pay-side">
          <TotalsCard {...totals} showFee={draft.type === 'delivery'} />
          <button className="btn btn-green btn-block btn-lg" onClick={next}>
            {method === 'cash' ? 'Send to kitchen' : method === 'cardOnFile' ? `Charge ${money(totals.total)}` : 'Continue'} <Icon name="arrowRight" size={22} />
          </button>
        </div>
      </div>
      <CancelOrderModal open={cancelOpen} onClose={() => setCancelOpen(false)} />
    </Screen>
  );
}

function validExpiry(v: string): boolean {
  const m = v.match(/^(\d{2})\s*\/\s*(\d{2})$/);
  if (!m) return false;
  const month = Number(m[1]);
  const year = 2000 + Number(m[2]);
  if (month < 1 || month > 12) return false;
  const now = new Date();
  return year > now.getFullYear() || (year === now.getFullYear() && month >= now.getMonth() + 1);
}

export function PayCard() {
  const store = useStore();
  const { draft, go, cancelDraft } = store;
  const customer = store.customer(draft?.customerId);
  const [f, setF] = useState({ number: '', name: customer?.name ?? '', expiry: '', cvv: '', zip: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [declined, setDeclined] = useState(false);
  const [declineBanner, setDeclineBanner] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const { busy, run } = usePaymentRunner();
  const { totals } = useQuote(draft);

  useEmptyCartGuard();
  if (!draft || draft.lines.length === 0) return null;
  if (busy) return <Processing title="Processing payment…" sub="Please do not close this window." />;

  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => {
    let v = e.target.value;
    if (k === 'number') v = digitsOnly(v).slice(0, 19).replace(/(\d{4})(?=\d)/g, '$1 ');
    if (k === 'expiry') {
      const d = digitsOnly(v).slice(0, 4);
      v = d.length > 2 ? `${d.slice(0, 2)} / ${d.slice(2)}` : d;
    }
    if (k === 'cvv') v = digitsOnly(v).slice(0, 4);
    if (k === 'zip') v = digitsOnly(v).slice(0, 5);
    setF({ ...f, [k]: v });
    setErrors({ ...errors, [k]: '' });
    setDeclineBanner(false);
  };

  const pay = (e?: FormEvent) => {
    e?.preventDefault();
    const errs: Record<string, string> = {};
    const num = digitsOnly(f.number);
    if (num.length < 13) errs.number = 'Enter a valid card number.';
    if (!f.name.trim()) errs.name = 'Enter the name on the card.';
    if (!validExpiry(f.expiry)) errs.expiry = 'Use MM / YY, not expired.';
    if (f.cvv.length < 3) errs.cvv = '3–4 digits.';
    if (f.zip.length !== 5) errs.zip = '5-digit ZIP.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setDeclineBanner(false);
    // There is no real card processor: a number ending in 0002 is sent as not approved.
    run('card', !num.endsWith('0002'), () => {
      setDeclined(true);
      setDeclineBanner(true);
    });
  };

  const field = (k: keyof typeof f, label: string, props: Record<string, unknown> = {}) => (
    <div className="form-field">
      <label className="field-label" htmlFor={`pc-${k}`}>
        {label}
      </label>
      <input id={`pc-${k}`} className={`input ${errors[k] || (k === 'number' && declineBanner) ? 'error' : ''}`} value={f[k]} onChange={set(k)} {...props} />
      {errors[k] && <p className="field-error">{errors[k]}</p>}
    </div>
  );

  const brand = digitsOnly(f.number).length >= 2 ? cardBrand(f.number) : null;

  return (
    <Screen
      header={<Header step={3} onHome={() => setCancelOpen(true)} />}
      footer={
        <>
          <BackButton onClick={() => go({ name: 'payMethod' })} />
          <CancelButton onClick={() => setCancelOpen(true)} />
        </>
      }
    >
      <div className="pay-layout">
        <form className="card form-card card-form" onSubmit={pay} noValidate>
          {field('number', brand ? `Card number · ${brand}` : 'Card number', { inputMode: 'numeric', autoComplete: 'cc-number', placeholder: '1234 5678 9012 3456', autoFocus: true })}
          {field('name', 'Name on card', { autoComplete: 'cc-name' })}
          <div className="form-2">
            {field('expiry', 'Expiry', { inputMode: 'numeric', autoComplete: 'cc-exp', placeholder: 'MM / YY' })}
            {field('cvv', 'CVV', { type: 'password', inputMode: 'numeric', autoComplete: 'cc-csc' })}
          </div>
          <div className="form-2 align-end">
            {field('zip', 'Billing ZIP', { inputMode: 'numeric', autoComplete: 'postal-code' })}
            <div className="secure-note">
              <Icon name="lock" size={22} /> Secure, encrypted payment
            </div>
          </div>
          {declineBanner && (
            <div className="alert mt-20" role="alert">
              <Icon name="xCircle" size={24} /> Payment declined — card was not accepted.
            </div>
          )}
          <button type="submit" hidden />
        </form>
        <div className="pay-side">
          <TotalsCard {...totals} showFee={draft.type === 'delivery'} />
          <button className="btn btn-green btn-block btn-lg" onClick={() => pay()}>
            Pay {money(totals.total)}
          </button>
        </div>
      </div>

      <Modal
        open={declined}
        onClose={() => setDeclined(false)}
        tone="danger"
        icon="x"
        title="Payment declined"
        message="The card was declined. Try again with the same or a different method."
        actions={
          <>
            <button
              className="btn btn-red btn-third"
              onClick={() => {
                setDeclined(false);
                pay();
              }}
            >
              Try Again
            </button>
            <button className="btn btn-outline btn-third" onClick={() => go({ name: 'payMethod' })}>
              Change Method
            </button>
            <button
              className="btn btn-soft btn-third"
              onClick={() => {
                cancelDraft();
                go({ name: 'dashboard' });
              }}
            >
              Cancel Order
            </button>
          </>
        }
      />
      <CancelOrderModal open={cancelOpen} onClose={() => setCancelOpen(false)} />
    </Screen>
  );
}

export function Approved({ orderId, total, type, cash }: { orderId: number; total: number; type: OrderType; cash: boolean }) {
  const { go } = useStore();
  return (
    <Screen header={<Header step={4} onHome={() => go({ name: 'dashboard' })} />}>
      <div className="approved">
        <div className="approved-ring">
          <div className="approved-dot">
            <Icon name="check" size={76} stroke={2.6} />
          </div>
        </div>
        <h1>{cash ? 'Order sent to kitchen' : 'Payment approved'}</h1>
        <p>
          Order #{orderId} · {money(total)} · {type === 'pickup' ? 'Pickup' : 'Delivery'}
          {cash && ' · Cash due'}
        </p>
        <button className="btn btn-green btn-lg btn-print" onClick={() => go({ name: 'receipt', orderId, context: 'checkout' })}>
          <Icon name="printer" size={24} /> Print receipt
        </button>
      </div>
    </Screen>
  );
}

const RULE = '------------------------------';
const dollars = (cents: number) => (cents / 100).toFixed(2);

/**
 * The backend only makes receipts for paid orders. For a cash order that is not paid yet,
 * build the same layout here with the amount due.
 */
export function amountDueReceipt(order: OrderDetail, customer?: Customer): string {
  const out = ["JAPA POHN'S PIZZA", RULE, `Order #: ${order.id}`];
  out.push(`Customer: ${customer?.name ?? `#${order.customerId}`}`);
  if (customer) out.push(`Phone: ${formatPhone(customer.phone)}`);
  out.push(`Order Type: ${order.type.toUpperCase()}`);
  if (order.type === 'delivery' && customer) out.push(`Address: ${customer.address}`);
  out.push(RULE);
  for (const l of order.lines) {
    out.push(`${l.qty} x ${l.size ? l.size.toUpperCase() + ' ' : ''}${l.name}`);
    for (const t of l.toppings ?? []) out.push(`      ${t}`);
    out.push(`    @ $${dollars(l.unitPrice)}    $${dollars(l.unitPrice * l.qty)}`);
  }
  out.push(RULE, `Subtotal: $${dollars(order.subtotal)}`, `Delivery Fee: $${dollars(order.deliveryFee)}`, `Tax (7%): $${dollars(order.tax)}`, RULE);
  out.push(`TOTAL: $${dollars(order.total)}`, `AMOUNT DUE: $${dollars(order.total)} (CASH)`, RULE, 'Thank you for your order!');
  return out.join('\n');
}

function KitchenTicket({ order, customer }: { order: OrderDetail; customer?: Customer }) {
  return (
    <div className="paper">
      <div className="paper-head">Kitchen copy</div>
      <div className="mono">
        <div>JAPA POHN'S PIZZA</div>
        <div>
          Order #{order.id} · {order.type === 'pickup' ? 'Pickup' : 'Delivery'}
        </div>
        <div>{customer?.name ?? `Customer #${order.customerId}`}</div>
        <div>Ready by {clock(order.readyAt)}</div>
        <div className="rule" />
        {order.lines.map((l) => (
          <div key={l.uid}>
            <div className="mono-row">
              <span>
                {l.qty} {lineShort(l)}
              </span>
            </div>
            {l.category === 'Pizzas' && <div className="mono-sub">{lineOptions(l).split(' · ').slice(1).join(', ')}</div>}
          </div>
        ))}
        {customer?.notes && order.type === 'delivery' && (
          <>
            <div className="rule" />
            <div>Note: {customer.notes}</div>
          </>
        )}
      </div>
    </div>
  );
}

type PrintState = 'ready' | 'printed';

export function Receipt({ orderId, context }: { orderId: number; context: 'checkout' | 'history' }) {
  const store = useStore();
  const { go, getOrder, receipt } = store;
  const data = useLoad(async () => {
    const [order, text] = await Promise.all([getOrder(orderId), receipt(orderId)]);
    return { order, text };
  }, [orderId]);
  const [state, setState] = useState<PrintState>('ready');
  const checkout = context === 'checkout';
  const header = checkout ? <Header step={4} /> : <Header title="Order Details" />;

  if (!data.data) {
    return (
      <Screen header={header} footer={<BackButton onClick={() => go(checkout ? { name: 'dashboard' } : { name: 'orderDetail', orderId })} />}>
        {data.error ? <LoadError message={data.error} onRetry={data.reload} /> : <Loading text="Loading receipt…" />}
      </Screen>
    );
  }

  const { order, text } = data.data;
  const customer = store.customer(order.customerId);
  const customerCopy = text ?? amountDueReceipt(order, customer);

  const print = () => {
    window.print();
    setState('printed');
  };

  const panel = {
    ready: { icon: 'printer' as IconName, cls: 'tone-neutral', text: 'Ready to print' },
    printed: { icon: 'check' as IconName, cls: 'tone-success', text: 'Sent to printer' },
  }[state];

  return (
    <Screen header={header}>
      <div className="receipt-layout">
        <div className="print-area">
          <KitchenTicket order={order} customer={customer} />
          <div className="paper">
            <div className="paper-head">Customer copy</div>
            <pre className="mono receipt-text">{customerCopy}</pre>
          </div>
        </div>
        <div className="card receipt-panel">
          <div className={`panel-icon ${panel.cls}`}>
            <Icon name={panel.icon} size={40} stroke={2.4} />
          </div>
          <div className="panel-text">{panel.text}</div>
          <button className={`btn btn-block ${state === 'ready' ? 'btn-green' : 'btn-outline'}`} onClick={print}>
            <Icon name="printer" size={22} /> {state === 'ready' ? 'Print' : 'Reprint'}
          </button>
          {checkout ? (
            <>
              <button className="btn btn-outline btn-block" onClick={() => go({ name: 'lookup', mode: 'order' })}>
                <Icon name="plus" size={22} /> New order
              </button>
              <button className="btn btn-outline btn-block" onClick={() => go({ name: 'dashboard' })}>
                <Icon name="home" size={22} /> Done
              </button>
            </>
          ) : (
            <button className="btn btn-red btn-block" onClick={() => go({ name: 'orderDetail', orderId: order.id })}>
              <Icon name="arrowLeft" size={22} /> Back to order
            </button>
          )}
        </div>
      </div>
    </Screen>
  );
}
