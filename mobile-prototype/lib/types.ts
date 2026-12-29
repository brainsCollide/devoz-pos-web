export type PaymentMethod = 'cash' | 'qris' | 'transfer';
export type OrderStatus = 'paid' | 'open' | 'refunded' | 'void';
export type OrderType = 'dine_in' | 'takeaway';

export type Outlet = {
  id: string;
  name: string;
  address: string;
  deviceCode: string;
  deviceName: string;
};

export type Category = { id: string; name: string };

export type Product = {
  id: string;
  name: string;
  sku: string;
  categoryId: string;
  price: number;
  image: string;
  description: string;
  available: boolean;
};

export type CartLine = {
  productId: string;
  name: string;
  price: number;
  qty: number;
  note: string;
  image: string;
};

export type Discount = { type: 'none' | 'percent' | 'nominal'; value: number };

export type Payment = { id: string; method: PaymentMethod; amount: number; tendered?: number; at: string };

export type OrderItem = { productId: string; name: string; price: number; qty: number; note: string };

export type Transaction = {
  id: string;
  receiptNo: string;
  createdAt: string;
  orderType: OrderType;
  table?: string;
  cashier: string;
  items: OrderItem[];
  discount: Discount;
  subtotal: number;
  discountAmount: number;
  service: number;
  tax: number;
  rounding: number;
  total: number;
  payments: Payment[];
  status: OrderStatus;
};

export type Ingredient = {
  id: string;
  name: string;
  unit: string;
  stock: number;
  minStock: number;
};

export type StockReason = 'sale' | 'purchase' | 'adjust' | 'void_return' | 'refund_return';

export type StockMovement = {
  id: string;
  ingredientId: string;
  qty: number;
  reason: StockReason;
  note: string;
  at: string;
  by: string;
};

export type Period = 'day' | 'week' | 'month';

export type PeriodReport = {
  period: Period;
  label: string;
  rangeLabel: string;
  revenue: number;
  transactions: number;
  avg: number;
  deltaPct: number;
  series: { label: string; value: number }[];
  seriesCaption: string;
  byMethod: { method: PaymentMethod; amount: number; count: number }[];
  byCategory: { categoryId: string; amount: number }[];
  topProducts: { productId: string; name: string; qty: number; revenue: number }[];
};
