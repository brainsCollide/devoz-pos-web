'use client';

import { AppProvider, useApp } from './app-provider';
import AuthScreen from './auth-screen';
import BottomNav from './bottom-nav';
import DashboardScreen from './dashboard-screen';
import InventoryScreen from './inventory-screen';
import PosScreen from './pos-screen';
import ProductsScreen from './products-screen';
import ProfileScreen from './profile-screen';
import ReportsScreen from './reports-screen';
import TransactionsScreen from './transactions-screen';
import { ToastHost } from './ui';

function MainApp() {
  const { tab, overlay } = useApp();

  let screen = <DashboardScreen />;
  if (overlay === 'inventory') screen = <InventoryScreen />;
  else if (overlay === 'reports') screen = <ReportsScreen />;
  else if (tab === 'pos') screen = <PosScreen />;
  else if (tab === 'transactions') screen = <TransactionsScreen />;
  else if (tab === 'products') screen = <ProductsScreen />;
  else if (tab === 'more') screen = <ProfileScreen />;

  return (
    <>
      <main className="relative flex min-h-0 flex-1 flex-col">{screen}</main>
      <BottomNav />
    </>
  );
}

function Frame() {
  const { loggedIn, stage, toast } = useApp();
  const showApp = loggedIn && stage !== 'outlet';
  return (
    <div className="flex min-h-dvh justify-center bg-slate-200 dark:bg-slate-100 sm:items-center sm:p-4">
      <div className="relative flex h-dvh w-full max-w-[430px] flex-col overflow-hidden bg-slate-50 sm:h-[min(900px,calc(100dvh-2rem))] sm:rounded-[2.25rem] sm:border sm:border-slate-300 sm:shadow-2xl">
        {showApp ? <MainApp /> : <AuthScreen />}
        <ToastHost toast={toast} />
      </div>
    </div>
  );
}

export default function PosApp() {
  return (
    <AppProvider>
      <Frame />
    </AppProvider>
  );
}
