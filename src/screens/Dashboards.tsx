import { useStore } from '../store';
import { firstName, greeting, isToday, money } from '../lib/format';
import { Header, Screen } from '../components/Layout';
import { Icon, type IconName } from '../components/Icon';

function ActionCard({ icon, color, title, desc, onClick }: { icon: IconName; color: string; title: string; desc: string; onClick: () => void }) {
  return (
    <button className="action-card" onClick={onClick}>
      <span className={`action-icon bg-${color}`}>
        <Icon name={icon} size={44} stroke={2} />
      </span>
      <span className="action-title">{title}</span>
      <span className="action-desc">{desc}</span>
    </button>
  );
}

export function EmployeeDashboard() {
  const { user, go, setDraft, logout } = useStore();
  return (
    <Screen
      header={<Header title="Dashboard" />}
      footer={
        <>
          <span className="foot-spacer" />
          <button className="btn btn-outline btn-foot btn-wide" onClick={logout}>
            Log out
          </button>
        </>
      }
    >
      <h1 className="page-h1">
        {greeting()}, {firstName(user?.name ?? '')}
      </h1>
      <p className="page-lead">What would you like to do?</p>
      <div className="action-grid cols-3">
        <ActionCard
          icon="bag"
          color="red"
          title="Start new order"
          desc="Look up a customer and take an order"
          onClick={() => {
            setDraft(null);
            go({ name: 'lookup', mode: 'order' });
          }}
        />
        <ActionCard icon="users" color="navy" title="Customer records" desc="Find, edit or delete customers" onClick={() => go({ name: 'lookup', mode: 'records' })} />
        <ActionCard icon="list" color="green" title="Today's orders" desc="See orders placed today" onClick={() => go({ name: 'orders', scope: 'today' })} />
      </div>
    </Screen>
  );
}

export function ManagerDashboard() {
  const { data, go, setDraft, logout } = useStore();
  const today = data.orders.filter((o) => isToday(o.createdAt));
  const refundsToday = data.orders.flatMap((o) => o.refunds).filter((r) => isToday(r.at));
  const sales = today.reduce((s, o) => s + o.total, 0) - refundsToday.reduce((s, r) => s + r.amount, 0);

  return (
    <Screen
      header={<Header title="Manager Dashboard" />}
      footer={
        <>
          <button
            className="btn btn-outline btn-foot"
            onClick={() => {
              setDraft(null);
              go({ name: 'lookup', mode: 'order' });
            }}
          >
            <Icon name="plus" size={22} /> Start new order
          </button>
          <span className="foot-spacer" />
          <button className="btn btn-outline btn-foot btn-wide" onClick={logout}>
            Log out
          </button>
        </>
      }
    >
      <h1 className="page-h1">Manager dashboard</h1>
      <div className="action-grid cols-4 compact">
        <ActionCard icon="list" color="red" title="Order history" desc="View and search all orders" onClick={() => go({ name: 'orders', scope: 'all' })} />
        <ActionCard icon="undo" color="navy" title="Refunds" desc="Manager password required" onClick={() => go({ name: 'orders', scope: 'all', refundHint: true })} />
        <ActionCard icon="book" color="green" title="Menu management" desc="Add, edit or hide items" onClick={() => go({ name: 'menuAdmin' })} />
        <ActionCard icon="users" color="orange" title="Customer records" desc="Look up and edit customers" onClick={() => go({ name: 'lookup', mode: 'records' })} />
      </div>
      <div className="stat-grid">
        <div className="stat">
          <div className="stat-label">Orders today</div>
          <div className="stat-value">{today.length}</div>
        </div>
        <div className="stat">
          <div className="stat-label">Sales today</div>
          <div className="stat-value">{money(sales)}</div>
        </div>
        <div className="stat">
          <div className="stat-label">Refunds</div>
          <div className="stat-value">{refundsToday.length}</div>
        </div>
      </div>
    </Screen>
  );
}
