import { receiptNumber } from './format';
import { summarizeItems } from './totals';
import type {
  Category,
  Discount,
  Ingredient,
  OrderStatus,
  OrderType,
  Outlet,
  PaymentMethod,
  Product,
  StockMovement,
  Transaction,
} from './types';

export const USER = { name: 'Raka Pratama', email: 'raka@devoz.id', role: 'Owner' };

export const OUTLETS: Outlet[] = [
  { id: 'out-kemang', name: 'DevOz Kemang', address: 'Jl. Kemang Raya No. 12, Jakarta Selatan', deviceCode: 'K1', deviceName: 'Tablet Kasir 1' },
  { id: 'out-senopati', name: 'DevOz Senopati', address: 'Jl. Senopati No. 45, Jakarta Selatan', deviceCode: 'S1', deviceName: 'Tablet Kasir 1' },
  { id: 'out-bsd', name: 'DevOz BSD', address: 'Ruko BSD Green Office Park, Tangerang', deviceCode: 'B1', deviceName: 'Tablet Kasir 1' },
];

export const CATEGORIES: Category[] = [
  { id: 'kopi', name: 'Kopi' },
  { id: 'non-kopi', name: 'Non Kopi' },
  { id: 'makanan', name: 'Makanan' },
  { id: 'roti', name: 'Roti & Pastry' },
  { id: 'minuman', name: 'Minuman' },
];

export const PRODUCTS: Product[] = [
  {
    id: 'p-kopi-susu', name: 'Kopi Susu Gula Aren', sku: 'KOP-001', categoryId: 'kopi', price: 24000,
    image: '/products/kopi-susu.png', available: true,
    description: 'Espresso double shot, susu segar, dan gula aren cair. Disajikan dingin.',
  },
  {
    id: 'p-americano', name: 'Americano', sku: 'KOP-002', categoryId: 'kopi', price: 20000,
    image: '/products/americano.png', available: true,
    description: 'Espresso dengan air panas, pilihan biji house blend.',
  },
  {
    id: 'p-cappuccino', name: 'Cappuccino', sku: 'KOP-003', categoryId: 'kopi', price: 26000,
    image: '/products/cappuccino.png', available: true,
    description: 'Espresso, susu steamed, dan busa susu tebal.',
  },
  {
    id: 'p-matcha', name: 'Matcha Latte', sku: 'NKP-001', categoryId: 'non-kopi', price: 28000,
    image: '/products/matcha-latte.png', available: true,
    description: 'Matcha Jepang dengan susu segar, disajikan dingin.',
  },
  {
    id: 'p-nasi-goreng', name: 'Nasi Goreng Kampung', sku: 'MAK-001', categoryId: 'makanan', price: 32000,
    image: '/products/nasi-goreng.png', available: true,
    description: 'Nasi goreng bumbu kampung, telur mata sapi, acar, dan kerupuk.',
  },
  {
    id: 'p-ayam-geprek', name: 'Ayam Geprek Sambal Ijo', sku: 'MAK-002', categoryId: 'makanan', price: 30000,
    image: '/products/ayam-geprek.png', available: true,
    description: 'Ayam goreng crispy digeprek sambal ijo, nasi putih, dan lalapan.',
  },
  {
    id: 'p-croissant', name: 'Butter Croissant', sku: 'RTP-001', categoryId: 'roti', price: 22000,
    image: '/products/croissant.png', available: true,
    description: 'Croissant mentega berlapis, dipanggang setiap pagi.',
  },
  {
    id: 'p-roti-bakar', name: 'Roti Bakar Cokelat', sku: 'RTP-002', categoryId: 'roti', price: 18000,
    image: '/products/roti-bakar.png', available: true,
    description: 'Roti tawar bakar isi cokelat lumer dan taburan keju.',
  },
  {
    id: 'p-es-teh', name: 'Es Teh Manis', sku: 'MIN-001', categoryId: 'minuman', price: 10000,
    image: '/products/es-teh.png', available: true,
    description: 'Teh tubruk manis dengan es batu.',
  },
  {
    id: 'p-air-mineral', name: 'Air Mineral', sku: 'MIN-002', categoryId: 'minuman', price: 8000,
    image: '/products/air-mineral.png', available: true,
    description: 'Air mineral botol 600 ml.',
  },
];

