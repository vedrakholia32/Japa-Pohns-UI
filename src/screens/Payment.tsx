import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useStore } from '../store';
import { cardBrand, computeTotals, digitsOnly, lineOptions, lineShort, money, paymentLabel } from '../lib/format';
import { BackButton, CancelButton, CancelOrderModal, Header, Modal, Screen } from '../components/Layout';
import { Icon, type IconName } from '../components/Icon';
import { TotalsCard } from './Ordering';
import type { Order, Payment, PaymentMethod } from '../types';

const PROCESS_MS = 1800;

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

/** Runs the simulated processor, then places the order (Order.processOrder → Payment.processPayment). */
function usePaymentRunner() {
  const { placeOrder, go } = useStore();
  const [busy, setBusy] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const run = (payment: Omit<Payment, 'approved'>, decline: boolean, onDecline: () => void) => {
    setBusy(true);
    timer.current = window.setTimeout(() => {
      if (decline) {
        setBusy(false);
        onDecline();
        return;
      }
      const order = placeOrder({ ...payment, approved: true });
      go({ name: 'approved', orderId: order.id });
    }, PROCESS_MS);
  };
  return { busy, run };
}

export function PayMethod() {
  const store = useStore();
  const { draft, go } = store;
  const customer = store.customer(draft?.customerId);
  const [method, setMethod] = useState<PaymentMethod>('card');
  const [cancelOpen, setCancelOpen] = useState(false);
  const { busy, run } = usePaymentRunner();

  useEffect(() => {
    if (!draft || draft.lines.length === 0) go({ name: 'cart' });
  }, [draft, go]);
  if (!draft) return null;
  if (busy) return method === 'cash' ? <Processing title="Sending order…" sub="Sending the ticket to the kitchen." /> : <Processing title="Processing payment…" sub="Please do not close this window." />;

  const totals = computeTotals(draft.lines, draft.type);
  const options: { id: PaymentMethod; icon: IconName; title: string; sub: string }[] = [
    { id: 'card', icon: 'card', title: 'Credit / Debit Card', sub: 'Visa · Mastercard · Amex' },
    ...(customer?.card ? [{ id: 'cardOnFile' as const, icon: 'bookmark' as IconName, title: 'Card on File', sub: `${customer.card.brand} ending ${customer.card.last4}` }] : []),
    { id: 'cash', icon: 'dollar', title: 'Cash', sub: draft.type === 'pickup' ? 'Pay at pickup' : 'Pay at pickup / delivery' },
  ];

  const next = () => {
    if (method === 'card') go({ name: 'payCard' });
    else if (method === 'cardOnFile' && customer?.card) run({ method, ...customer.card }, false, () => {});
    else run({ method: 'cash' }, false, () => {});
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
            {method === 'cash' ? 'Send to kitchen' : 'Continue'} <Icon name="arrowRight" size={22} />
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
  const { draft, go, setDraft } = store;
  const customer = store.customer(draft?.customerId);
  const [f, setF] = useState({ number: '', name: customer?.name ?? '', expiry: '', cvv: '', zip: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [declined, setDeclined] = useState(false);
  const [declineBanner, setDeclineBanner] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const { busy, run } = usePaymentRunner();

  useEffect(() => {
    if (!draft || draft.lines.length === 0) go({ name: 'cart' });
  }, [draft, go]);
  if (!draft) return null;
  if (busy) return <Processing title="Processing payment…" sub="Please do not close this window." />;

  const totals = computeTotals(draft.lines, draft.type);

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
    run({ method: 'card', brand: cardBrand(num), last4: num.slice(-4) }, num.endsWith('0002'), () => {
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
          {field('number', 'Card number', { inputMode: 'numeric', autoComplete: 'cc-number', placeholder: '1234 5678 9012 3456', autoFocus: true })}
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
                setDraft(null);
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

export function Approved({ orderId }: { orderId: number }) {
  const { data, go } = useStore();
  const order = data.orders.find((o) => o.id === orderId);
  if (!order) return null;
  const cash = order.payment.method === 'cash';
  return (
    <Screen header={<Header step={3} onHome={() => go({ name: 'dashboard' })} />}>
      <div className="approved">
        <div className="approved-ring">
          <div className="approved-dot">
            <Icon name="check" size={76} stroke={2.6} />
          </div>
        </div>
        <h1>{cash ? 'Order sent to kitchen' : 'Payment approved'}</h1>
        <p>
          Order #{order.id} · {money(order.total)} · {order.type === 'pickup' ? 'Pickup' : 'Delivery'}
          {cash && ' · Cash due'}
        </p>
        <button className="btn btn-green btn-lg btn-print" onClick={() => go({ name: 'receipt', orderId: order.id, context: 'checkout' })}>
          <Icon name="printer" size={24} /> Print receipt
        </button>
      </div>
    </Screen>
  );
}

function ReceiptPaper({ order, copy }: { order: Order; copy: 'kitchen' | 'customer' }) {
  const kitchen = copy === 'kitchen';
  const cash = order.payment.method === 'cash';
  const refunded = order.refunds.reduce((s, r) => s + r.amount, 0);
  return (
    <div className="paper">
      <div className="paper-head">{kitchen ? 'Kitchen copy' : 'Customer copy'}</div>
      <div className="mono">
        <div>JAPA POHN'S PIZZA</div>
        <div>
          Order #{order.id} · {order.type === 'pickup' ? 'Pickup' : 'Delivery'}
        </div>
        <div>{order.customerName}</div>
        {order.type === 'delivery' && <div>{order.address.split(',')[0]}</div>}
        <div className="rule" />
        {order.lines.map((l) => (
          <div key={l.uid}>
            <div className="mono-row">
              <span>
                {l.qty} {lineShort(l)}
              </span>
              <span>{(l.unitPrice * l.qty / 100).toFixed(2)}</span>
            </div>
            {kitchen && l.category === 'Pizzas' && <div className="mono-sub">{lineOptions(l).split(' · ').slice(1).join(', ')}</div>}
          </div>
        ))}
        <div className="rule" />
        {order.deliveryFee > 0 && (
          <div className="mono-row">
            <span>Delivery</span>
            <span>{(order.deliveryFee / 100).toFixed(2)}</span>
          </div>
        )}
        <div className="mono-row">
          <span>Tax 7%</span>
          <span>{(order.tax / 100).toFixed(2)}</span>
        </div>
        <div className="mono-row">
          <span>TOTAL</span>
          <span>{money(order.total)}</span>
        </div>
        <div>{cash ? 'CASH DUE AT ' + (order.type === 'pickup' ? 'PICKUP' : 'DOOR') : `PAID · ${paymentLabel(order.payment).replace(' ending', '')}`}</div>
        {refunded > 0 && <div>REFUNDED {money(refunded)}</div>}
        {!kitchen && !cash && <div className="sig">Signature: _______</div>}
      </div>
    </div>
  );
}

type PrintState = 'printing' | 'done' | 'skipped';

export function Receipt({ orderId, context }: { orderId: number; context: 'checkout' | 'history' }) {
  const { data, go, setDraft } = useStore();
  const order = data.orders.find((o) => o.id === orderId);
  const [state, setState] = useState<PrintState>('printing');
  const [printerError, setPrinterError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const offline = data.settings.printerOffline;

  useEffect(() => {
    setState('printing');
    const t = window.setTimeout(() => {
      if (offline) setPrinterError(true);
      else setState('done');
    }, 1300);
    return () => window.clearTimeout(t);
  }, [attempt, offline]);

  if (!order) return null;
  const checkout = context === 'checkout';

  const panel = {
    printing: { icon: 'printer' as IconName, cls: 'tone-neutral', text: 'Printing…' },
    done: { icon: 'check' as IconName, cls: 'tone-success', text: 'Receipts sent to printer' },
    skipped: { icon: 'printer' as IconName, cls: 'tone-neutral', text: 'Printing skipped' },
  }[state];

  return (
    <Screen header={checkout ? <Header step={4} /> : <Header title="Order Details" />}>
      <div className="receipt-layout">
        <ReceiptPaper order={order} copy="kitchen" />
        <ReceiptPaper order={order} copy="customer" />
        <div className="card receipt-panel">
          <div className={`panel-icon ${panel.cls}`}>
            <Icon name={panel.icon} size={40} stroke={2.4} />
          </div>
          <div className="panel-text">{panel.text}</div>
          <button className="btn btn-outline btn-block" disabled={state === 'printing'} onClick={() => setAttempt((a) => a + 1)}>
            <Icon name="printer" size={22} /> Reprint
          </button>
          {checkout ? (
            <>
              <button
                className="btn btn-green btn-block"
                onClick={() => {
                  setDraft(null);
                  go({ name: 'lookup', mode: 'order' });
                }}
              >
                <Icon name="plus" size={22} /> New order
              </button>
              <button className="btn btn-red btn-block" onClick={() => go({ name: 'dashboard' })}>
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

      <Modal
        open={printerError}
        tone="warning"
        title="Printer not responding"
        message="Check the printer connection and paper, then try again."
        actions={
          <>
            <button
              className="btn btn-red"
              onClick={() => {
                setPrinterError(false);
                setAttempt((a) => a + 1);
              }}
            >
              Retry
            </button>
            <button
              className="btn btn-outline"
              onClick={() => {
                setPrinterError(false);
                setState('skipped');
              }}
            >
              Skip Printing
            </button>
          </>
        }
      />
    </Screen>
  );
}
