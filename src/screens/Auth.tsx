import { useState, type FormEvent } from 'react';
import { useStore, MAX_ATTEMPTS } from '../store';
import { Modal } from '../components/Layout';
import { FoodPhoto } from '../components/FoodArt';
import { photo } from '../data/menuLooks';
import { ApiError } from '../lib/api';
import { PHOTO_CREDITS } from '../data/photoCredits';
import { Icon } from '../components/Icon';

/** Test logins from backend-endpoints.md; they live in the backend's EMPLOYEE table. */
const TEST_LOGINS = [
  { role: 'Employee', username: 'employee', password: 'pizza123' },
  { role: 'Manager', username: 'manager', password: 'manager123' },
];

export function HelpModal({ open, onClose }: { open: boolean; onClose: () => void }) {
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
        <h3>Test accounts</h3>
        <table className="help-table">
          <tbody>
            {TEST_LOGINS.map((a) => (
              <tr key={a.username}>
                <td>{a.role}</td>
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
          <li>Search any 10-digit phone number; if nobody has it you can create the customer.</li>
          <li>
            A card number ending in <code>0002</code> is declined.
          </li>
          <li>{MAX_ATTEMPTS} wrong passwords lock an account on this computer for 15 minutes.</li>
        </ul>
        <p className="muted">Customers, menu, orders and payments are saved on the Japa Pohn's server.</p>
        <details className="credits">
          <summary>Photo credits</summary>
          <ul>
            {PHOTO_CREDITS.map((c) => (
              <li key={c.file}>
                <strong>{c.usedFor}</strong>: “{c.title}” by {c.author},{' '}
                <a href={c.source} target="_blank" rel="noreferrer">
                  {c.license}
                </a>
              </li>
            ))}
          </ul>
        </details>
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
        <FoodPhoto src={photo('hero')} art="meatLovers" alt="" size={640} className="splash-pizza" />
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
        <FoodPhoto src={photo('pz-pepperoni')} art="pepperoni" alt="" size={640} className="splash-pizza" />
      </div>
    </div>
  );
}

export function SignIn() {
  const { go, login, registerFailure, clearFailures, lockedUntil } = useStore();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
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
    setBusy(true);
    try {
      await login(username, password);
      clearFailures(username);
      setError(null);
      // The role comes from the server, so one sign-in serves employees and managers.
      go({ name: 'dashboard' });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        const result = registerFailure(username);
        const left = Math.max(0, MAX_ATTEMPTS - result.failures);
        setError(`Incorrect username or password. ${left} attempt${left === 1 ? '' : 's'} remaining.`);
        setPassword('');
        if (result.lockedUntil) setLocked(true);
      } else {
        setError((err as Error).message);
      }
    } finally {
      setBusy(false);
    }
  };


  return (
    <div className="signin">
      <aside className="signin-left">
        <div className="signin-brand">Japa Pohn's</div>
        <div className="signin-sub">Pizza Ordering System</div>
        <div className="signin-circle" aria-hidden="true" />
        <FoodPhoto src={photo('pz-pepperoni')} art="pepperoni" alt="" size={500} className="signin-pizza" />
      </aside>
      <section className="signin-right">
        <button className="btn btn-outline btn-back-top" onClick={() => go({ name: 'splash' })}>
          <Icon name="arrowLeft" size={22} /> Back
        </button>
        <form className="signin-form" onSubmit={submit} noValidate>
          <h1 className="signin-title">Sign in</h1>
          <p className="signin-lead">Enter your username and password. Employees and managers both sign in here.</p>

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

          <button type="submit" className="btn btn-red btn-block btn-lg" disabled={busy}>
            {busy ? 'Logging in…' : 'Log In'}
          </button>
        </form>
      </section>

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
