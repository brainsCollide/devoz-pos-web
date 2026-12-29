'use client';

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { receiptNumber } from '@/lib/format';
import {
  CATEGORIES,
  INGREDIENTS,
  OUTLETS,
  PRODUCTS,
  TABLES,
  USER,
  createSeedTransactions,
  createStockMovements,
} from '@/lib/mock-data';
import { summarizeItems } from '@/lib/totals';
import type {
  CartLine,
  Discount,
  Ingredient,
  OrderStatus,
  OrderType,
  Outlet,
  PaymentMethod,
  Product,
  StockMovement,
  Transaction,
} from '@/lib/types';

export type AuthStage = 'login' | 'forgot' | 'outlet';
export type Tab = 'home' | 'pos' | 'transactions' | 'products' | 'more';
export type Overlay = 'inventory' | 'reports' | null;

export type CartState = {
  lines: CartLine[];
  orderType: OrderType;
  tableId: string | null;
  discount: Discount;
};

export type CheckoutInput = { method: PaymentMethod; tendered?: number };

type AppContextValue = {
  stage: AuthStage;
  loggedIn: boolean;
  user: typeof USER;
  outlet: Outlet | null;
  tab: Tab;
  overlay: Overlay;
  cart: CartState;
  products: Product[];
  transactions: Transaction[];
  ingredients: Ingredient[];
  movements: StockMovement[];
  toast: string | null;
  categories: typeof CATEGORIES;
  tables: typeof TABLES;
  outlets: typeof OUTLETS;
  // auth
  login: (email: string) => void;
  openForgot: () => void;
  backToLogin: () => void;
  chooseOutlet: (outletId: string) => void;
  switchOutlet: () => void;
  cancelOutletSwitch: () => void;
  logout: () => void;
  // navigation
  setTab: (tab: Tab) => void;
  openOverlay: (overlay: Exclude<Overlay, null>) => void;
  closeOverlay: () => void;
  // cart
  addToCart: (product: Product) => void;
  setQty: (productId: string, qty: number) => void;
  setNote: (productId: string, note: string) => void;
  removeLine: (productId: string) => void;
  clearCart: () => void;
  setOrderType: (type: OrderType) => void;
  setTable: (tableId: string | null) => void;
  setDiscount: (discount: Discount) => void;
  checkout: (input: CheckoutInput) => Transaction;
  // products
  toggleAvailability: (productId: string) => void;
  // feedback
  showToast: (message: string) => void;
};

const emptyCart: CartState = {
  lines: [],
  orderType: 'dine_in',
  tableId: null,
  discount: { type: 'none', value: 0 },
};

const AppContext = createContext<AppContextValue | null>(null);

function isSameCalendarDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [stage, setStage] = useState<AuthStage>('login');
  const [loggedIn, setLoggedIn] = useState(false);
  const [user, setUser] = useState(USER);
  const [outlet, setOutlet] = useState<Outlet | null>(null);
  const [tab, setTabState] = useState<Tab>('home');
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [cart, setCart] = useState<CartState>(emptyCart);
  const [products, setProducts] = useState<Product[]>(PRODUCTS);
  const [transactions, setTransactions] = useState<Transaction[]>(() => createSeedTransactions());
  const [ingredients] = useState<Ingredient[]>(INGREDIENTS);
  const [movements] = useState<StockMovement[]>(() => createStockMovements());
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2200);
  }, []);

  const login = useCallback((email: string) => {
    setUser((prev) => ({ ...prev, email }));
    setStage('outlet');
  }, []);

  const openForgot = useCallback(() => setStage('forgot'), []);
  const backToLogin = useCallback(() => setStage('login'), []);

  const chooseOutlet = useCallback((outletId: string) => {
    const found = OUTLETS.find((o) => o.id === outletId) ?? OUTLETS[0];
    setOutlet(found);
    setLoggedIn(true);
    setStage('login');
    setTabState('home');
    setOverlay(null);
    setCart(emptyCart);
  }, []);

  const switchOutlet = useCallback(() => setStage('outlet'), []);

  const cancelOutletSwitch = useCallback(() => {
    if (loggedIn) setStage('login');
  }, [loggedIn]);

  const logout = useCallback(() => {
    setLoggedIn(false);
    setOutlet(null);
    setStage('login');
    setTabState('home');
    setOverlay(null);
    setCart(emptyCart);
    setToast(null);
  }, []);

  const setTab = useCallback((next: Tab) => {
    setTabState(next);
    setOverlay(null);
  }, []);

  const openOverlay = useCallback((next: Exclude<Overlay, null>) => setOverlay(next), []);
  const closeOverlay = useCallback(() => setOverlay(null), []);

  const addToCart = useCallback((product: Product) => {
    if (!product.available) return;
    setCart((prev) => {
      const existing = prev.lines.find((l) => l.productId === product.id);
      const lines = existing
        ? prev.lines.map((l) => (l.productId === product.id ? { ...l, qty: l.qty + 1 } : l))
        : [
            ...prev.lines,
            { productId: product.id, name: product.name, price: product.price, qty: 1, note: '', image: product.image },
          ];
      return { ...prev, lines };
    });
  }, []);

  const setQty = useCallback((productId: string, qty: number) => {
    setCart((prev) => ({
      ...prev,
      lines: qty <= 0 ? prev.lines.filter((l) => l.productId !== productId) : prev.lines.map((l) => (l.productId === productId ? { ...l, qty } : l)),
    }));
  }, []);

  const setNote = useCallback((productId: string, note: string) => {
    setCart((prev) => ({
      ...prev,
      lines: prev.lines.map((l) => (l.productId === productId ? { ...l, note } : l)),
    }));
  }, []);

  const removeLine = useCallback((productId: string) => {
    setCart((prev) => ({ ...prev, lines: prev.lines.filter((l) => l.productId !== productId) }));
  }, []);

  const clearCart = useCallback(() => setCart(emptyCart), []);
  const setOrderType = useCallback((orderType: OrderType) => {
    setCart((prev) => ({ ...prev, orderType, tableId: orderType === 'takeaway' ? null : prev.tableId }));
  }, []);
  const setTable = useCallback((tableId: string | null) => setCart((prev) => ({ ...prev, tableId })), []);
  const setDiscount = useCallback((discount: Discount) => setCart((prev) => ({ ...prev, discount })), []);

  const checkout = useCallback(
    (input: CheckoutInput): Transaction => {
      if (!outlet) throw new Error('Outlet belum dipilih');
      if (cart.lines.length === 0) throw new Error('Keranjang masih kosong');
      const now = new Date();
      const totals = summarizeItems(cart.lines, cart.discount);
      const sequence = transactions.filter((t) => isSameCalendarDay(new Date(t.createdAt), now)).length + 1;
      const table = cart.orderType === 'dine_in' ? TABLES.find((t) => t.id === cart.tableId)?.name : undefined;
      const txn: Transaction = {
        id: `trx-${now.getTime()}`,
        receiptNo: receiptNumber(outlet.deviceCode, now, sequence),
        createdAt: now.toISOString(),
        orderType: cart.orderType,
        table,
        cashier: user.name,
        items: cart.lines.map((l) => ({ productId: l.productId, name: l.name, price: l.price, qty: l.qty, note: l.note })),
        discount: cart.discount,
        ...totals,
        payments: [
          {
            id: `pay-${now.getTime()}`,
            method: input.method,
            amount: totals.total,
            tendered: input.method === 'cash' ? input.tendered : undefined,
            at: now.toISOString(),
          },
        ],
        status: 'paid' as OrderStatus,
      };
      setTransactions((prev) => [txn, ...prev]);
      setCart(emptyCart);
      return txn;
    },
    [cart, outlet, transactions, user.name],
  );

  const toggleAvailability = useCallback(
    (productId: string) => {
      let nextAvailable = true;
      setProducts((prev) =>
        prev.map((p) => {
          if (p.id !== productId) return p;
          nextAvailable = !p.available;
          return { ...p, available: nextAvailable };
        }),
      );
      const name = products.find((p) => p.id === productId)?.name ?? 'Produk';
      showToast(nextAvailable ? `${name} ditandai tersedia` : `${name} ditandai habis`);
    },
    [products, showToast],
  );

  const value = useMemo<AppContextValue>(
    () => ({
      stage,
      loggedIn,
      user,
      outlet,
      tab,
      overlay,
      cart,
      products,
      transactions,
      ingredients,
      movements,
      toast,
      categories: CATEGORIES,
      tables: TABLES,
      outlets: OUTLETS,
      login,
      openForgot,
      backToLogin,
      chooseOutlet,
      switchOutlet,
      cancelOutletSwitch,
      logout,
      setTab,
      openOverlay,
      closeOverlay,
      addToCart,
      setQty,
      setNote,
      removeLine,
      clearCart,
      setOrderType,
      setTable,
      setDiscount,
      checkout,
      toggleAvailability,
      showToast,
    }),
    [
      stage, loggedIn, user, outlet, tab, overlay, cart, products, transactions, ingredients, movements, toast,
      login, openForgot, backToLogin, chooseOutlet, switchOutlet, cancelOutletSwitch, logout, setTab, openOverlay, closeOverlay,
      addToCart, setQty, setNote, removeLine, clearCart, setOrderType, setTable, setDiscount, checkout,
      toggleAvailability, showToast,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp harus dipakai di dalam AppProvider');
  return ctx;
}