export const TABLES = [
  { id: 't1', name: 'Meja 01', area: 'Indoor' },
  { id: 't2', name: 'Meja 02', area: 'Indoor' },
  { id: 't3', name: 'Meja 03', area: 'Indoor' },
  { id: 't4', name: 'Meja 04', area: 'Indoor' },
  { id: 't5', name: 'Meja 05', area: 'Indoor' },
  { id: 't6', name: 'Meja 06', area: 'Outdoor' },
  { id: 't7', name: 'Meja 07', area: 'Outdoor' },
  { id: 't8', name: 'Meja 08', area: 'Outdoor' },
];

export const INGREDIENTS: Ingredient[] = [
  { id: 'ing-kopi', name: 'Biji Kopi Arabika', unit: 'g', stock: 2400, minStock: 800 },
  { id: 'ing-susu', name: 'Susu Segar', unit: 'ml', stock: 8600, minStock: 3000 },
  { id: 'ing-aren', name: 'Gula Aren Cair', unit: 'ml', stock: 1200, minStock: 1500 },
  { id: 'ing-matcha', name: 'Matcha Bubuk', unit: 'g', stock: 260, minStock: 400 },
  { id: 'ing-teh', name: 'Teh Celup', unit: 'pcs', stock: 38, minStock: 80 },
  { id: 'ing-beras', name: 'Beras', unit: 'g', stock: 12000, minStock: 4000 },
  { id: 'ing-ayam', name: 'Ayam Fillet', unit: 'g', stock: 900, minStock: 1500 },
  { id: 'ing-cokelat', name: 'Cokelat Batang', unit: 'g', stock: 0, minStock: 500 },
  { id: 'ing-tepung', name: 'Tepung Terigu', unit: 'g', stock: 5200, minStock: 2000 },
  { id: 'ing-keju', name: 'Keju Parut', unit: 'g', stock: 750, minStock: 400 },
];

function dateAt(daysAgo: number, hour: number, minute: number) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d;
}

