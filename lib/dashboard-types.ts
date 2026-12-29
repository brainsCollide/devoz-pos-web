// Bentuk data dari endpoint /api/v1 yang dipakai halaman dashboard.
export type Outlet = {
  id: string;
  name: string;
  service_bp: number;
  tax_bp: number;
  tax_inclusive: boolean;
  round_to: number;
  receipt_footer: string;
};

export type Device = {
  id: string;
  name: string;
  outlet_id: string;
  active: boolean;
};

export type Category = { id: string; name: string; active: boolean };

export type Product = {
  id: string;
  category_id: string | null;
  name: string;
  sku: string | null;
  price: number;
  image_url: string | null;
  active: boolean;
};

export type ModifierGroupKind = 'variant' | 'addon';

export type ModifierGroup = {
  id: string;
  name: string;
  min_select: number;
  max_select: number;
  active: boolean;
};

export type Modifier = {
  id: string;
  group_id: string;
  name: string;
  price: number;
  active: boolean;
};

export type ProductGroup = { product_id: string; group_id: string };

export type ModifierGroupInput = {
  id?: string;
  name: string;
  kind: ModifierGroupKind;
  maxSelect: number;
};

export type ModifierInput = {
  id?: string;
  groupId: string;
  name: string;
  price: number;
};

export type OutletInput = {
  outletId: string;
  name: string;
  servicePct: number;
  taxPct: number;
  taxInclusive: boolean;
  roundTo: number;
  receiptFooter: string;
};

export type Ingredient = {
  id: string;
  name: string;
  unit: string;
  min_qty: number;
  active: boolean;
  stock: number;
};

export type IngredientInput = {
  id?: string;
  name: string;
  unit: string;
  minQty: number;
};

export type StockAdjustInput = { id: string; qty: number; reason: string };

export type RecipeItem = { product_id: string; ingredient_id: string; qty: number };

export type RecipeItemInput = { ingredientId: string; qty: number };

export type ProductInput = {
  id?: string;
  name: string;
  sku: string;
  categoryId: string | null;
  price: number;
  imageUrl: string;
};

export type CategoryInput = { id?: string; name: string };

export type EmployeeRole = 'owner' | 'kasir' | 'pelayan';

export type Employee = {
  id: string;
  name: string;
  role: EmployeeRole;
  active: boolean;
};

export type EmployeeInput = {
  id?: string;
  name: string;
  role: EmployeeRole;
  pin?: string;
};

export type DiningTable = {
  id: string;
  outlet_id: string;
  area: string;
  name: string;
  active: boolean;
};

export type DiningTableInput = {
  id?: string;
  name: string;
  area: string;
  outletId: string;
};

export type DeviceToken = { id: string; token: string };

export type SubscriptionState = 'active' | 'grace' | 'expired';

export type Subscription = {
  plan: string;
  until: string;
  grace_until: string;
  grace_days: number;
  state: SubscriptionState;
  days_left: number;
};

export type ActionResult<T = null> = { ok: true; data: T } | { ok: false; error: string };
