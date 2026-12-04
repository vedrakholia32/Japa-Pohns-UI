import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useStore } from '../store';
import { digitsOnly, formatPhone, initials } from '../lib/format';
import { BackButton, CancelButton, CancelOrderModal, Header, Modal, Screen } from '../components/Layout';
import { Icon, type IconName } from '../components/Icon';
import type { Customer, FlowMode, OrderType } from '../types';

type Status = 'idle' | 'loading' | 'found' | 'notfound';

function InfoItem({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  return (
    <div className="info-item">
      <Icon name={icon} size={28} className="info-icon" />
      <div>
        <div className="info-label">{label}</div>
        <div className="info-value">{value || '—'}</div>
      </div>
    </div>
  );
}

export function CustomerLookup({ mode, customerId }: { mode: FlowMode; customerId?: string }) {
  const store = useStore();
  const { go, draft, setDraft, findByPhone, deleteCustomer } = store;
  const preset = store.customer(customerId);
  const [phone, setPhone] = useState(preset ? formatPhone(preset.phone) : '');
  const [status, setStatus] = useState<Status>(preset ? 'found' : 'idle');
  const [found, setFound] = useState<Customer | undefined>(preset);
  const [type, setType] = useState<OrderType>(draft?.customerId === customerId && draft ? draft.type : 'delivery');
  const [inputError, setInputError] = useState<string | null>(null);
  const [askCreate, setAskCreate] = useState(false);
  const [askDelete, setAskDelete] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const search = (e?: FormEvent) => {
    e?.preventDefault();
    const d = digitsOnly(phone);
    if (d.length !== 10) {
      setInputError('Enter a 10-digit phone number.');
      return;
    }
    setInputError(null);
    const c = findByPhone(d);
    window.clearTimeout(timer.current);
    if (c) {
      setFound(c);
      setStatus('loading');
      timer.current = window.setTimeout(() => setStatus('found'), 800);
    } else {
      setFound(undefined);
      setStatus('notfound');
      setAskCreate(true);
    }
  };

  const startOrder = () => {
    if (!found) return;
    const keep = draft && draft.customerId === found.id ? draft.lines : [];
    setDraft({ customerId: found.id, type, lines: keep });
    go({ name: 'menu' });
  };

  const isOrder = mode === 'order';
  const cancel = () => (draft?.lines.length ? setCancelOpen(true) : (setDraft(null), go({ name: 'dashboard' })));

  return (
    <Screen
      header={isOrder ? <Header step={0} onHome={cancel} /> : <Header title="Customer Records" />}
      footer={
        <>
          <BackButton onClick={() => go({ name: 'dashboard' })} />
          {status === 'found' && found ? (
            <>
              <button className="btn btn-outline btn-foot" onClick={() => go({ name: 'customerForm', mode, customerId: found.id })}>
                <Icon name="pencil" size={20} /> Edit
              </button>
              <button className="btn btn-soft btn-foot" onClick={() => setAskDelete(true)}>
                <Icon name="trash" size={20} /> Delete
              </button>
              <div className="foot-spacer" />
              <div className="seg" role="radiogroup" aria-label="Order type">
                    {(['pickup', 'delivery'] as OrderType[]).map((t) => (
                      <button key={t} role="radio" aria-checked={type === t} className={`pill ${type === t ? 'active' : ''}`} onClick={() => setType(t)}>
                        {t === 'pickup' ? 'Pickup' : 'Delivery'}
                      </button>
                    ))}
                  </div>
                  <button className="btn btn-green btn-foot btn-wide" onClick={startOrder}>
                    Start order <Icon name="arrowRight" size={22} />
                  </button>
            </>
          ) : (
            isOrder && <CancelButton onClick={cancel} />
          )}
        </>
      }
    >
      <form className="card lookup-card" onSubmit={search}>
        <h2 className="card-h2">Find customer by phone number</h2>
        <div className="lookup-row">
          <div className="input-icon-wrap">
            <Icon name="phone" size={22} className="input-icon" />
            <input
              ref={inputRef}
              className={`input input-with-icon ${inputError ? 'error' : ''}`}
              placeholder="(___) ___-____"
              inputMode="tel"
              value={phone}
              autoFocus={!preset}
              onChange={(e) => {
                setPhone(formatPhone(e.target.value));
                setInputError(null);
              }}
            />
          </div>
          <button type="submit" className="btn btn-red btn-search">
            <Icon name="search" size={22} /> Search
          </button>
        </div>
        {inputError && <p className="field-error">{inputError}</p>}
      </form>

      {status === 'loading' && (
        <div className="banner banner-success" role="status">
          <Icon name="check" size={32} stroke={2.6} /> Customer found — loading record…
        </div>
      )}
      {status === 'notfound' && (
        <div className="banner banner-error" role="status">
          <Icon name="xCircle" size={32} /> No customer found for this number
        </div>
      )}

      {status === 'found' && found && (
        <>
          <section className="card cust-card">
            <div className="cust-head">
              <div className="cust-avatar">{initials(found.name)}</div>
              <div>
                <div className="cust-name">{found.name}</div>
                <div className="cust-meta">
                  Customer since {found.since} · {found.previousOrders} previous order{found.previousOrders === 1 ? '' : 's'}
                </div>
              </div>
            </div>
            <div className="info-grid">
              <InfoItem icon="phone" label="Phone" value={formatPhone(found.phone)} />
              <InfoItem icon="pin" label="Address" value={found.address} />
              <InfoItem icon="home" label="Subdivision" value={found.subdivision} />
              <InfoItem icon="nav" label="Nearest intersection" value={found.intersection} />
            </div>
          </section>
        </>
      )}

      <Modal
        open={askCreate}
        onClose={() => setAskCreate(false)}
        tone="question"
        title="New customer?"
        message={`No record exists for ${phone}. Create a new customer record?`}
        actions={
          <>
            <button className="btn btn-green" onClick={() => go({ name: 'customerForm', mode, phone: digitsOnly(phone) })}>
              Create Customer
            </button>
            <button
              className="btn btn-outline"
              onClick={() => {
                setAskCreate(false);
                setStatus('idle');
                setPhone('');
                setTimeout(() => inputRef.current?.focus(), 0);
              }}
            >
              Search Again
            </button>
          </>
        }
      />

      <Modal
        open={askDelete}
        onClose={() => setAskDelete(false)}
        tone="danger"
        icon="alert"
        title="Delete customer?"
        message={`This permanently removes ${found?.name} and their stored data. This cannot be undone.`}
        actions={
          <>
            <button
              className="btn btn-red"
              onClick={() => {
                if (!found) return;
                deleteCustomer(found.id);
                if (draft?.customerId === found.id) setDraft(null);
                setAskDelete(false);
                setDeleted(true);
              }}
            >
              Yes, Delete
            </button>
            <button className="btn btn-outline" onClick={() => setAskDelete(false)}>
              Cancel
            </button>
          </>
        }
      />

      <Modal
        open={deleted}
        tone="success"
        title="Customer Deleted"
        message="The customer record was removed from the database."
        actions={
          <button
            className="btn btn-green"
            onClick={() => {
              setDeleted(false);
              setFound(undefined);
              setStatus('idle');
              setPhone('');
            }}
          >
            Back to Lookup
          </button>
        }
      />

      <CancelOrderModal open={cancelOpen} onClose={() => setCancelOpen(false)} />
    </Screen>
  );
}

const CARD_BRANDS = ['Visa', 'Mastercard', 'Amex', 'Discover'];

export function CustomerForm({ mode, customerId, phone }: { mode: FlowMode; customerId?: string; phone?: string }) {
  const store = useStore();
  const { go, setDraft, saveCustomer, findByPhone, draft } = store;
  const existing = store.customer(customerId);
  const editing = !!existing;

  const [f, setF] = useState({
    name: existing?.name ?? '',
    phone: formatPhone(existing?.phone ?? phone ?? ''),
    address: existing?.address ?? '',
    subdivision: existing?.subdivision ?? '',
    intersection: existing?.intersection ?? '',
    brand: existing?.card?.brand ?? '',
    last4: existing?.card?.last4 ?? '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState<Customer | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);

  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => {
    setF({ ...f, [k]: k === 'phone' ? formatPhone(e.target.value) : k === 'last4' ? digitsOnly(e.target.value).slice(0, 4) : e.target.value });
    setErrors({ ...errors, [k]: '' });
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    const d = digitsOnly(f.phone);
    if (!f.name.trim()) errs.name = 'Name is required.';
    if (d.length !== 10) errs.phone = 'Enter a 10-digit phone number.';
    else {
      const dup = findByPhone(d);
      if (dup && dup.id !== existing?.id) errs.phone = `This number belongs to ${dup.name}.`;
    }
    if (!f.address.trim()) errs.address = 'Address is required for delivery.';
    if (f.brand && f.last4.length !== 4) errs.last4 = 'Enter the last 4 digits.';
    setErrors(errs);
    if (Object.values(errs).some(Boolean)) return;

    const c = saveCustomer({
      id: existing?.id,
      name: f.name.trim(),
      phone: d,
      address: f.address.trim(),
      subdivision: f.subdivision.trim(),
      intersection: f.intersection.trim(),
      card: f.brand ? { brand: f.brand, last4: f.last4 } : undefined,
      since: existing?.since ?? new Date().getFullYear(),
      previousOrders: existing?.previousOrders ?? 0,
    });
    setSaved(c);
  };

  const back = () => go({ name: 'lookup', mode, customerId: existing?.id });
  const isOrder = mode === 'order';

  const field = (k: keyof typeof f, label: string, extra?: { placeholder?: string; inputMode?: 'tel' }) => (
    <div className="form-field">
      <label className="field-label" htmlFor={`cf-${k}`}>
        {label}
      </label>
      <input id={`cf-${k}`} className={`input ${errors[k] ? 'error' : ''}`} value={f[k]} onChange={set(k)} {...extra} />
      {errors[k] && <p className="field-error">{errors[k]}</p>}
    </div>
  );

  return (
    <Screen
      header={isOrder ? <Header step={0} onHome={() => (draft?.lines.length ? setCancelOpen(true) : go({ name: 'dashboard' }))} /> : <Header title="Customer Records" />}
      footer={
        <>
          <BackButton onClick={back} />
          <CancelButton onClick={() => (isOrder && draft?.lines.length ? setCancelOpen(true) : back())} />
          <span className="foot-spacer" />
          <button className="btn btn-green btn-foot btn-xwide" form="customer-form" type="submit">
            {editing ? 'Save changes' : 'Save customer'}
          </button>
        </>
      }
    >
      <form id="customer-form" className="card form-card form-grid" onSubmit={submit} noValidate>
        {field('name', 'Full name')}
        {field('phone', 'Phone', { placeholder: '(___) ___-____', inputMode: 'tel' })}
        {field('address', 'Address', { placeholder: 'Street, City, State' })}
        {field('subdivision', 'Subdivision')}
        {field('intersection', 'Nearest intersection')}
        <div className="form-field">
          <label className="field-label" htmlFor="cf-brand">
            Charge account
          </label>
          <div className="charge-row">
            <select id="cf-brand" className={`input select ${f.brand ? '' : 'placeholder'}`} value={f.brand} onChange={set('brand')}>
              <option value="">Select card type</option>
              {CARD_BRANDS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
            {f.brand && (
              <input aria-label="Card last 4 digits" className={`input last4 ${errors.last4 ? 'error' : ''}`} placeholder="Last 4" inputMode="numeric" value={f.last4} onChange={set('last4')} />
            )}
          </div>
          {errors.last4 && <p className="field-error">{errors.last4}</p>}
        </div>
      </form>

      <Modal
        open={!!saved}
        tone="success"
        title={editing ? 'Changes Saved' : 'Customer Saved'}
        message={editing ? 'Customer information was updated.' : `${saved?.name} was added. Ready to start an order.`}
        actions={
          editing ? (
            <button className="btn btn-green" onClick={() => go({ name: 'lookup', mode, customerId: saved!.id })}>
              Back to Customer
            </button>
          ) : (
            <button
              className="btn btn-green"
              onClick={() => {
                setDraft({ customerId: saved!.id, type: 'delivery', lines: [] });
                go({ name: 'menu' });
              }}
            >
              Start Order <Icon name="arrowRight" size={22} />
            </button>
          )
        }
      />
      <CancelOrderModal open={cancelOpen} onClose={() => setCancelOpen(false)} />
    </Screen>
  );
}
