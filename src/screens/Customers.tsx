import { useRef, useState, type FormEvent } from 'react';
import { useLoad, useStore } from '../store';
import { ApiError } from '../lib/api';
import { CARD_TYPES, cardLabel, digitsOnly, formatPhone, initials } from '../lib/format';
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

function OrderCount({ customerId }: { customerId: string }) {
  const { orderCount } = useStore();
  const count = useLoad(() => orderCount(customerId), [customerId]);
  if (count.data === undefined) return null;
  return (
    <>
      {count.data} previous order{count.data === 1 ? '' : 's'}
    </>
  );
}

export function CustomerLookup({ mode, customerId, notice }: { mode: FlowMode; customerId?: string; notice?: string }) {
  const store = useStore();
  const { go, draft, setDraft, findByPhone, deleteCustomer, user, fail } = store;
  const preset = store.customer(customerId);
  const [phone, setPhone] = useState(preset ? formatPhone(preset.phone) : '');
  const [status, setStatus] = useState<Status>(preset ? 'found' : 'idle');
  const [found, setFound] = useState<Customer | undefined>(preset);
  const [type, setType] = useState<OrderType>(draft?.customerId === customerId && draft ? draft.type : 'delivery');
  const [inputError, setInputError] = useState<string | null>(null);
  const [askDelete, setAskDelete] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const manager = user?.role === 'manager';

  const search = async (e?: FormEvent, value = phone) => {
    e?.preventDefault();
    const d = digitsOnly(value);
    if (d.length !== 10) {
      setInputError('Enter a 10-digit phone number.');
      return;
    }
    setInputError(null);
    setFound(undefined);
    setStatus('loading');
    try {
      const c = await findByPhone(d);
      if (c) {
        setFound(c);
        setStatus('found');
      } else {
        setStatus('notfound');
      }
    } catch (err) {
      setStatus('idle');
      fail(err);
    }
  };

  const startOrder = () => {
    if (!found) return;
    const keep = draft && draft.customerId === found.id ? draft.lines : [];
    setDraft({ customerId: found.id, type, lines: keep });
    go({ name: 'menu' });
  };

  const remove = async () => {
    if (!found) return;
    setAskDelete(false);
    try {
      await deleteCustomer(found);
      if (draft?.customerId === found.id) setDraft(null);
      setDeleted(true);
    } catch (err) {
      fail(err instanceof ApiError && err.status === 403 ? new Error('Only a manager can delete customers.') : err);
    }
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
              {manager && (
                <button className="btn btn-soft btn-foot" onClick={() => setAskDelete(true)}>
                  <Icon name="trash" size={20} /> Delete
                </button>
              )}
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
                const next = formatPhone(e.target.value);
                const done = digitsOnly(next).length === 10 && digitsOnly(phone).length !== 10;
                setPhone(next);
                setInputError(null);
                if (digitsOnly(next).length < 10 && status !== 'loading') setStatus('idle');
                // Search as soon as the 10th digit is typed; Enter / Search still work.
                if (done && status !== 'loading') void search(undefined, next);
              }}
            />
          </div>
          <button type="submit" className="btn btn-red btn-search" disabled={status === 'loading'}>
            <Icon name="search" size={22} /> Search
          </button>
        </div>
        {inputError && <p className="field-error">{inputError}</p>}
      </form>

      {status === 'loading' && (
        <div className="banner banner-info" role="status">
          <span className="spinner spinner-sm" aria-hidden="true" /> Looking up customer…
        </div>
      )}
      {notice && status === 'found' && found?.id === customerId && (
        <div className="banner banner-success banner-compact" role="status">
          <Icon name="check" size={24} /> {notice}
        </div>
      )}
      {status === 'notfound' && (
        <section className="card notfound-card" role="status">
          <span className="notfound-icon">
            <Icon name="users" size={28} />
          </span>
          <div className="notfound-text">
            <div className="notfound-title">No customer with {phone}</div>
            <div className="notfound-sub">Check the number with the caller, or create a new customer record.</div>
          </div>
          <button className="btn btn-green" onClick={() => go({ name: 'customerForm', mode, phone: digitsOnly(phone) })}>
            <Icon name="plus" size={20} /> Create customer
          </button>
        </section>
      )}

      {status === 'found' && found && (
        <section className="card cust-card">
          <div className="cust-head">
            <div className="cust-avatar">{initials(found.name)}</div>
            <div>
              <div className="cust-name">{found.name}</div>
              <div className="cust-meta">
                <OrderCount customerId={found.id} />
              </div>
            </div>
          </div>
          <div className="info-grid">
            <InfoItem icon="phone" label="Phone" value={formatPhone(found.phone)} />
            <InfoItem icon="pin" label="Address" value={found.address} />
            <InfoItem icon="home" label="Subdivision" value={found.subdivision} />
            <InfoItem icon="nav" label="Nearest intersection" value={found.intersection} />
            <InfoItem icon="card" label="Charge account" value={found.cardType ? cardLabel(found.cardType) : ''} />
            <InfoItem icon="list" label="Delivery notes" value={found.notes} />
          </div>
        </section>
      )}

      <Modal
        open={askDelete}
        onClose={() => setAskDelete(false)}
        tone="danger"
        icon="alert"
        title="Delete customer?"
        message={`This permanently removes ${found?.name} and their stored data. This cannot be undone.`}
        actions={
          <>
            <button className="btn btn-red" onClick={remove}>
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

export function CustomerForm({ mode, customerId, phone }: { mode: FlowMode; customerId?: string; phone?: string }) {
  const store = useStore();
  const { go, saveCustomer, draft, fail } = store;
  const existing = store.customer(customerId);
  const editing = !!existing;

  const [f, setF] = useState({
    firstName: existing?.firstName ?? '',
    lastName: existing?.lastName ?? '',
    phone: formatPhone(existing?.phone ?? phone ?? ''),
    address: existing?.address ?? '',
    subdivision: existing?.subdivision ?? '',
    intersection: existing?.intersection ?? '',
    cardType: (existing?.cardType ?? '').toUpperCase(),
    notes: existing?.notes ?? '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);

  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => {
    setF({ ...f, [k]: k === 'phone' ? formatPhone(e.target.value) : e.target.value });
    setErrors({ ...errors, [k]: '' });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const errs: Record<string, string> = {};
    const d = digitsOnly(f.phone);
    if (!f.firstName.trim()) errs.firstName = 'First name is required.';
    if (!f.lastName.trim()) errs.lastName = 'Last name is required.';
    if (d.length !== 10) errs.phone = 'Enter a 10-digit phone number.';
    if (!f.address.trim()) errs.address = 'Address is required for delivery.';
    setErrors(errs);
    if (Object.values(errs).some(Boolean)) return;

    setBusy(true);
    try {
      const c = await saveCustomer(
        {
          firstName: f.firstName.trim(),
          lastName: f.lastName.trim(),
          phone: d,
          address: f.address.trim(),
          subdivision: f.subdivision.trim(),
          intersection: f.intersection.trim(),
          cardType: f.cardType,
          notes: f.notes.trim(),
        },
        existing,
      );
      go({ name: 'lookup', mode, customerId: c.id, notice: editing ? 'Changes saved.' : `${c.name} was added.` });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) setErrors({ phone: 'This number already belongs to another customer.' });
      else fail(err);
    } finally {
      setBusy(false);
    }
  };

  const back = () => go({ name: 'lookup', mode, customerId: existing?.id });
  const isOrder = mode === 'order';

  const field = (k: keyof typeof f, label: string, extra?: { placeholder?: string; inputMode?: 'tel'; readOnly?: boolean }) => (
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
          <button className="btn btn-green btn-foot btn-xwide" form="customer-form" type="submit" disabled={busy}>
            {busy ? 'Saving…' : editing ? 'Save changes' : 'Save customer'}
          </button>
        </>
      }
    >
      <form id="customer-form" className="card form-card form-grid" onSubmit={submit} noValidate>
        <div className="form-head">
          <h2>{editing ? `Edit ${existing.name}` : 'New customer'}</h2>
          <p>{editing ? 'Update the details and save.' : 'Name, phone and address are required. The phone number is how we find them next time.'}</p>
        </div>
        {field('firstName', 'First name')}
        {field('lastName', 'Last name')}
        {field('phone', editing ? 'Phone (cannot be changed)' : 'Phone', { placeholder: '(___) ___-____', inputMode: 'tel', readOnly: editing })}
        {field('address', 'Address', { placeholder: 'Street, City, State' })}
        {field('subdivision', 'Subdivision')}
        {field('intersection', 'Nearest intersection')}
        <div className="form-field">
          <label className="field-label" htmlFor="cf-cardType">
            Charge account
          </label>
          <select id="cf-cardType" className={`input select ${f.cardType ? '' : 'placeholder'}`} value={f.cardType} onChange={set('cardType')}>
            <option value="">No card on file</option>
            {CARD_TYPES.map((b) => (
              <option key={b} value={b}>
                {cardLabel(b)}
              </option>
            ))}
          </select>
        </div>
        {field('notes', 'Delivery notes', { placeholder: 'Gate code, buzzer…' })}
      </form>

      <CancelOrderModal open={cancelOpen} onClose={() => setCancelOpen(false)} />
    </Screen>
  );
}
