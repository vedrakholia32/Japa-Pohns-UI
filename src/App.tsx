import { useEffect } from 'react';
import { useStore } from './store';
import { Goodbye, SignIn, Splash } from './screens/Auth';
import { EmployeeDashboard, ManagerDashboard } from './screens/Dashboards';
import { CustomerForm, CustomerLookup } from './screens/Customers';
import { Cart, Customize, MenuScreen } from './screens/Ordering';
import { Approved, PayCard, PayMethod, Receipt } from './screens/Payment';
import { IssueRefund, MenuAdmin, MenuEdit, OrderDetail, OrderHistory } from './screens/Manager';
import { Modal } from './components/Layout';
import type { Route } from './types';

const PUBLIC: Route['name'][] = ['splash', 'signin', 'goodbye'];
const MANAGER_ONLY: Route['name'][] = ['refund', 'menuAdmin', 'menuEdit'];

export default function App() {
  const { error, clearError } = useStore();
  return (
    <>
      <Screens />
      <Modal
        open={!!error}
        onClose={clearError}
        tone="danger"
        title="Something went wrong"
        message={error}
        actions={
          <button className="btn btn-red" onClick={clearError}>
            OK
          </button>
        }
      />
    </>
  );
}

function Screens() {
  const { route, user, go } = useStore();

  const blocked = (!user && !PUBLIC.includes(route.name)) || (user?.role !== 'manager' && MANAGER_ONLY.includes(route.name));
  useEffect(() => {
    if (blocked) go(user ? { name: 'dashboard' } : { name: 'splash' });
  }, [blocked, user, go]);
  if (blocked) return null;

  switch (route.name) {
    case 'splash':
      return <Splash />;
    case 'signin':
      return <SignIn />;
    case 'goodbye':
      return <Goodbye />;
    case 'dashboard':
      return user?.role === 'manager' ? <ManagerDashboard /> : <EmployeeDashboard />;
    case 'lookup':
      return <CustomerLookup key={`${route.mode}-${route.customerId ?? ''}`} mode={route.mode} customerId={route.customerId} notice={route.notice} />;
    case 'customerForm':
      return <CustomerForm mode={route.mode} customerId={route.customerId} phone={route.phone} />;
    case 'menu':
      return <MenuScreen toast={route.toast} />;
    case 'customize':
      return <Customize itemId={route.itemId} />;
    case 'cart':
      return <Cart />;
    case 'payMethod':
      return <PayMethod />;
    case 'payCard':
      return <PayCard />;
    case 'approved':
      return <Approved {...route} />;
    case 'receipt':
      return <Receipt key={route.orderId} orderId={route.orderId} context={route.context} />;
    case 'orders':
      return <OrderHistory scope={route.scope} refundHint={route.refundHint} />;
    case 'orderDetail':
      return <OrderDetail key={route.orderId} orderId={route.orderId} />;
    case 'refund':
      return <IssueRefund orderId={route.orderId} />;
    case 'menuAdmin':
      return <MenuAdmin />;
    case 'menuEdit':
      return <MenuEdit itemId={route.itemId} />;
  }
}
