import { useState, type FormEvent } from 'react';
import { useStore, MAX_ATTEMPTS } from '../store';
import { firstName } from '../lib/format';
import { Modal } from '../components/Layout';
import { PizzaArt } from '../components/FoodArt';
import { Icon } from '../components/Icon';
import type { Account, Role } from '../types';

export function HelpModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data, setPrinterOffline, resetDemo } = useStore();
  const [resetDone, setResetDone] = useState(false);
  return (
    <Modal
      open={open}
      onClose={onClose}
      tone="question"
      title="Help"
      wide
      message="Japa Pohn's takes pickup and delivery orders over the phone or at the counter."
      actions={
        <button className="btn btn-red" onClick={onClose}>
          Got it
        </button>
      }
    >
      <div className="help-body">
        <h3>Demo accounts</h3>
        <table className="help-table">
          <tbody>
            {data.accounts.map((a) => (
              <tr key={a.username}>
                <td>{a.role === 'manager' ? 'Manager' : 'Employee'}</td>
                <td>
                  <code>{a.username}</code>
                </td>
                <td>
                  <code>{a.password}</code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <h3>Try these</h3>
        <ul>
          <li>
            Phone <code>(770) 555-0142</code> finds Sarah Miller; <code>(770) 555-0199</code> is a new customer.
          </li>
          <li>
            A card number ending in <code>0002</code> is declined.
          </li>
          <li>{MAX_ATTEMPTS} wrong passwords lock an account for 15 minutes.</li>
        </ul>
        <label className="check-row">
          <input type="checkbox" checked={data.settings.printerOffline} onChange={(e) => setPrinterOffline(e.target.checked)} />
          Simulate receipt printer offline
        </label>
        <button
          className="link-btn"
          onClick={() => {
            resetDemo();
            setResetDone(true);
          }}
        >
          {resetDone ? 'Demo data reset ✓' : 'Reset demo data'}
        </button>
      </div>
    </Modal>
  );
}

export function Splash() {
  const { go } = useStore();
  const [help, setHelp] = useState(false);
  return (
    <div className="splash">
      <div className="splash-left">
        <h1 className="splash-title">Japa Pohn's Pizza</h1>
        <p className="splash-tag">
          Pickup &amp; delivery ordering,
          <br />
          built for speed.
        </p>
        <button className="btn btn-red btn-start" onClick={() => go({ name: 'signin', role: 'employee' })}>
          Start <Icon name="arrowRight" size={22} />
        </button>
        <div className="splash-links">
          <button className="text-btn" onClick={() => setHelp(true)}>
            Help
          </button>
          <button className="text-btn" onClick={() => go({ name: 'goodbye' })}>
            Exit
          </button>
        </div>
      </div>
      <div className="splash-art" aria-hidden="true">
        <div className="splash-circle" />
        <PizzaArt art="meatLovers" size={640} className="splash-pizza" />
      </div>
      <HelpModal open={help} onClose={() => setHelp(false)} />
    </div>
  );
}

export function Goodbye() {
  const { go } = useStore();
  return (
    <div className="splash">
      <div className="splash-left">
        <h1 className="splash-title">See you next shift.</h1>
        <p className="splash-tag">The ordering system is closed. You can close this window.</p>
        <button className="btn btn-red btn-start" onClick={() => go({ name: 'splash' })}>
          Open again <Icon name="arrowRight" size={22} />
        </button>
      </div>
      <div className="splash-art" aria-hidden="true">
        <div className="splash-circle" />
        <PizzaArt art="pepperoni" size={640} className="splash-pizza" />
      </div>
    </div>
  );
}

export function SignIn({ role }: { role: Role }) {
  const { data, go, login, registerFailure, clearFailures, lockedUntil } = useStore();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<Account | null>(null);
  const [locked, setLocked] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);
    if (!username.trim() || !password) {
      setError('Enter your username and password.');
      return;
    }
    if (lockedUntil(username)) {
      setError(`Incorrect username or password. 0 attempts remaining.`);
      setLocked(true);
      return;
    }
    const acct = data.accounts.find((a) => a.username.toLowerCase() === username.trim().toLowerCase());
    if (acct && acct.password === password) {
      clearFailures(username);
      setError(null);
      setSuccess(acct);
      return;
    }
    const result = registerFailure(username);
    const left = Math.max(0, MAX_ATTEMPTS - result.failures);
    setError(`Incorrect username or password. ${left} attempt${left === 1 ? '' : 's'} remaining.`);
    setPassword('');
    if (result.lockedUntil) setLocked(true);
  };

  const title = role === 'manager' ? 'Manager Sign In' : 'Employee Sign In';
  const welcome =
    success?.role === 'manager'
      ? `Welcome, ${firstName(success.name)}! Opening the Manager Dashboard…`
      : `Welcome back, ${firstName(success?.name ?? '')}! Taking you to the dashboard…`;

  return (
    <div className="signin">
      <aside className="signin-left">
        <div className="signin-brand">Japa Pohn's</div>
        <div className="signin-sub">Pizza Ordering System</div>
        <div className="signin-circle" aria-hidden="true" />
        <PizzaArt art="pepperoni" size={500} className="signin-pizza" />
      </aside>
      <section className="signin-right">
        <button className="btn btn-outline btn-back-top" onClick={() => go({ name: 'splash' })}>
          <Icon name="arrowLeft" size={22} /> Back
        </button>
        <form className="signin-form" onSubmit={submit} noValidate>
          <h1 className="signin-title">{title}</h1>
          <p className="signin-lead">Welcome back. Please enter your details.</p>

          <label className="field-label" htmlFor="username">
            Username
          </label>
          <input
            id="username"
            className={`input ${error ? 'error' : ''}`}
            value={username}
            autoComplete="username"
            autoFocus
            onChange={(e) => setUsername(e.target.value)}
          />

          <label className="field-label mt-28" htmlFor="password">
            Password
          </label>
          <input
            id="password"
            type="password"
            className={`input input-secret ${error ? 'error' : ''}`}
            value={password}
            autoComplete="current-password"
            onChange={(e) => setPassword(e.target.value)}
          />

          <div className="signin-msg">
            {error && (
              <div className="alert" role="alert">
                <Icon name="alert" size={24} /> {error}
              </div>
            )}
            {notice && <div className="alert alert-info">{notice}</div>}
          </div>

          <button type="submit" className="btn btn-red btn-block btn-lg">
            Log In
          </button>
          <button
            type="button"
            className="link-btn signin-switch"
            onClick={() => {
              setError(null);
              go({ name: 'signin', role: role === 'manager' ? 'employee' : 'manager' });
            }}
          >
            {role === 'manager' ? 'Employee? Use Employee Sign In' : 'Manager? Use Manager Sign In'}
          </button>
        </form>
      </section>

      <Modal
        open={!!success}
        tone="success"
        title="Login Successful"
        message={welcome}
        actions={
          <button className="btn btn-green" onClick={() => success && login(success)}>
            Continue <Icon name="arrowRight" size={22} />
          </button>
        }
      />

      <Modal
        open={locked}
        onClose={() => setLocked(false)}
        tone="warning"
        title="Maximum Attempts Reached"
        message="Your account is locked for 15 minutes. Contact a manager to unlock it."
        actions={
          <>
            <button className="btn btn-red" onClick={() => setLocked(false)}>
              OK
            </button>
            <button
              className="btn btn-outline"
              onClick={() => {
                setLocked(false);
                setError(null);
                setNotice('A manager has been notified. Ask them to unlock your account.');
              }}
            >
              Contact Manager
            </button>
          </>
        }
      />
    </div>
  );
}