export function createStockMovements(): StockMovement[] {
  const rows: Omit<StockMovement, 'id'>[] = [
    { ingredientId: 'ing-susu', qty: -1800, reason: 'sale', note: 'Penjualan harian', at: dateAt(0, 12, 38).toISOString(), by: 'Sari Wulandari' },
    { ingredientId: 'ing-kopi', qty: -420, reason: 'sale', note: 'Penjualan harian', at: dateAt(0, 12, 38).toISOString(), by: 'Sari Wulandari' },
    { ingredientId: 'ing-teh', qty: 200, reason: 'purchase', note: 'Pembelian dari supplier', at: dateAt(0, 11, 5).toISOString(), by: 'Raka Pratama' },
    { ingredientId: 'ing-ayam', qty: -450, reason: 'sale', note: 'Penjualan harian', at: dateAt(0, 12, 35).toISOString(), by: 'Sari Wulandari' },
    { ingredientId: 'ing-cokelat', qty: -500, reason: 'sale', note: 'Penjualan harian', at: dateAt(0, 10, 22).toISOString(), by: 'Sari Wulandari' },
    { ingredientId: 'ing-cokelat', qty: -250, reason: 'adjust', note: 'Stok rusak', at: dateAt(0, 9, 50).toISOString(), by: 'Raka Pratama' },
    { ingredientId: 'ing-aren', qty: -600, reason: 'sale', note: 'Penjualan harian', at: dateAt(0, 8, 20).toISOString(), by: 'Sari Wulandari' },
    { ingredientId: 'ing-matcha', qty: 1000, reason: 'purchase', note: 'Pembelian dari supplier', at: dateAt(1, 16, 40).toISOString(), by: 'Raka Pratama' },
    { ingredientId: 'ing-beras', qty: -640, reason: 'sale', note: 'Penjualan harian', at: dateAt(1, 14, 12).toISOString(), by: 'Sari Wulandari' },
    { ingredientId: 'ing-keju', qty: -250, reason: 'sale', note: 'Penjualan harian', at: dateAt(1, 13, 0).toISOString(), by: 'Sari Wulandari' },
    { ingredientId: 'ing-tepung', qty: 2500, reason: 'purchase', note: 'Pembelian dari supplier', at: dateAt(1, 11, 15).toISOString(), by: 'Raka Pratama' },
    { ingredientId: 'ing-susu', qty: -900, reason: 'refund_return', note: 'Refund pembelian', at: dateAt(1, 10, 5).toISOString(), by: 'Sari Wulandari' },
    { ingredientId: 'ing-kopi', qty: 500, reason: 'void_return', note: 'Void item Americano', at: dateAt(1, 9, 30).toISOString(), by: 'Sari Wulandari' },
    { ingredientId: 'ing-keju', qty: 500, reason: 'purchase', note: 'Pembelian dari supplier', at: dateAt(2, 15, 10).toISOString(), by: 'Raka Pratama' },
  ];
  return rows
    .filter((r) => INGREDIENTS.some((i) => i.id === r.ingredientId))
    .map((r, index) => ({ ...r, id: `sm-${String(index + 1).padStart(2, '0')}` }))
    .sort((a, b) => b.at.localeCompare(a.at));
}

type SeedLine = { productId: string; qty: number; note?: string };

type SeedOrder = {
  dayOffset: number;
  hour: number;
  minute: number;
  seq: number;
  orderType: OrderType;
  table?: string;
  cashier: string;
  lines: SeedLine[];
  discount?: Discount;
  status: OrderStatus;
  method?: PaymentMethod;
};

function buildTransaction(seed: SeedOrder): Transaction {
  const date = dateAt(seed.dayOffset, seed.hour, seed.minute);
  const items = seed.lines.map((line) => {
    const product = PRODUCTS.find((p) => p.id === line.productId);
    if (!product) throw new Error(`Produk mock tidak ditemukan: ${line.productId}`);
    return { productId: product.id, name: product.name, price: product.price, qty: line.qty, note: line.note ?? '' };
  });
  const discount = seed.discount ?? { type: 'none', value: 0 };
  const totals = summarizeItems(items, discount);
  const paid = seed.status !== 'open';
  return {
    id: `trx-${seed.dayOffset}-${seed.seq}`,
    receiptNo: receiptNumber('K1', date, seed.seq),
    createdAt: date.toISOString(),
    orderType: seed.orderType,
    table: seed.orderType === 'dine_in' ? seed.table : undefined,
    cashier: seed.cashier,
    items,
    discount,
    ...totals,
    payments: paid
      ? [{ id: `pay-${seed.dayOffset}-${seed.seq}`, method: seed.method ?? 'cash', amount: totals.total, at: date.toISOString() }]
      : [],
    status: seed.status,
  };
}

