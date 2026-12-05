import { useEffect, type ReactNode } from 'react';
import { useStore } from '../store';
import { initials } from '../lib/format';
import { PizzaArt } from './FoodArt';
import { Icon, type IconName } from './Icon';

const STEPS = ['Customer', 'Menu', 'Cart', 'Payment'];

/** current: 0..3 = that step is active; 4 = all steps done */
export function Stepper({ current }: { current: number }) {
  return (
    <nav className="stepper" aria-label="Order progress">
      {STEPS.map((label, i) => {
        const state = i < current ? 'done' : i === current ? 'current' : 'todo';
        return (
          <div className="step-wrap" key={label}>
            {i > 0 && <span className={`step-line ${i <= current ? 'done' : ''}`} />}
            <div className={`step ${state}`} aria-current={state === 'current' ? 'step' : undefined}>
              <span className="step-dot">{state === 'done' ? <Icon name="check" size={18} stroke={2.4} /> : i + 1}</span>
              <span className="step-label">{label}</span>
            </div>
          </div>
        );
      })}
    </nav>
  );
}

export function Brand() {
  return (
    <div className="brand">
      <PizzaArt art="pepperoni" size={56} className="brand-pizza" />
      <div>
        <div className="brand-name">Japa Pohn's</div>
        <div className="brand-sub">Pizza Ordering</div>
      </div>
    </div>
  );
}

interface HeaderProps {
  step?: number;
  title?: string;
  hideUser?: boolean;
  onHome?: () => void;
}

export function Header({ step, title, hideUser, onHome }: HeaderProps) {
  const { user, go } = useStore();
  return (
    <header className="topbar">
      <Brand />
      <div className="topbar-center">
        {step !== undefined ? <Stepper current={step} /> : title ? <div className="topbar-title">{title}</div> : null}
      </div>
      <div className="userbox">
        {!hideUser && user && (
          <>
            <div className="user-text">
              <div className="user-name">{user.name}</div>
              <div className="user-role">{user.role === 'manager' ? 'Manager' : 'Employee'}</div>
            </div>
            <div className="avatar" aria-hidden="true">
              {initials(user.name)}
            </div>
            <button className="icon-btn" title="Home" aria-label="Home" onClick={onHome ?? (() => go({ name: 'dashboard' }))}>
              <Icon name="home" size={24} />
            </button>
          </>
        )}
      </div>
    </header>
  );
}

export function Screen({ header, children, footer, bodyClass = '' }: { header: ReactNode; children: ReactNode; footer?: ReactNode; bodyClass?: string }) {
  return (
    <div className="screen">
      {header}
      <main className={`screen-body ${bodyClass}`}>{children}</main>
      {footer && <footer className="screen-foot">{footer}</footer>}
    </div>
  );
}

export function BackButton({ onClick, label = 'Back' }: { onClick: () => void; label?: string }) {
  return (
    <button className="btn btn-outline btn-foot" onClick={onClick}>
      <Icon name="arrowLeft" size={22} /> {label}
    </button>
  );
}

export function CancelButton({ onClick }: { onClick: () => void }) {
  return (
    <button className="btn btn-soft btn-foot" onClick={onClick}>
      <Icon name="x" size={22} /> Cancel
    </button>
  );
}

export type Tone = 'success' | 'warning' | 'danger' | 'question' | 'neutral';
const TONE_ICON: Record<Tone, IconName> = {
  success: 'check',
  warning: 'alert',
  danger: 'xCircle',
  question: 'help',
  neutral: 'lock',
};

interface ModalProps {
  open: boolean;
  tone: Tone;
  icon?: IconName;
  title: string;
  message?: ReactNode;
  children?: ReactNode;
  actions: ReactNode;
  onClose?: () => void;
  wide?: boolean;
}

export function Modal({ open, tone, icon, title, message, children, actions, onClose, wide }: ModalProps) {
  useEffect(() => {
    if (!open || !onClose) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="overlay" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={`modal ${wide ? 'modal-wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div className={`modal-icon tone-${tone}`}>
          <Icon name={icon ?? TONE_ICON[tone]} size={tone === 'success' ? 58 : 52} stroke={tone === 'success' ? 2.6 : 2.2} />
        </div>
        <h2 id="modal-title" className="modal-title">
          {title}
        </h2>
        {message && <p className="modal-msg">{message}</p>}
        {children}
        <div className="modal-actions">{actions}</div>
      </div>
    </div>
  );
}

export function Toast({ text, onDone }: { text: string | null; onDone: () => void }) {
  useEffect(() => {
    if (!text) return;
    const t = setTimeout(onDone, 1800);
    return () => clearTimeout(t);
  }, [text, onDone]);
  if (!text) return null;
  return (
    <div className="toast" role="status">
      {text}
    </div>
  );
}

/** "Cancel this order?" confirmation used everywhere in the order flow. */
export function CancelOrderModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { cancelDraft, go } = useStore();
  return (
    <Modal
      open={open}
      onClose={onClose}
      tone="danger"
      icon="alert"
      title="Cancel this order?"
      message="All items in the cart will be discarded. The customer record is kept."
      actions={
        <>
          <button
            className="btn btn-red"
            onClick={() => {
              cancelDraft();
              go({ name: 'dashboard' });
            }}
          >
            Yes, Cancel Order
          </button>
          <button className="btn btn-outline" onClick={onClose}>
            Keep Order
          </button>
        </>
      }
    />
  );
}

export function StatusText({ status }: { status: string }) {
  const tone =
    status === 'Refunded' || status === 'Cancelled'
      ? 'red'
      : status === 'Placed' || status === 'Preparing' || status === 'Cash Due'
        ? 'orange'
        : 'green';
  return <span className={`status st-${tone}`}>{status}</span>;
}

/** Spinner with a line of text, for screens waiting on the server. */
export function Loading({ text = 'Loading…' }: { text?: string }) {
  return (
    <div className="loading" role="status">
      <span className="spinner spinner-sm" aria-hidden="true" /> {text}
    </div>
  );
}

/** Error banner with a retry button, for a screen whose data failed to load. */
export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="banner banner-error load-error" role="alert">
      <span>{message}</span>
      <button className="btn btn-outline" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}