export function createSeedTransactions(): Transaction[] {
  const cashier = 'Sari Wulandari';
  const owner = 'Raka Pratama';
  const seeds: SeedOrder[] = [
    // Hari ini
    { dayOffset: 0, hour: 8, minute: 12, seq: 1, orderType: 'dine_in', table: 'Meja 02', cashier, status: 'paid', method: 'cash',
      lines: [{ productId: 'p-kopi-susu', qty: 1 }, { productId: 'p-croissant', qty: 1 }] },
    { dayOffset: 0, hour: 9, minute: 5, seq: 2, orderType: 'takeaway', cashier, status: 'paid', method: 'qris',
      lines: [{ productId: 'p-americano', qty: 1 }, { productId: 'p-roti-bakar', qty: 1, note: 'Tanpa keju' }] },
    { dayOffset: 0, hour: 10, minute: 18, seq: 3, orderType: 'takeaway', cashier, status: 'paid', method: 'qris',
      lines: [{ productId: 'p-matcha', qty: 2 }] },
    { dayOffset: 0, hour: 11, minute: 42, seq: 4, orderType: 'dine_in', table: 'Meja 05', cashier, status: 'paid', method: 'cash',
      lines: [{ productId: 'p-nasi-goreng', qty: 2 }, { productId: 'p-es-teh', qty: 2 }] },
    { dayOffset: 0, hour: 12, minute: 30, seq: 5, orderType: 'dine_in', table: 'Meja 01', cashier: owner, status: 'paid', method: 'transfer',
      discount: { type: 'percent', value: 10 },
      lines: [{ productId: 'p-ayam-geprek', qty: 3, note: 'Sambal terpisah' }, { productId: 'p-es-teh', qty: 3 }, { productId: 'p-air-mineral', qty: 1 }] },
    { dayOffset: 0, hour: 13, minute: 24, seq: 6, orderType: 'takeaway', cashier, status: 'paid', method: 'cash',
      lines: [{ productId: 'p-cappuccino', qty: 1 }, { productId: 'p-croissant', qty: 2 }] },
    { dayOffset: 0, hour: 15, minute: 10, seq: 7, orderType: 'dine_in', table: 'Meja 03', cashier, status: 'open',
      lines: [{ productId: 'p-kopi-susu', qty: 2 }, { productId: 'p-nasi-goreng', qty: 1 }, { productId: 'p-air-mineral', qty: 2 }] },
    { dayOffset: 0, hour: 16, minute: 2, seq: 8, orderType: 'takeaway', cashier, status: 'refunded', method: 'qris',
      lines: [{ productId: 'p-americano', qty: 2 }] },
    // Kemarin
    { dayOffset: 1, hour: 8, minute: 40, seq: 1, orderType: 'dine_in', table: 'Meja 04', cashier, status: 'paid', method: 'cash',
      lines: [{ productId: 'p-kopi-susu', qty: 2 }, { productId: 'p-croissant', qty: 1 }] },
    { dayOffset: 1, hour: 9, minute: 55, seq: 2, orderType: 'takeaway', cashier, status: 'paid', method: 'qris',
      lines: [{ productId: 'p-nasi-goreng', qty: 1 }, { productId: 'p-es-teh', qty: 2 }] },
    { dayOffset: 1, hour: 11, minute: 20, seq: 3, orderType: 'dine_in', table: 'Meja 07', cashier, status: 'paid', method: 'cash',
      lines: [{ productId: 'p-ayam-geprek', qty: 1 }, { productId: 'p-air-mineral', qty: 1 }] },
    { dayOffset: 1, hour: 12, minute: 45, seq: 4, orderType: 'dine_in', table: 'Meja 02', cashier, status: 'paid', method: 'transfer',
      lines: [{ productId: 'p-matcha', qty: 2 }, { productId: 'p-roti-bakar', qty: 1 }] },
    { dayOffset: 1, hour: 14, minute: 10, seq: 5, orderType: 'takeaway', cashier, status: 'paid', method: 'qris',
      lines: [{ productId: 'p-cappuccino', qty: 2 }] },
    { dayOffset: 1, hour: 15, minute: 35, seq: 6, orderType: 'takeaway', cashier: owner, status: 'paid', method: 'cash',
      lines: [{ productId: 'p-americano', qty: 1 }, { productId: 'p-croissant', qty: 1 }] },
    { dayOffset: 1, hour: 16, minute: 50, seq: 7, orderType: 'dine_in', table: 'Meja 06', cashier, status: 'paid', method: 'cash',
      lines: [{ productId: 'p-es-teh', qty: 4 }] },
  ];
  return seeds.map(buildTransaction).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
