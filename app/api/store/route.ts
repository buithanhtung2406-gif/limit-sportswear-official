import { after, NextResponse } from "next/server";
import {
  buildStaffAccessRecord,
  isAdminSession,
  isPastMonth,
  isPastMonthUnlocked,
  type StaffAccessSettings,
} from "@/lib/admin-auth";
import { mutateJsonState, readJsonState } from "@/lib/d1-json-store";
import { vietnamProvinceFromAddress } from "@/lib/vietnam-province";
import { cashFlowDirection, isCashFlowType } from "@/lib/cash-flow";
import {
  DEFAULT_COMBO_RULES,
  catalogIdentityKey,
  fullSetDefinition,
  isDefaultComboSku,
  nameSlug,
  productPriceKey,
  type ComboComponent,
  type ComboRule,
} from "@/lib/combo-rules";
import { vietnamDateKey } from "@/lib/dates";
import {
  calculateShopeeNetOrderValue,
  groupShopeeRows,
  inactiveShopeeStatus,
  returnedShopeeStatus,
  shopeeOrderKey,
} from "@/lib/shopee";
import { safeEqual } from "@/lib/staff-password";
import {
  DEFAULT_TELEGRAM_SETTINGS,
  answerTelegramCallback,
  editTelegramMessage,
  escapeHtml,
  formatDailyReportMessage,
  formatLowStockMessage,
  formatNewOrderMessage,
  formatOrderDraftPreviewMessage,
  formatTestMessage,
  sendTelegramMessage,
  sendTelegramMessageWithButtons,
  setTelegramWebhook,
  type TelegramPendingOrder,
  type TelegramSettings,
} from "@/lib/telegram";
import { parseOrderMessage } from "@/lib/order-message-parser";

export const dynamic = "force-dynamic";

type Product = {
  id: number;
  sku: string;
  name: string;
  color: string;
  size: string;
  salePrice: number;
  stock: number;
  lowStockThreshold: number;
};
type OrderItem = {
  productId: number;
  sku: string;
  productName: string;
  color: string;
  size: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
};
type OrderItemInput = Partial<Omit<OrderItem, "unitPrice" | "lineTotal">>;
type Order = {
  id: number;
  code: string;
  customerName: string;
  phone: string;
  address: string;
  salesChannel: string;
  shippingProvider: string;
  shippingNote: string;
  trackingCode: string;
  shippingFee: number;
  deliveryStatus: string;
  paymentStatus: string;
  paymentMethod: string;
  orderDate: string;
  subtotal: number;
  discountType: string;
  discountValue: number;
  discountAmount: number;
  surcharge: number;
  totalAmount: number;
  productId: number;
  productName: string;
  color: string;
  size: string;
  quantity: number;
  items: OrderItem[];
  reconciliationStatus: string;
  returned: number;
  stockDeducted: boolean;
};
type OrderInput = {
  customerName?: string;
  phone?: string;
  address?: string;
  salesChannel?: string;
  shippingProvider?: string;
  shippingNote?: string;
  trackingCode?: string;
  shippingFee?: number;
  productId?: number;
  sku?: string;
  productName?: string;
  color?: string;
  size?: string;
  quantity?: number;
  items?: OrderItemInput[];
  deliveryStatus?: string;
  paymentStatus?: string;
  paymentMethod?: string;
  discountType?: string;
  discountValue?: number;
  surcharge?: number;
  orderDate?: string;
};

const isPaidOrder = (status: string) =>
  status === "Đã thanh toán" || status === "Đã nhận";
const deliveryUsesStock = (status: string) =>
  status === "Đang giao" || status === "Đã giao";
const manualOrderRevenue = (
  order: Pick<Order, "totalAmount" | "shippingFee" | "paymentStatus">,
) =>
  isPaidOrder(order.paymentStatus)
    ? Math.max(0, order.totalAmount - (order.shippingFee || 0))
    : 0;
type Cash = {
  id: number;
  type: string;
  category: string;
  amount: number;
  partner: string;
  reference: string;
  note: string;
  transactionDate: string;
};
type CashInput = Partial<Omit<Cash, "id">>;
type Movement = {
  id: number;
  quantityChange: number;
  reason: string;
  createdAt: string;
  sku: string;
  productName: string;
  color?: string;
  size?: string;
  note?: string;
  orderCode?: string;
};
type Reconciliation = {
  id: number;
  orderId: number;
  orderCode: string;
  customerName: string;
  status: string;
  discrepancyType: string;
  expectedAmount: number;
  actualAmount: number;
  note: string;
  resolvedAt?: string;
};
type ReturnItem = {
  id: number;
  orderId: number;
  orderCode: string;
  quantity: number;
  refundAmount: number;
  reason: string;
  createdAt: string;
  source?: "manual" | "shopee";
  previousDeliveryStatus?: string;
  previousPaymentStatus?: string;
  previousStockDeducted?: boolean;
  previousShipmentStatus?: string;
  previousShopeeRows?: Array<{
    id: number;
    orderStatus: string;
    stockDeducted: boolean;
  }>;
};
type Audit = {
  id: number;
  entityType: string;
  entityId: number;
  action: string;
  details: string;
  createdAt: string;
};
type TaxDeclaration = {
  id: number;
  period: string;
  revenue: number;
  shopeeRevenue: number;
  facebookRevenue: number;
  storeRevenue: number;
  vatRate: number;
  pitRate: number;
  vatAmount: number;
  pitAmount: number;
  status: string;
  note: string;
  createdAt: string;
};
type ShopeeRow = {
  id: number;
  orderCode?: string;
  orderDate: string;
  buyer: string;
  sku: string;
  color: string;
  size: string;
  productName: string;
  orderStatus: string;
  trackingCode: string;
  originalPrice: number;
  sellerDiscount: number;
  shopeeDiscount: number;
  totalSellerDiscount: number;
  promotionalPrice: number;
  quantity: number;
  buyerProductPayment: number;
  orderValue: number;
  shopVoucher: number;
  shopeeVoucher: number;
  shopeeCoins: number;
  sellerCoinCashback: number;
  shopeeComboDiscount: number;
  shopComboDiscount: number;
  cardDiscount: number;
  tradeInBonus: number;
  sellerTradeInBonus: number;
  expectedShippingFee: number;
  buyerShippingFee: number;
  shopeeShippingSubsidy: number;
  returnShippingFee: number;
  buyerTotalPaid: number;
  paymentMethod: string;
  fixedFee: number;
  serviceFee: number;
  transactionFee: number;
  province: string;
  netOrderValue: number;
  stockDeducted: boolean;
  stockIssue: string;
};
type SpxRow = {
  id: number;
  createDate: string;
  trackingCode: string;
  status: string;
  sku: string;
  color: string;
  size: string;
  province: string;
  recipient: string;
  provider: string;
  shippingNote: string;
  sourceOrderCode: string;
  orderValue: number;
  codAmount: number;
  failedDelivery: number;
  shippingFee: number;
  total: number;
};
type InventoryRow = {
  id: number;
  snapshotDate: string;
  sku: string;
  itemType: string;
  color: string;
  sizeS: number;
  sizeM: number;
  sizeL: number;
  freeSize: number;
  oversize: number;
  total: number;
  note: string;
};
type CatalogRow = {
  id: number;
  sku: string;
  name: string;
  price: number;
  costPrice: number;
};
type NamedOption = { id: string; name: string };
type DashboardSettings = {
  defaultPeriod: "month" | "week";
  revenueChart: "line" | "bar" | "area";
  channelChart: "cards" | "bar" | "pie";
  cityChart: "area" | "bar" | "line";
  stockChart: "table" | "bar" | "pie";
};
type StoreSettings = {
  orderChannels: NamedOption[];
  shippingProviders: NamedOption[];
  dashboard: DashboardSettings;
  comboRules?: ComboRule[];
  telegram?: TelegramSettings;
  staffAccess?: StaffAccessSettings;
};
type StoreState = {
  monthlyPlatformFees: Record<string, number>;
  products: Product[];
  orders: Order[];
  cash: Cash[];
  movements: Movement[];
  reconciliations: Reconciliation[];
  returns: ReturnItem[];
  audit: Audit[];
  taxDeclarations: TaxDeclaration[];
  shopeeRows: ShopeeRow[];
  spxRows: SpxRow[];
  inventoryRows: InventoryRow[];
  catalogRows: CatalogRow[];
  pendingTelegramOrders?: TelegramPendingOrder[];
  settings: StoreSettings;
  nextId: number;
};

const DEFAULT_DASHBOARD: DashboardSettings = {
  defaultPeriod: "month",
  revenueChart: "line",
  channelChart: "cards",
  cityChart: "area",
  stockChart: "table",
};
const DEFAULT_SHIPPING_PROVIDERS: NamedOption[] = [
  { id: "spx", name: "SPX" },
  { id: "ghn", name: "Giao hàng nhanh" },
  { id: "viettel-post", name: "Viettel Post" },
  { id: "other", name: "Khác" },
];
const AUTO_INCOME_NOTE = "Tự động từ đơn hàng";

const jsonError = (error: string, status = 400) =>
  NextResponse.json({ error }, { status });
const nowIso = () => new Date().toISOString();

function emptyState(): StoreState {
  return {
    monthlyPlatformFees: {},
    products: [],
    orders: [],
    cash: [],
    movements: [],
    reconciliations: [],
    returns: [],
    audit: [],
    taxDeclarations: [],
    shopeeRows: [],
    spxRows: [],
    inventoryRows: [],
    catalogRows: [],
    pendingTelegramOrders: [],
    settings: {
      orderChannels: [
        { id: "shopee", name: "Shopee" },
        { id: "store", name: "Tại cửa hàng" },
      ],
      shippingProviders: structuredClone(DEFAULT_SHIPPING_PROVIDERS),
      dashboard: { ...DEFAULT_DASHBOARD },
      comboRules: structuredClone(DEFAULT_COMBO_RULES),
      telegram: structuredClone(DEFAULT_TELEGRAM_SETTINGS),
    },
    nextId: 1,
  };
}

const STATE_KEY = "limit-sportswear-data";

const latestSnapshotDate = (rows: InventoryRow[]) =>
  rows.reduce(
    (latest, row) => (row.snapshotDate > latest ? row.snapshotDate : latest),
    "",
  );

function normalizeState(state: StoreState) {
  state.monthlyPlatformFees ||= {};
  state.taxDeclarations ||= [];
  state.shopeeRows ||= [];
  state.spxRows ||= [];
  state.inventoryRows ||= [];
  state.catalogRows ||= [];
  state.pendingTelegramOrders ||= [];
  state.settings ||= {
    orderChannels: [],
    shippingProviders: [],
    dashboard: { ...DEFAULT_DASHBOARD },
  };
  state.settings.orderChannels ||= [];
  state.settings.shippingProviders ||= [];
  state.settings.dashboard ||= { ...DEFAULT_DASHBOARD };
  if (!state.settings.orderChannels.some((option) => option.id === "shopee"))
    state.settings.orderChannels.unshift({ id: "shopee", name: "Shopee" });
  if (!state.settings.orderChannels.some((option) => option.id === "store"))
    state.settings.orderChannels.push({ id: "store", name: "Tại cửa hàng" });
  const knownChannels = new Set(
    state.settings.orderChannels.map((option) =>
      option.name.toLocaleLowerCase("vi"),
    ),
  );
  for (const order of state.orders)
    if (
      order.salesChannel &&
      !knownChannels.has(order.salesChannel.toLocaleLowerCase("vi"))
    ) {
      state.settings.orderChannels.push({
        id: `channel-${order.salesChannel.toLocaleLowerCase("vi").replace(/[^a-z0-9]+/g, "-") || state.nextId++}`,
        name: order.salesChannel,
      });
      knownChannels.add(order.salesChannel.toLocaleLowerCase("vi"));
    }
  for (const option of DEFAULT_SHIPPING_PROVIDERS)
    if (!state.settings.shippingProviders.some((item) => item.id === option.id))
      state.settings.shippingProviders.push({ ...option });
  for (const row of state.inventoryRows) {
    row.freeSize ??= 0;
    row.oversize ??= 0;
  }
  for (const row of state.inventoryRows) {
    if (row.sku !== "S001") continue;
    if (/^áo$/i.test(row.itemType) || /ba lỗ.*chân váy/i.test(row.itemType))
      row.itemType = "Ba lỗ";
    else if (
      /^váy$/i.test(row.itemType) ||
      /chân váy.*ba lỗ/i.test(row.itemType)
    )
      row.itemType = "Chân váy";
  }
  state.settings.comboRules ||= structuredClone(DEFAULT_COMBO_RULES);
  for (const def of DEFAULT_COMBO_RULES) {
    if (!state.settings.comboRules.some((r) => r.sku.toUpperCase() === def.sku.toUpperCase())) {
      state.settings.comboRules.push(structuredClone(def));
    }
  }
  for (const r of state.settings.comboRules) {
    if (r.sku.trim().toUpperCase() === "S001" && (!r.fullSetLabel || r.fullSetLabel === "Full set")) {
      r.fullSetLabel = "Set ba lỗ chân váy";
    }
  }
  const comboRules = state.settings.comboRules;
  const comboRuleMap = new Map(comboRules.map((r) => [r.sku.toUpperCase(), r]));

  const splitS002Rows: InventoryRow[] = [];
  for (const row of state.inventoryRows) {
    const rule = comboRuleMap.get(row.sku.toUpperCase());
    if (!rule) {
      splitS002Rows.push(row);
      continue;
    }
    const key = productPriceKey(row.sku, row.itemType, comboRules);
    if (key === `${rule.sku}:full-set`) {
      const fullSetComps = rule.components.filter((c) => c.deductInFullSet !== false);
      if (fullSetComps.length > 0) {
        splitS002Rows.push({ ...row, itemType: fullSetComps[0].name });
        for (let i = 1; i < fullSetComps.length; i++) {
          splitS002Rows.push({
            ...row,
            id: state.nextId++,
            itemType: fullSetComps[i].name,
          });
        }
      } else {
        splitS002Rows.push(row);
      }
    } else {
      const matchedComp = rule.components.find((c) => key === `${rule.sku}:${c.key}`);
      splitS002Rows.push({
        ...row,
        itemType: matchedComp ? matchedComp.name : row.itemType,
      });
    }
  }
  const mergedS002Rows = new Map<string, InventoryRow>();
  state.inventoryRows = splitS002Rows.filter((row) => {
    if (!comboRuleMap.has(row.sku.toUpperCase())) return true;
    const key = [row.snapshotDate, row.sku, row.itemType, row.color]
      .map((value) => value.toLocaleLowerCase("vi"))
      .join("|||");
    const existing = mergedS002Rows.get(key);
    if (!existing) {
      mergedS002Rows.set(key, row);
      return true;
    }
    existing.sizeS += row.sizeS;
    existing.sizeM += row.sizeM;
    existing.sizeL += row.sizeL;
    existing.freeSize += row.freeSize;
    existing.oversize += row.oversize;
    existing.total =
      existing.sizeS +
      existing.sizeM +
      existing.sizeL +
      existing.freeSize +
      existing.oversize;
    if (!existing.note && row.note) existing.note = row.note;
    return false;
  });

  for (const rule of comboRules) {
    const ruleSkuUpper = rule.sku.trim().toUpperCase();
    const hasRuleInStore =
      state.catalogRows.some((row) => row.sku.trim().toUpperCase() === ruleSkuUpper) ||
      state.inventoryRows.some((row) => row.sku.trim().toUpperCase() === ruleSkuUpper);
    if (hasRuleInStore) {
      for (const component of rule.components) {
        const componentKey = productPriceKey(rule.sku, component.name, comboRules);
        const existingComponent = state.catalogRows.find(
          (row) => productPriceKey(row.sku, row.name, comboRules) === componentKey,
        );
        if (!existingComponent) {
          state.catalogRows.push({
            id: state.nextId++,
            sku: rule.sku,
            name: component.name,
            price: 0,
            costPrice: 0,
          });
        }
      }
    }
  }
  const productSkus = new Set(state.products.map((product) => product.sku));
  const ensureProduct = (sku: string, name: string, salePrice: number) => {
    if (productSkus.has(sku)) return;
    productSkus.add(sku);
    state.products.push({
      id: state.nextId++,
      sku,
      name,
      color: "",
      size: "",
      salePrice,
      stock: 0,
      lowStockThreshold: 5,
    });
  };
  for (const row of state.catalogRows) ensureProduct(row.sku, row.name, row.price);
  for (const row of state.inventoryRows)
    if (row.sku) ensureProduct(row.sku, row.itemType || row.sku, 0);
  for (const row of state.spxRows) {
    row.createDate ??= "";
    row.status ??= "";
    row.provider ||=
      state.settings.shippingProviders.find((option) => option.id === "spx")
        ?.name || "SPX";
    row.shippingNote ??= "";
    row.sourceOrderCode ??= "";
    row.orderValue ??= row.codAmount;
    row.total = spxReceivable(row);
  }
  for (const row of state.shopeeRows) {
    row.netOrderValue ??= 0;
    row.stockDeducted ??= false;
    row.stockIssue ??= "";
  }
  refreshShopeeNetValues(state.shopeeRows);
  const shipmentByOrder = new Map<string, SpxRow>();
  for (const row of state.spxRows)
    if (row.sourceOrderCode && !shipmentByOrder.has(row.sourceOrderCode))
      shipmentByOrder.set(row.sourceOrderCode, row);
  const reconciliationByOrder = new Map<number, Reconciliation>();
  for (const row of state.reconciliations)
    if (!reconciliationByOrder.has(row.orderId))
      reconciliationByOrder.set(row.orderId, row);
  const incomeByReference = new Map<string, Cash[]>();
  for (const row of state.cash) {
    if (row.type !== "Thu" || !row.reference) continue;
    const rows = incomeByReference.get(row.reference);
    if (rows) rows.push(row);
    else incomeByReference.set(row.reference, [row]);
  }
  for (const order of state.orders) {
    // Legacy manual orders always deducted stock when they were created.
    order.stockDeducted ??= true;
    order.phone ??= "";
    order.address ??= "";
    order.shippingProvider ??= "";
    order.shippingNote ??= "";
    order.trackingCode ??= "";
    order.shippingFee ??= 0;
    order.subtotal ??= order.totalAmount;
    order.discountType ??= "none";
    order.discountValue ??= 0;
    order.discountAmount ??= 0;
    order.surcharge ??= 0;
    order.totalAmount =
      order.subtotal -
      order.discountAmount +
      order.surcharge +
      order.shippingFee;
    order.paymentMethod ||=
      order.paymentStatus === "Chờ COD" ? "COD" : "Chuyển khoản";
    order.items ||= [
      {
        productId: order.productId,
        sku:
          state.products.find((product) => product.id === order.productId)
            ?.sku || "",
        productName: order.productName,
        color: order.color,
        size: order.size,
        quantity: order.quantity,
        unitPrice: order.quantity
          ? order.subtotal / order.quantity
          : order.subtotal,
        lineTotal: order.subtotal,
      },
    ];
    const shipment = shipmentByOrder.get(order.code);
    if (shipment) {
      shipment.orderValue = order.totalAmount - order.shippingFee;
      if (order.paymentMethod === "COD")
        shipment.codAmount = order.totalAmount - order.shippingFee;
      shipment.shippingFee = order.shippingFee;
      shipment.total = spxReceivable(shipment);
    }
    const reconciliation = reconciliationByOrder.get(order.id);
    if (reconciliation) {
      reconciliation.expectedAmount = order.totalAmount;
      if (isPaidOrder(order.paymentStatus))
        reconciliation.actualAmount = order.totalAmount;
    }
    const incomeRows = incomeByReference.get(order.code) || [];
    const automaticIncome = incomeRows.find(
      (row) => row.note === AUTO_INCOME_NOTE,
    );
    if (automaticIncome)
      automaticIncome.amount = order.returned ? 0 : manualOrderRevenue(order);
    if (!order.returned && (order.shippingFee || 0) > 0)
      for (const row of incomeRows)
        if (row.amount === order.totalAmount)
          row.amount = Math.max(0, row.amount - order.shippingFee);
  }
  // Older versions deducted every manual order immediately. Reconcile legacy
  // waiting orders on load so "Chờ lấy hàng" follows the new stock rule too.
  for (const order of state.orders) {
    if (
      order.returned ||
      !order.stockDeducted ||
      deliveryUsesStock(order.deliveryStatus)
    )
      continue;
    // Restocking several items can fail halfway, so work on copies of only the
    // tables it touches instead of cloning the whole store.
    const draft: StoreState = {
      ...state,
      inventoryRows: state.inventoryRows.map((row) => ({ ...row })),
      products: state.products.map((product) => ({ ...product })),
    };
    try {
      setManualOrderStock(draft, { ...order }, false);
    } catch {
      // Preserve ambiguous legacy rows instead of guessing a stock variant.
      continue;
    }
    state.inventoryRows = draft.inventoryRows;
    state.products = draft.products;
    state.movements = draft.movements;
    order.stockDeducted = false;
  }
  // Re-run rows saved by older Shopee matching logic. Complete SKU/color/size
  // rows that were previously marked "not found" can now match inventory
  // without using the marketplace product name.
  // A failed match leaves inventory untouched, so no defensive copy is needed.
  for (const row of state.shopeeRows)
    if (
      !row.stockDeducted &&
      row.stockIssue &&
      row.sku &&
      row.color &&
      inventorySizeKey(row.size) &&
      Number.isInteger(row.quantity) &&
      row.quantity > 0 &&
      !inactiveShopeeStatus(row.orderStatus)
    )
      adjustInventoryForShopeeRow(state, row, -1);
}

async function readState() {
  return readJsonState(STATE_KEY, emptyState, normalizeState);
}

async function mutateState(change: (state: StoreState) => void) {
  return mutateJsonState(STATE_KEY, emptyState, normalizeState, change);
}

function addAudit(
  state: StoreState,
  entityType: string,
  entityId: number,
  action: string,
  details: string,
) {
  state.audit.unshift({
    id: state.nextId++,
    entityType,
    entityId,
    action,
    details,
    createdAt: nowIso(),
  });
  state.audit = state.audit.slice(0, 100);
}

const text = (value: unknown) => String(value ?? "").trim();
const amount = (value: unknown) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const monthFrom = (value: unknown) => {
  const candidate = text(value).slice(0, 7);
  return /^\d{4}-\d{2}$/.test(candidate) ? candidate : "";
};

async function mutationMonth(action: string, body: Record<string, unknown>) {
  if (
    action === "saveDashboardSettings" ||
    action === "saveComboRule" ||
    action === "deleteComboRule"
  )
    return "";
  const explicitMonth = monthFrom(body.editingMonth);
  if (action === "saveMonthlyPlatformFee") return explicitMonth;
  if (action === "deleteShopeeOrder" || action === "returnShopeeOrder") {
    const { data } = await readState();
    return monthFrom(data.shopeeRows.find((row) => row.id === amount(body.rowId))?.orderDate) || explicitMonth;
  }
  if (
    [
      "saveTaxDeclaration",
      "importMonthlyWorkbookRows",
    ].includes(action)
  )
    return explicitMonth;
  if (action === "startInventoryCheck")
    return monthFrom(body.snapshotDate) || explicitMonth;
  if (action === "recordInventoryChange")
    return (
      monthFrom(
        ((body.entry ?? {}) as Record<string, unknown>).transactionDate,
      ) || explicitMonth
    );
  if (action === "deleteInventoryChange") {
    const { data } = await readState();
    const movement = data.movements.find(
      (item) => item.id === amount(body.movementId),
    );
    return monthFrom(movement?.createdAt) || explicitMonth;
  }
  if (action === "deleteOrderReturn") {
    const { data } = await readState();
    return (
      monthFrom(
        data.returns.find((item) => item.id === amount(body.returnId))
          ?.createdAt,
      ) || explicitMonth
    );
  }
  if (action === "createOrder" || action === "staffCreateOrder")
    return (
      monthFrom(((body.order ?? {}) as Record<string, unknown>).orderDate) ||
      explicitMonth
    );
  if (action === "createCash")
    return (
      monthFrom(
        ((body.cash ?? {}) as Record<string, unknown>).transactionDate,
      ) || explicitMonth
    );
  if (action === "deleteCash") {
    const { data } = await readState();
    const cashId = amount(body.cashId);
    return (
      monthFrom(
        data.cash.find((item) => item.id === cashId)?.transactionDate,
      ) || explicitMonth
    );
  }
  if (action === "saveWorkbookRow") {
    const sheet = text(body.sheet);
    const row = (body.row ?? {}) as Record<string, unknown>;
    const requestedId = amount(row.id);
    if (
      requestedId &&
      (sheet === "shopee" || sheet === "spx" || sheet === "inventory")
    ) {
      const { data } = await readState();
      const existingMonth =
        sheet === "shopee"
          ? monthFrom(
              data.shopeeRows.find((item) => item.id === requestedId)
                ?.orderDate,
            )
          : sheet === "spx"
            ? monthFrom(
                data.spxRows.find((item) => item.id === requestedId)
                  ?.createDate,
              )
            : monthFrom(
                data.inventoryRows.find((item) => item.id === requestedId)
                  ?.snapshotDate,
              );
      if (existingMonth) return existingMonth;
    }
    if (sheet === "shopee") return monthFrom(row.orderDate) || explicitMonth;
    if (sheet === "spx") return monthFrom(row.createDate) || explicitMonth;
    if (sheet === "inventory")
      return monthFrom(row.snapshotDate) || explicitMonth;
    return explicitMonth;
  }
  if (
    [
      "exchangeOrderSize",
      "updateManualOrder",
      "deleteManualOrder",
      "returnOrder",
      "deleteWorkbookRow",
    ].includes(action)
  ) {
    const { data } = await readState();
    if (action === "deleteWorkbookRow") {
      const rowId = amount(body.rowId);
      const sheet = text(body.sheet);
      if (sheet === "shopee")
        return (
          monthFrom(
            data.shopeeRows.find((row) => row.id === rowId)?.orderDate,
          ) || explicitMonth
        );
      if (sheet === "spx")
        return (
          monthFrom(data.spxRows.find((row) => row.id === rowId)?.createDate) ||
          explicitMonth
        );
      if (sheet === "inventory")
        return (
          monthFrom(
            data.inventoryRows.find((row) => row.id === rowId)?.snapshotDate,
          ) || explicitMonth
        );
      return explicitMonth;
    }
    const order = data.orders.find((item) => item.id === amount(body.orderId));
    return monthFrom(order?.orderDate) || explicitMonth;
  }
  return "";
}

function shopeeRow(input: Record<string, unknown>, id: number): ShopeeRow {
  return {
    id,
    orderCode: text(input.orderCode),
    orderDate: text(input.orderDate),
    buyer: text(input.buyer),
    sku: text(input.sku).toUpperCase(),
    color: text(input.color),
    size: text(input.size),
    productName: text(input.productName),
    orderStatus: text(input.orderStatus),
    trackingCode: text(input.trackingCode),
    originalPrice: amount(input.originalPrice),
    sellerDiscount: amount(input.sellerDiscount),
    shopeeDiscount: amount(input.shopeeDiscount),
    totalSellerDiscount: amount(input.totalSellerDiscount),
    promotionalPrice: amount(input.promotionalPrice),
    quantity: amount(input.quantity),
    buyerProductPayment: amount(input.buyerProductPayment),
    orderValue: amount(input.orderValue),
    shopVoucher: amount(input.shopVoucher),
    shopeeVoucher: amount(input.shopeeVoucher),
    shopeeCoins: amount(input.shopeeCoins),
    sellerCoinCashback: amount(input.sellerCoinCashback),
    shopeeComboDiscount: amount(input.shopeeComboDiscount),
    shopComboDiscount: amount(input.shopComboDiscount),
    cardDiscount: amount(input.cardDiscount),
    tradeInBonus: amount(input.tradeInBonus),
    sellerTradeInBonus: amount(input.sellerTradeInBonus),
    expectedShippingFee: amount(input.expectedShippingFee),
    buyerShippingFee: amount(input.buyerShippingFee),
    shopeeShippingSubsidy: amount(input.shopeeShippingSubsidy),
    returnShippingFee: amount(input.returnShippingFee),
    buyerTotalPaid: amount(input.buyerTotalPaid),
    paymentMethod: text(input.paymentMethod),
    fixedFee: amount(input.fixedFee),
    serviceFee: amount(input.serviceFee),
    transactionFee: amount(input.transactionFee),
    province: text(input.province),
    netOrderValue: amount(input.netOrderValue),
    stockDeducted: Boolean(input.stockDeducted),
    stockIssue: text(input.stockIssue),
  };
}

function refreshShopeeNetValues(rows: ShopeeRow[]) {
  for (const group of groupShopeeRows(rows).values()) {
    const netOrderValue = calculateShopeeNetOrderValue(group);
    for (const row of group) row.netOrderValue = netOrderValue;
  }
}

function spxReceivable(input: {
  orderValue?: unknown;
  codAmount?: unknown;
  failedDelivery?: unknown;
  shippingFee?: unknown;
}) {
  return (
    (amount(input.orderValue) || amount(input.codAmount)) +
    amount(input.failedDelivery) +
    amount(input.shippingFee)
  );
}

function spxRow(input: Record<string, unknown>, id: number): SpxRow {
  const orderValue = amount(input.orderValue);
  const codAmount = amount(input.codAmount);
  const failedDelivery = amount(input.failedDelivery);
  const shippingFee = amount(input.shippingFee);
  return {
    id,
    createDate: text(input.createDate),
    trackingCode: text(input.trackingCode),
    status: text(input.status),
    sku: text(input.sku).toUpperCase(),
    color: text(input.color),
    size: displaySize(text(input.size)),
    province: text(input.province),
    recipient: text(input.recipient),
    provider: text(input.provider) || "SPX",
    shippingNote: text(input.shippingNote).slice(0, 300),
    sourceOrderCode: text(input.sourceOrderCode),
    orderValue,
    codAmount,
    failedDelivery,
    shippingFee,
    total: spxReceivable({
      orderValue,
      codAmount,
      failedDelivery,
      shippingFee,
    }),
  };
}

function inventoryRow(
  input: Record<string, unknown>,
  id: number,
): InventoryRow {
  const sizeS = amount(input.sizeS);
  const sizeM = amount(input.sizeM);
  const sizeL = amount(input.sizeL);
  let freeSize = amount(input.freeSize);
  let oversize = amount(input.oversize);
  const itemType = text(input.itemType);
  const note = text(input.note);
  const rawTotal = amount(input.total);
  if (sizeS + sizeM + sizeL + freeSize + oversize === 0 && rawTotal > 0) {
    if (/free\s*size/i.test(`${itemType} ${note}`)) freeSize = rawTotal;
    else if (/over\s*size|oversize/i.test(`${itemType} ${note}`))
      oversize = rawTotal;
  }
  const sizeTotal = sizeS + sizeM + sizeL + freeSize + oversize;
  return {
    id,
    snapshotDate: text(input.snapshotDate),
    sku: text(input.sku).toUpperCase(),
    itemType,
    color: text(input.color),
    sizeS,
    sizeM,
    sizeL,
    freeSize,
    oversize,
    total: sizeTotal || rawTotal,
    note,
  };
}

function catalogRow(input: Record<string, unknown>, id: number): CatalogRow {
  return {
    id,
    sku: text(input.sku).toUpperCase(),
    name: text(input.name),
    price: amount(input.price),
    costPrice: amount(input.costPrice),
  };
}

function catalogPrice(
  state: StoreState,
  sku: string,
  productName: string,
  fallback: number,
) {
  const key = catalogIdentityKey(sku, productName);
  const exactMatch = state.catalogRows.find(
    (row) => catalogIdentityKey(row.sku, row.name) === key,
  );
  if (exactMatch) return exactMatch.price;

  const priceKey = productPriceKey(sku, productName, state.settings?.comboRules);
  const priceKeyMatch = state.catalogRows.find(
    (row) => productPriceKey(row.sku, row.name, state.settings?.comboRules) === priceKey,
  );
  if (priceKeyMatch) return priceKeyMatch.price;

  const sameSkuRows = state.catalogRows.filter(
    (row) => row.sku.trim().toUpperCase() === sku.trim().toUpperCase(),
  );
  if (sameSkuRows.length > 1)
    throw new Error(
      `Mã ${sku} có nhiều sản phẩm. Hãy chọn đúng tên sản phẩm trong mục Mã sản phẩm để dò giá.`,
    );
  return sameSkuRows[0]?.price ?? fallback;
}

type SoldItem = { sku: string; size: string; quantity: number };
type ShopeeOrderSummary = {
  key: string;
  date: string;
  status: string;
  province: string;
  quantity: number;
  revenue: number;
  items: SoldItem[];
};

function displaySize(value: string) {
  const normalized = value.trim().toLocaleLowerCase("vi");
  if (["fs", "free size", "freesize"].includes(normalized)) return "Free size";
  if (["os", "over size", "oversize"].includes(normalized)) return "Oversize";
  return value.trim() || "Chưa ghi size";
}

function inventorySizeKey(size: string) {
  return (
    {
      S: "sizeS",
      M: "sizeM",
      L: "sizeL",
      "Free size": "freeSize",
      Oversize: "oversize",
    } as const
  )[displaySize(size) as "S" | "M" | "L" | "Free size" | "Oversize"];
}

function adjustInventoryForOrder(
  state: StoreState,
  input: {
    sku: string;
    productName: string;
    color: string;
    size: string;
    quantityChange: number;
  },
) {
  const snapshotDate = latestSnapshotDate(state.inventoryRows);
  if (!snapshotDate) return;
  const dayRows = state.inventoryRows.filter(
    (row) => row.snapshotDate === snapshotDate,
  );
  const normalizedColor = input.color.toLocaleLowerCase("vi");
  const matchingRows = dayRows.filter(
    (row) =>
      row.sku === input.sku &&
      row.color.toLocaleLowerCase("vi") === normalizedColor,
  );
  const comboRules = state.settings?.comboRules;
  const requestedKey = productPriceKey(input.sku, input.productName, comboRules);
  const setDefinition = fullSetDefinition(input.sku, requestedKey, comboRules);
  if (setDefinition) {
    const fullSetRows = setDefinition.keys.map((key) =>
      matchingRows.find(
        (row) => productPriceKey(row.sku, row.itemType, comboRules) === key,
      ),
    );
    if (fullSetRows.some((row) => !row))
      throw new Error(
        `Không tìm thấy đủ ${setDefinition.label} ${input.sku} · ${input.color} trong bảng kho ngày ${snapshotDate}.`,
      );
    const sizeKey = inventorySizeKey(input.size);
    if (!sizeKey) throw new Error("Size sản phẩm không hợp lệ.");
    for (const row of fullSetRows) {
      if (!row) continue;
      if (
        input.quantityChange < 0 &&
        row[sizeKey] < Math.abs(input.quantityChange)
      )
        throw new Error(
          `Full set ${input.sku} · ${input.color} · ${displaySize(input.size)} không còn đủ ${setDefinition.label}.`,
        );
    }
    for (const row of fullSetRows) {
      if (!row) continue;
      row[sizeKey] += input.quantityChange;
      row.total =
        row.sizeS + row.sizeM + row.sizeL + row.freeSize + row.oversize;
    }
    return;
  }
  const inventory =
    matchingRows.find(
      (row) => productPriceKey(row.sku, row.itemType, comboRules) === requestedKey,
    ) || (matchingRows.length === 1 ? matchingRows[0] : undefined);
  if (!inventory)
    throw new Error(
      `Không tìm thấy ${input.sku} · ${input.color} trong bảng kho ngày ${snapshotDate}.`,
    );
  const sizeKey = inventorySizeKey(input.size);
  if (!sizeKey) throw new Error("Size sản phẩm không hợp lệ.");
  if (
    input.quantityChange < 0 &&
    inventory[sizeKey] < Math.abs(input.quantityChange)
  )
    throw new Error(
      `${input.productName} · ${input.color} · ${displaySize(input.size)} chỉ còn ${inventory[sizeKey]} sản phẩm.`,
    );
  inventory[sizeKey] += input.quantityChange;
  inventory.total =
    inventory.sizeS +
    inventory.sizeM +
    inventory.sizeL +
    inventory.freeSize +
    inventory.oversize;
}

function setManualOrderStock(
  state: StoreState,
  order: Order,
  shouldDeduct: boolean,
) {
  if (order.stockDeducted === shouldDeduct) return;
  const quantityDirection = shouldDeduct ? -1 : 1;
  for (const item of order.items) {
    adjustInventoryForOrder(state, {
      sku: item.sku,
      productName: item.productName,
      color: item.color,
      size: item.size,
      quantityChange: quantityDirection * item.quantity,
    });
  }
  for (const item of order.items) {
    const product = state.products.find((entry) => entry.id === item.productId);
    if (product)
      product.stock = Math.max(
        0,
        product.stock + quantityDirection * item.quantity,
      );
  }
  state.movements = state.movements.filter(
    (movement) =>
      movement.orderCode !== order.code || movement.reason !== "Bán hàng",
  );
  if (shouldDeduct)
    for (const item of order.items)
      state.movements.unshift({
        id: state.nextId++,
        quantityChange: -item.quantity,
        reason: "Bán hàng",
        createdAt: `${order.orderDate}T12:00:00.000Z`,
        sku: item.sku,
        productName: item.productName,
        color: item.color,
        size: item.size,
        orderCode: order.code,
      });
  order.stockDeducted = shouldDeduct;
}

function adjustInventoryForShopeeRow(
  state: StoreState,
  row: ShopeeRow,
  direction: -1 | 1,
) {
  if (!state.inventoryRows.length) {
    row.stockDeducted = false;
    row.stockIssue = "Chưa có bảng tồn kho — chưa trừ kho";
    return false;
  }
  const missing: string[] = [];
  if (!row.sku) missing.push("mã hàng");
  if (!row.color) missing.push("màu");
  if (!inventorySizeKey(row.size)) missing.push("size");
  if (!Number.isInteger(row.quantity) || row.quantity < 1)
    missing.push("số lượng");
  if (missing.length) {
    row.stockDeducted = false;
    row.stockIssue = `Thiếu ${missing.join(", ")} — chưa trừ kho`;
    return false;
  }
  if (inactiveShopeeStatus(row.orderStatus)) {
    row.stockDeducted = false;
    row.stockIssue = "Đơn đã hủy/hoàn — không trừ kho";
    return false;
  }
  try {
    adjustInventoryForOrder(state, {
      sku: row.sku,
      productName: row.productName,
      color: row.color,
      size: row.size,
      quantityChange: direction * row.quantity,
    });
    row.stockDeducted = direction < 0;
    row.stockIssue = "";
    return true;
  } catch (error) {
    row.stockDeducted = false;
    row.stockIssue = `${error instanceof Error ? error.message : "Không khớp tồn kho"} — chưa trừ kho`;
    return false;
  }
}

function validatedOrderInput(input: OrderInput) {
  const productId = Number(input.productId);
  const quantity = Number(input.quantity);
  const surcharge = Number(input.surcharge) || 0;
  const discountType = text(input.discountType) || "none";
  const discountValue = Number(input.discountValue) || 0;
  const shippingFee = Number(input.shippingFee) || 0;
  const sku = text(input.sku).toUpperCase();
  const productName = text(input.productName);
  const color = text(input.color);
  const size = displaySize(text(input.size));
  const rawPhone = text(input.phone);
  const phone = rawPhone.replace(/[\s.\-()]/g, "").replace(/^\+84/, "0");
  const address = text(input.address);
  const shippingProvider = text(input.shippingProvider);
  const shippingNote = text(input.shippingNote).slice(0, 300);
  const trackingCode = text(input.trackingCode);
  const paymentMethod = input.paymentMethod || "COD";
  if (
    !input.customerName?.trim() ||
    !phone ||
    !address ||
    !sku ||
    !productName ||
    !color ||
    !["S", "M", "L", "Free size", "Oversize"].includes(size) ||
    !Number.isInteger(quantity) ||
    quantity < 1
  )
    throw new Error(
      "Vui lòng nhập đủ khách hàng, số điện thoại, địa chỉ, sản phẩm, màu, size và số lượng.",
    );
  if (!/^0\d{8,10}$/.test(phone))
    throw new Error("Số điện thoại chưa đúng định dạng.");
  if (
    !["Thẻ", "Tiền mặt", "Chuyển khoản", "COD"].includes(paymentMethod) ||
    !["none", "percent", "amount"].includes(discountType) ||
    !Number.isFinite(discountValue) ||
    discountValue < 0 ||
    (discountType === "percent" && discountValue > 100) ||
    (discountType === "amount" && !Number.isInteger(discountValue)) ||
    !Number.isInteger(surcharge) ||
    surcharge < 0 ||
    !Number.isInteger(shippingFee) ||
    shippingFee < 0 ||
    !shippingProvider
  )
    throw new Error(
      "Phương thức thanh toán, đơn vị vận chuyển hoặc chi phí chưa hợp lệ.",
    );
  return {
    productId,
    quantity,
    surcharge,
    shippingFee,
    sku,
    productName,
    color,
    size,
    phone,
    address,
    shippingProvider,
    shippingNote,
    trackingCode,
    paymentMethod,
    discountType,
    discountValue,
  };
}

function calculateOrderDiscount(
  subtotal: number,
  discountType: string,
  discountValue: number,
) {
  if (discountType === "percent")
    return Math.min(subtotal, Math.round((subtotal * discountValue) / 100));
  if (discountType === "amount") return Math.min(subtotal, discountValue);
  return 0;
}

function validatedOrderItems(
  state: StoreState,
  input: OrderInput,
  fallback: ReturnType<typeof validatedOrderInput>,
) {
  const incoming =
    Array.isArray(input.items) && input.items.length
      ? input.items
      : [
          {
            productId: fallback.productId,
            sku: fallback.sku,
            productName: fallback.productName,
            color: fallback.color,
            size: fallback.size,
            quantity: fallback.quantity,
          },
        ];
  if (incoming.length > 30)
    throw new Error("Mỗi đơn được chọn tối đa 30 dòng sản phẩm.");
  return incoming.map((item) => {
    const productId = Number(item.productId);
    const sku = text(item.sku).toUpperCase();
    const productName = text(item.productName);
    const color = text(item.color);
    const size = displaySize(text(item.size));
    const quantity = Number(item.quantity);
    let product =
      state.products.find((entry) => entry.id === productId) ||
      state.products.find((entry) => entry.sku === sku);
    if (!product && sku) {
      const catalog = state.catalogRows.find((entry) => entry.sku === sku);
      product = {
        id: state.nextId++,
        sku,
        name: productName || catalog?.name || sku,
        color: "",
        size: "",
        salePrice: catalog?.price || 0,
        stock: 0,
        lowStockThreshold: 5,
      };
      state.products.push(product);
    }
    if (
      !product ||
      !sku ||
      !productName ||
      !color ||
      !["S", "M", "L", "Free size", "Oversize"].includes(size) ||
      !Number.isInteger(quantity) ||
      quantity < 1
    )
      throw new Error(
        "Một sản phẩm trong đơn chưa đủ mã, màu, size hoặc số lượng.",
      );
    const unitPrice = catalogPrice(state, sku, productName, product.salePrice);
    return {
      productId: product.id,
      sku,
      productName,
      color,
      size,
      quantity,
      unitPrice,
      lineTotal: unitPrice * quantity,
    };
  });
}

function addSoldItem(
  items: SoldItem[],
  sku: string,
  size: string,
  quantity: number,
) {
  const normalizedSku = sku.trim().toUpperCase() || "CHƯA CÓ MÃ";
  const normalizedSize = displaySize(size);
  const existing = items.find(
    (item) => item.sku === normalizedSku && item.size === normalizedSize,
  );
  if (existing) existing.quantity += quantity;
  else items.push({ sku: normalizedSku, size: normalizedSize, quantity });
}

function summarizeShopee(rows: ShopeeRow[]) {
  const groups = new Map<string, ShopeeOrderSummary>();
  const rowsByOrder = groupShopeeRows(rows);
  const trackingDates = new Map(
    rows
      .filter((row) => row.trackingCode && row.orderDate)
      .map((row) => [row.trackingCode, row.orderDate]),
  );
  for (const row of rows) {
    const rowDate = row.orderDate || trackingDates.get(row.trackingCode) || "";
    if (!rowDate) continue;
    const key = row.orderCode || row.trackingCode || `${rowDate}|${row.buyer}`;
    let current = groups.get(key);
    if (!current) {
      const orderRows = rowsByOrder.get(key) || [];
      current = {
      key,
      date: rowDate,
      status: row.orderStatus,
      province: row.province,
      quantity: 0,
      revenue:
        Math.max(0, ...orderRows.map((item) => item.netOrderValue || 0)) ||
        calculateShopeeNetOrderValue(orderRows),
      items: [],
      };
      groups.set(key, current);
    }
    current.quantity += row.quantity || 0;
    addSoldItem(current.items, row.sku, row.size, row.quantity || 0);
    if (row.orderStatus) current.status = row.orderStatus;
    if (!current.province && row.province) current.province = row.province;
  }
  return [...groups.values()];
}

const canceledShopee = (order: ShopeeOrderSummary) =>
  inactiveShopeeStatus(order.status);

function generateWebhookSecret() {
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function buildDailyReportMessageForState(state: StoreState, targetDate: string) {
  const todayOrders = state.orders.filter(
    (o) => !o.returned && o.orderDate.startsWith(targetDate),
  );
  const totalOrders = todayOrders.length;
  const paidOrders = todayOrders.filter((o) => isPaidOrder(o.paymentStatus)).length;
  const revenue = todayOrders
    .filter((o) => isPaidOrder(o.paymentStatus))
    .reduce((sum, o) => sum + manualOrderRevenue(o), 0);

  const dayCash = state.cash.filter((c) => c.transactionDate.startsWith(targetDate));
  const expenses = dayCash
    .filter((c) => c.type === "Chi")
    .reduce((sum, c) => sum + c.amount, 0);

  const cashBalance = state.cash.reduce(
    (sum, entry) => sum + cashFlowDirection(entry.type) * entry.amount,
    0,
  );

  const parts = targetDate.split("-");
  const formattedDate = parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : targetDate;

  return {
    formattedDate,
    msg: formatDailyReportMessage({
      date: formattedDate,
      totalOrders,
      paidOrders,
      revenue,
      expenses,
      cashBalance,
    }),
  };
}

function insertManualOrderInState(state: StoreState, input: OrderInput) {
  const values = validatedOrderInput(input);
  const {
    surcharge,
    shippingFee,
    phone,
    address,
    shippingProvider,
    shippingNote,
    trackingCode,
    paymentMethod,
    discountType,
    discountValue,
  } = values;
  const items = validatedOrderItems(state, input, values);
  if (
    !state.settings.shippingProviders.some(
      (provider) => provider.name === shippingProvider,
    )
  )
    throw new Error(
      "Đơn vị vận chuyển không còn tồn tại. Hãy tải lại trang và chọn lại.",
    );
  const orderDate = text(input.orderDate) || vietnamDateKey();
  const id = state.nextId++;
  const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
  const discountAmount = calculateOrderDiscount(
    subtotal,
    discountType,
    discountValue,
  );
  const quantity = items.reduce((sum, item) => sum + item.quantity, 0);
  const totalAmount = subtotal - discountAmount + surcharge + shippingFee;
  const first = items[0];
  const code = `LS${orderDate.slice(2, 10).replaceAll("-", "")}-${String(id).slice(-4)}`;
  const paymentStatus = input.paymentStatus || "Chưa thanh toán";
  const deliveryStatus = input.deliveryStatus || "Chờ lấy hàng";
  const order: Order = {
    id,
    code,
    customerName: input.customerName!.trim(),
    phone,
    address,
    salesChannel: input.salesChannel || "Tại cửa hàng",
    shippingProvider,
    shippingNote,
    trackingCode,
    shippingFee,
    deliveryStatus,
    paymentStatus,
    paymentMethod,
    orderDate,
    subtotal,
    discountType,
    discountValue,
    discountAmount,
    surcharge,
    totalAmount,
    productId: first.productId,
    productName: first.productName,
    color: first.color,
    size: first.size,
    quantity,
    items,
    reconciliationStatus: isPaidOrder(paymentStatus) ? "Đã khớp" : "Chưa xử lý",
    returned: 0,
    stockDeducted: false,
  };
  state.orders.unshift(order);
  setManualOrderStock(state, order, deliveryUsesStock(deliveryStatus));
  const shipmentSku = [...new Set(items.map((item) => item.sku))].join(", ");
  state.spxRows.unshift(
    spxRow(
      {
        createDate: `${orderDate}T12:00`,
        trackingCode: trackingCode || code,
        status: order.deliveryStatus,
        sku: shipmentSku,
        color: items.length === 1 ? first.color : "",
        size: items.length === 1 ? first.size : "",
        province: address,
        recipient: order.customerName,
        provider: shippingProvider,
        shippingNote,
        sourceOrderCode: code,
        orderValue: totalAmount - shippingFee,
        codAmount: paymentMethod === "COD" ? totalAmount - shippingFee : 0,
        shippingFee,
      },
      state.nextId++,
    ),
  );
  state.reconciliations.unshift({
    id: state.nextId++,
    orderId: id,
    orderCode: code,
    customerName: order.customerName,
    status: order.reconciliationStatus,
    discrepancyType: isPaidOrder(paymentStatus) ? "Khớp đủ" : "Chờ tiền về",
    expectedAmount: totalAmount,
    actualAmount: isPaidOrder(paymentStatus) ? totalAmount : 0,
    note: "",
    resolvedAt: isPaidOrder(paymentStatus) ? orderDate : undefined,
  });
  if (isPaidOrder(paymentStatus))
    state.cash.unshift({
      id: state.nextId++,
      type: "Thu",
      category: "Tiền bán hàng",
      amount: totalAmount - shippingFee,
      partner: order.customerName,
      reference: code,
      note: AUTO_INCOME_NOTE,
      transactionDate: orderDate,
    });
  addAudit(
    state,
    "Đơn hàng",
    id,
    "Tạo mới",
    `${order.salesChannel} · ${code} · ${items.length} dòng · ${quantity} sản phẩm · ${totalAmount}`,
  );

  const tgSettings = state.settings.telegram;
  const threshold = tgSettings?.lowStockThreshold || 5;
  const involvedProductIds = new Set(items.map((it) => it.productId));
  const lowStockItemsToNotify =
    tgSettings?.enabled && tgSettings.notifyLowStock
      ? state.products.filter(
          (p) => involvedProductIds.has(p.id) && p.stock <= threshold,
        )
      : [];

  return { order, code, lowStockItemsToNotify, tgSettings };
}

function dispatchOrderTelegramAlerts(
  tgSettings: TelegramSettings | undefined,
  order: Order | undefined,
  lowStockItemsToNotify: Array<{ name: string; sku?: string; color?: string; size?: string; stock: number }>,
  options?: { skipNewOrder?: boolean },
) {
  if (!tgSettings?.enabled || !tgSettings.botToken || !tgSettings.chatId) return;
  const { botToken, chatId, notifyNewOrder, notifyLowStock } = tgSettings;
  // Keep the worker alive until Telegram answers; a detached promise may be
  // cancelled as soon as the order response is returned.
  after(async () => {
    try {
      if (!options?.skipNewOrder && notifyNewOrder && order) {
        const msg = formatNewOrderMessage(order);
        await sendTelegramMessage(botToken, chatId, msg);
      }
      if (notifyLowStock && lowStockItemsToNotify.length > 0) {
        const stockMsg = formatLowStockMessage(lowStockItemsToNotify);
        await sendTelegramMessage(botToken, chatId, stockMsg);
      }
    } catch (e) {
      console.error("Failed to send Telegram notification:", e);
    }
  });
}

type TelegramUpdatePayload = {
  message?: {
    message_id?: number;
    text?: string;
    from?: { is_bot?: boolean };
    chat?: { id?: number | string };
    reply_to_message?: { message_id?: number };
  };
  callback_query?: {
    id: string;
    data?: string;
    message?: { message_id?: number; chat?: { id?: number | string } };
  };
};

async function handleTelegramWebhookRequest(request: Request) {
  const { data: state } = await readState();
  const tg = state.settings.telegram;
  if (!tg?.enabled || !tg.botToken || !tg.chatId || !tg.webhookSecret) {
    return NextResponse.json({ ok: false, error: "Webhook chưa được kích hoạt." }, { status: 403 });
  }

  const secretHeader = request.headers.get("x-telegram-bot-api-secret-token") || "";
  if (!safeEqual(secretHeader, tg.webhookSecret)) {
    return NextResponse.json({ ok: false, error: "Secret token không hợp lệ." }, { status: 401 });
  }

  let update: TelegramUpdatePayload;
  try {
    update = (await request.json()) as TelegramUpdatePayload;
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const authorizedChatId = tg.chatId.trim();

  // 1. Handle inline button clicks (Confirm / Cancel)
  if (update.callback_query) {
    const cq = update.callback_query;
    const chatId = String(cq.message?.chat?.id ?? "");
    if (chatId !== authorizedChatId) {
      return NextResponse.json({ ok: true });
    }
    await answerTelegramCallback(tg.botToken, cq.id);

    const dataStr = String(cq.data || "");
    const messageId = cq.message?.message_id;

    if (dataStr.startsWith("cancel:")) {
      const draftId = dataStr.slice("cancel:".length);
      await mutateState((s) => {
        s.pendingTelegramOrders = (s.pendingTelegramOrders || []).filter(
          (d) => d.id !== draftId,
        );
      });
      if (messageId) {
        await editTelegramMessage(
          tg.botToken,
          authorizedChatId,
          messageId,
          "❌ <b>Đã hủy bản nháp đơn hàng.</b>",
        );
      }
      return NextResponse.json({ ok: true });
    }

    if (dataStr.startsWith("confirm:")) {
      const draftId = dataStr.slice("confirm:".length);
      let createdOrder: Order | undefined;
      let createdCode = "";
      let lowStock: Product[] = [];
      let errorMsg = "";
      let draftFound = true;

      try {
        await mutateState((s) => {
          const pending = s.pendingTelegramOrders || [];
          const entry = pending.find((d) => d.id === draftId);
          if (!entry) {
            draftFound = false;
            return;
          }
          const d = entry.draft;
          if (!d.items.length) {
            throw new Error("Đơn chưa có sản phẩm hợp lệ.");
          }
          const first = d.items[0];
          const result = insertManualOrderInState(s, {
            customerName: d.customerName,
            phone: d.phone,
            address: d.address,
            salesChannel: d.salesChannel,
            shippingProvider: d.shippingProvider,
            shippingFee: d.shippingFee,
            shippingNote: d.shippingNote,
            trackingCode: d.trackingCode,
            paymentMethod: d.paymentMethod,
            paymentStatus: d.paymentStatus,
            deliveryStatus: d.deliveryStatus,
            orderDate: vietnamDateKey(),
            productId: first.productId,
            sku: first.sku,
            productName: first.productName,
            color: first.color,
            size: first.size,
            quantity: first.quantity,
            items: d.items.map((it) => ({
              productId: it.productId,
              sku: it.sku,
              productName: it.productName,
              color: it.color,
              size: it.size,
              quantity: it.quantity,
            })),
          });
          createdOrder = result.order;
          createdCode = result.code;
          lowStock = result.lowStockItemsToNotify;
          s.pendingTelegramOrders = pending.filter((p) => p.id !== draftId);
        });
      } catch (err) {
        errorMsg = err instanceof Error ? err.message : "Không thể tạo đơn hàng.";
      }

      if (!draftFound) {
        if (messageId) {
          await editTelegramMessage(
            tg.botToken,
            authorizedChatId,
            messageId,
            "⚠️ <b>Bản nháp đơn hàng này đã được xử lý hoặc không còn tồn tại.</b>",
          );
        }
        return NextResponse.json({ ok: true });
      }

      if (errorMsg) {
        await sendTelegramMessage(
          tg.botToken,
          authorizedChatId,
          `❌ <b>Không thể lên đơn:</b> ${escapeHtml(errorMsg)}\n👉 <i>Bạn có thể chỉnh sửa và gửi lại tin nhắn hoặc nhập trực tiếp trên web.</i>`,
        );
        return NextResponse.json({ ok: true });
      }

      if (createdOrder && messageId) {
        const itemsSummary = createdOrder.items
          .map((it) => `  • ${escapeHtml(`${it.sku} · ${it.productName} (${it.color} · ${it.size})`)} x${it.quantity}`)
          .join("\n");
        await editTelegramMessage(
          tg.botToken,
          authorizedChatId,
          messageId,
          [
            `✅ <b>ĐÃ LÊN ĐƠN THÀNH CÔNG #${createdCode}</b>`,
            `━━━━━━━━━━━━━━━━━━`,
            `👤 <b>Khách hàng:</b> ${escapeHtml(createdOrder.customerName)} (${escapeHtml(createdOrder.phone)})`,
            `📍 <b>Địa chỉ:</b> ${escapeHtml(createdOrder.address)}`,
            `📦 <b>Sản phẩm:</b>\n${itemsSummary}`,
            `💵 <b>Tổng tiền:</b> <b>${createdOrder.totalAmount.toLocaleString("vi-VN")} đ</b> (${createdOrder.paymentMethod} · ${createdOrder.paymentStatus})`,
            `🚚 <b>Vận chuyển:</b> ${escapeHtml(createdOrder.shippingProvider)} · ${escapeHtml(createdOrder.deliveryStatus)}`,
            `<i>Đã đồng bộ vào sổ đơn hàng & vận chuyển trên Web!</i>`,
          ].join("\n"),
        );
        dispatchOrderTelegramAlerts(tg, createdOrder, lowStock, { skipNewOrder: true });
      }
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ ok: true });
  }

  // 2. Handle incoming text messages
  if (update.message && !update.message.from?.is_bot && update.message.text) {
    const msg = update.message;
    const chatId = String(msg.chat?.id ?? "");
    if (chatId !== authorizedChatId) {
      return NextResponse.json({ ok: true });
    }

    const rawInput = msg.text!.trim();
    if (!rawInput) return NextResponse.json({ ok: true });

    if (/^\/(start|help)(?:@\S+)?$/i.test(rawInput)) {
      await sendTelegramMessage(
        tg.botToken,
        authorizedChatId,
        [
          `🤖 <b>TRỢ LÝ LÊN ĐƠN LIMIT SPORTSWEAR</b>`,
          `━━━━━━━━━━━━━━━━━━`,
          `Bạn có thể copy tin nhắn báo đơn từ Zalo rồi gửi thẳng vào đây, Bot sẽ tự bóc tách để bạn bấm nút xác nhận lên đơn:`,
          ``,
          `<b>Ví dụ mẫu tin nhắn:</b>`,
          `<code>Chị Lan 0912345678 - 12 Cầu Giấy, Hà Nội - 1 full set S003 đen size L - ship 30k COD</code>`,
          ``,
          `• Gõ <code>/baocao</code> để xem nhanh doanh thu hôm nay.`,
        ].join("\n"),
      );
      return NextResponse.json({ ok: true });
    }

    if (/^\/(baocao|report)(?:@\S+)?$/i.test(rawInput)) {
      const { msg: reportMsg } = buildDailyReportMessageForState(state, vietnamDateKey());
      await sendTelegramMessage(tg.botToken, authorizedChatId, reportMsg);
      return NextResponse.json({ ok: true });
    }

    // Parse message as order (append to previous draft if user replied to bot's preview)
    const replyToId = msg.reply_to_message?.message_id;
    let combinedText = rawInput;
    let draftId = "";

    await mutateState((s) => {
      s.pendingTelegramOrders ||= [];
      const existing = replyToId
        ? s.pendingTelegramOrders.find((d) => d.botMessageId === replyToId)
        : undefined;
      if (existing) {
        combinedText = `${existing.rawText}\n${rawInput}`;
        draftId = existing.id;
      } else {
        draftId = `tg${s.nextId++}`;
      }
    });

    const parsed = parseOrderMessage(combinedText, {
      products: state.products,
      inventoryRows: state.inventoryRows,
      catalogRows: state.catalogRows,
      comboRules: state.settings.comboRules,
      orderChannels: state.settings.orderChannels,
      shippingProviders: state.settings.shippingProviders,
      defaultChannel:
        state.settings.orderChannels.find((c) => c.id !== "shopee")?.name ||
        "Tại cửa hàng",
    });

    const buttons =
      parsed.missingFields.length === 0
        ? [
            [
              { text: "✅ Xác nhận lên đơn", callback_data: `confirm:${draftId}` },
              { text: "❌ Hủy", callback_data: `cancel:${draftId}` },
            ],
          ]
        : [[{ text: "❌ Hủy bản nháp", callback_data: `cancel:${draftId}` }]];

    const sent = await sendTelegramMessageWithButtons(
      tg.botToken,
      authorizedChatId,
      formatOrderDraftPreviewMessage(parsed),
      buttons,
    );

    await mutateState((s) => {
      s.pendingTelegramOrders ||= [];
      const filtered = s.pendingTelegramOrders.filter((d) => d.id !== draftId);
      filtered.unshift({
        id: draftId,
        chatId: authorizedChatId,
        botMessageId: sent.messageId,
        rawText: combinedText,
        draft: parsed,
        createdAt: nowIso(),
      });
      s.pendingTelegramOrders = filtered.slice(0, 30);
    });
  }

  return NextResponse.json({ ok: true });
}

export async function GET(request: Request) {
  const { data } = await readState();
  const url = new URL(request.url);
  if (url.searchParams.get("view") === "migration-export") {
    if (!(await isAdminSession()))
      return jsonError("Đăng nhập khu kế toán để sao lưu dữ liệu.", 401);
    return new NextResponse(
      JSON.stringify(
        {
          format: "limit-sportswear-backup-v1",
          exportedAt: nowIso(),
          data,
        },
        null,
        2,
      ),
      {
        headers: {
          "content-type": "application/json; charset=utf-8",
          "content-disposition": `attachment; filename="limit-sportswear-backup-${vietnamDateKey()}.json"`,
          "cache-control": "private, no-store, max-age=0",
          "x-content-type-options": "nosniff",
        },
      },
    );
  }
  if (url.searchParams.get("view") === "staff") {
    const adminOk = await isAdminSession();
    const staffEnabled = data.settings.staffAccess?.enabled ?? true;
    if (!adminOk && !staffEnabled) {
      return jsonError("Cổng nhập đơn hiện đang tạm đóng.", 403);
    }
    const today = vietnamDateKey();
    const latestSnapshot = latestSnapshotDate(data.inventoryRows);
    const manualChannels = data.settings.orderChannels.filter(
      (ch) => ch.id !== "shopee" && ch.name.trim().toLocaleLowerCase("vi") !== "shopee",
    );
    const recentOrders = data.orders
      .filter((order) => !order.returned && order.orderDate.startsWith(today))
      .slice(0, 25)
      .map((order) => ({
        id: order.id,
        code: order.code,
        orderDate: order.orderDate,
        customerName: order.customerName,
        salesChannel: order.salesChannel,
        productName: order.productName,
        color: order.color,
        size: order.size,
        quantity: order.quantity,
        items: order.items,
        totalAmount: order.totalAmount,
        deliveryStatus: order.deliveryStatus,
        paymentStatus: order.paymentStatus,
        paymentMethod: order.paymentMethod,
        shippingProvider: order.shippingProvider,
      }));
    return NextResponse.json(
      {
        ok: true,
        todayDate: today,
        latestSnapshot,
        catalogRows: data.catalogRows.map(({ id, sku, name, price }) => ({
          id,
          sku,
          name,
          price,
        })),
        products: data.products.map(({ id, sku, name, salePrice, stock }) => ({
          id,
          sku,
          name,
          salePrice,
          stock,
        })),
        inventoryRows: latestSnapshot
          ? data.inventoryRows.filter((row) => row.snapshotDate === latestSnapshot)
          : [],
        comboRules: data.settings.comboRules || structuredClone(DEFAULT_COMBO_RULES),
        orderChannels: manualChannels.length ? manualChannels : data.settings.orderChannels,
        shippingProviders: data.settings.shippingProviders,
        recentOrders,
      },
      {
        headers: {
          "cache-control": "private, no-store, max-age=0",
        },
      },
    );
  }
  const dashboardView =
    url.searchParams.get("view") === "dashboard" ||
    url.searchParams.has("month");
  if (!dashboardView && (await isAdminSession())) {
    const safeStaffAccess = {
      enabled: data.settings.staffAccess?.enabled ?? true,
      hasPassword: Boolean(data.settings.staffAccess?.passwordHash),
      sessionVersion: data.settings.staffAccess?.sessionVersion ?? 0,
      updatedAt: data.settings.staffAccess?.updatedAt || "",
    };
    return NextResponse.json({
      ...data,
      settings: {
        ...data.settings,
        staffAccess: safeStaffAccess,
      },
    });
  }
  const requestedMonth = url.searchParams.get("month");
  const month = /^\d{4}-\d{2}$/.test(requestedMonth || "")
    ? requestedMonth!
    : vietnamDateKey().slice(0, 7);
  const requestedPeriod = url.searchParams.get("period");
  const periodMode = requestedPeriod === "week" || requestedPeriod === "month"
    ? requestedPeriod
    : data.settings.dashboard.defaultPeriod;
  const requestedDate = url.searchParams.get("date");
  const anchorDateKey = /^\d{4}-\d{2}-\d{2}$/.test(requestedDate || "")
    ? requestedDate!
    : `${month}-01`;
  const dateAtNoon = (value: string) => new Date(`${value}T12:00:00Z`);
  const dateKey = (value: Date) => value.toISOString().slice(0, 10);
  const anchorDate = dateAtNoon(anchorDateKey);
  const weekStartDate = new Date(anchorDate);
  weekStartDate.setUTCDate(anchorDate.getUTCDate() - ((anchorDate.getUTCDay() + 6) % 7));
  const weekEndDate = new Date(weekStartDate);
  weekEndDate.setUTCDate(weekStartDate.getUTCDate() + 6);
  const monthParts = month.split("-").map(Number);
  const periodStart = periodMode === "week" ? dateKey(weekStartDate) : `${month}-01`;
  const periodEnd = periodMode === "week"
    ? dateKey(weekEndDate)
    : dateKey(new Date(Date.UTC(monthParts[0], monthParts[1], 0, 12)));
  const inDashboardPeriod = (value: string) => {
    const key = value.slice(0, 10);
    return key >= periodStart && key <= periodEnd;
  };
  const activeOrders = data.orders.filter((order) => !order.returned);
  const monthOrders = activeOrders.filter((order) =>
    inDashboardPeriod(order.orderDate),
  );
  const monthCash = data.cash.filter((entry) =>
    inDashboardPeriod(entry.transactionDate),
  );
  const shopeeOrders = summarizeShopee(data.shopeeRows);
  const validShopeeOrders = shopeeOrders.filter(
    (order) => !canceledShopee(order),
  );
  const monthShopeeOrders = validShopeeOrders.filter((order) =>
    inDashboardPeriod(order.date),
  );
  const canceledMonthOrders = shopeeOrders.filter(
    (order) => inDashboardPeriod(order.date) && canceledShopee(order),
  );
  const shopeeChannelName =
    data.settings.orderChannels.find((option) => option.id === "shopee")
      ?.name || "Shopee";
  type DashboardDay = {
    date: string;
    orderCount: number;
    quantity: number;
    totalAmount: number;
    hasAttention: boolean;
    channels: Record<string, number>;
    items: SoldItem[];
  };
  const dayMap = monthOrders.reduce<Record<string, DashboardDay>>(
    (result, order) => {
      const date = order.orderDate.slice(0, 10);
      const day = (result[date] ||= {
        date,
        orderCount: 0,
        quantity: 0,
        totalAmount: 0,
        hasAttention: false,
        channels: {},
        items: [],
      });
      day.orderCount += 1;
      day.quantity += order.quantity;
      day.totalAmount += manualOrderRevenue(order);
      day.hasAttention ||=
        order.deliveryStatus.includes("Hoàn") ||
        order.paymentStatus.includes("Chờ");
      day.channels[order.salesChannel] =
        (day.channels[order.salesChannel] || 0) + 1;
      for (const item of order.items)
        addSoldItem(
          day.items,
          item.sku ||
            data.products.find((product) => product.id === item.productId)
              ?.sku ||
            item.productName,
          item.size,
          item.quantity,
        );
      return result;
    },
    {},
  );
  for (const order of monthShopeeOrders) {
    const date = order.date.slice(0, 10);
    const day = (dayMap[date] ||= {
      date,
      orderCount: 0,
      quantity: 0,
      totalAmount: 0,
      hasAttention: false,
      channels: {},
      items: [],
    });
    day.orderCount += 1;
    day.quantity += order.quantity;
    day.totalAmount += order.revenue;
    day.hasAttention ||=
      !order.status.includes("Hoàn thành") &&
      !order.status.includes("xác nhận đã nhận");
    day.channels[shopeeChannelName] =
      (day.channels[shopeeChannelName] || 0) + 1;
    for (const item of order.items)
      addSoldItem(day.items, item.sku, item.size, item.quantity);
  }
  const days = Object.values(dayMap);
  const shopeeRevenue = monthShopeeOrders.reduce(
    (sum, order) => sum + order.revenue,
    0,
  );
  // Monthly entered total is authoritative; do not double count per-order fees.
  const platformFees = periodMode === "month" ? data.monthlyPlatformFees[month] || 0 : 0;
  const cashExpense = monthCash
    .filter((entry) => entry.type === "Chi")
    .reduce((sum, entry) => sum + entry.amount, 0);
  const monthRevenue =
    shopeeRevenue +
    monthOrders.reduce((sum, order) => sum + manualOrderRevenue(order), 0);
  const monthExpense = platformFees + cashExpense;
  const capitalIn = monthCash.filter((entry) => entry.type === "Vốn vào").reduce((sum, entry) => sum + entry.amount, 0);
  const capitalOut = monthCash.filter((entry) => entry.type === "Rút vốn").reduce((sum, entry) => sum + entry.amount, 0);
  const capitalNet = capitalIn - capitalOut;
  const monthReceived = monthRevenue - monthExpense;
  const cashExpenses: Array<{
    id: number | string;
    date: string;
    category: string;
    amount: number;
  }> = monthCash
    .filter((entry) => entry.type === "Chi")
    .map((entry) => ({
      id: entry.id,
      date: entry.transactionDate.slice(0, 10),
      category: entry.category || "Chi khác",
      amount: entry.amount,
    }));
  if (platformFees > 0)
    cashExpenses.push({
      id: `platform-fee-${month}`,
      date: `${month}-01`,
      category: "Phí sàn",
      amount: platformFees,
    });
  cashExpenses.sort(
    (a, b) =>
      b.date.localeCompare(a.date) || String(b.id).localeCompare(String(a.id)),
  );
  const today = vietnamDateKey();
  const monthEnd = periodEnd;
  const latestSnapshot = data.inventoryRows.reduce(
    (latest, row) =>
      row.snapshotDate <= monthEnd && row.snapshotDate > latest
        ? row.snapshotDate
        : latest,
    "",
  );
  const inventoryRows = latestSnapshot
    ? data.inventoryRows.filter((row) => row.snapshotDate === latestSnapshot)
    : [];
  const inventorySnapshots = [
    ...new Set(
      data.inventoryRows
        .filter((row) => inDashboardPeriod(row.snapshotDate))
        .map((row) => row.snapshotDate),
    ),
  ]
    .sort()
    .reverse()
    .map((date) => {
      const rows = data.inventoryRows.filter(
        (row) => row.snapshotDate === date,
      );
      return {
        date,
        skuCount: rows.length,
        totalUnits: rows.reduce((sum, row) => sum + row.total, 0),
        lowStock: rows.filter((row) => row.total <= 5).length,
      };
    });
  const inventory = inventoryRows.length
    ? inventoryRows.map((row) => {
        const isFreeSize = /free\s*size/i.test(`${row.itemType} ${row.note}`);
        const freeSize = row.freeSize || (isFreeSize ? row.total : 0);
        const size = isFreeSize
          ? `Free size ${freeSize}`
          : `S ${row.sizeS} · M ${row.sizeM} · L ${row.sizeL}${freeSize ? ` · Free size ${freeSize}` : ""}${row.oversize ? ` · Oversize ${row.oversize}` : ""}`;
        return {
          sku: row.sku || row.itemType,
          name:
            row.itemType ||
            data.catalogRows.find((item) => item.sku === row.sku)?.name ||
            "Sản phẩm",
          color: row.color,
          size,
          stock: row.total,
          lowStockThreshold: 5,
        };
      })
    : data.products.map(
        ({ sku, name, color, size, stock, lowStockThreshold }) => ({
          sku,
          name,
          color,
          size: displaySize(size),
          stock,
          lowStockThreshold,
        }),
      );
  const configuredManualChannels = data.settings.orderChannels
    .filter((option) => option.id !== "shopee")
    .map((option) => option.name);
  const manualChannelNames = [
    ...new Set([
      ...configuredManualChannels,
      ...monthOrders.map((order) => order.salesChannel).filter(Boolean),
    ]),
  ];
  const channelSummary = [
    {
      name: shopeeChannelName,
      orders: monthShopeeOrders.length,
      revenue: shopeeRevenue,
    },
    ...manualChannelNames.map((name) => ({
      name,
      orders: monthOrders.filter((order) => order.salesChannel === name).length,
      revenue: monthOrders
        .filter((order) => order.salesChannel === name)
        .reduce((sum, order) => sum + manualOrderRevenue(order), 0),
    })),
  ];
  const cityCounts = new Map<string, number>();
  for (const order of monthOrders) {
    const city = vietnamProvinceFromAddress(order.address || "");
    if (!city) continue;
    cityCounts.set(city, (cityCounts.get(city) || 0) + 1);
  }
  for (const order of monthShopeeOrders) {
    const city = vietnamProvinceFromAddress(order.province || "");
    if (!city) continue;
    cityCounts.set(city, (cityCounts.get(city) || 0) + 1);
  }
  const citySummary = [...cityCounts.entries()]
    .map(([city, orders]) => ({ city, orders }))
    .sort((a, b) => b.orders - a.orders || a.city.localeCompare(b.city, "vi"));
  return NextResponse.json({
    month,
    period: { mode: periodMode, start: periodStart, end: periodEnd },
    dashboardSettings: data.settings.dashboard,
    summary: {
      todayOrders:
        activeOrders.filter((order) => order.orderDate.startsWith(today))
          .length +
        validShopeeOrders.filter((order) => order.date.startsWith(today))
          .length,
      monthOrders: monthOrders.length + monthShopeeOrders.length,
      monthRevenue,
      monthReceived,
      monthExpense,
      capitalIn,
      capitalOut,
      capitalNet,
      estimatedNet: monthReceived,
      productsSold:
        monthOrders.reduce((sum, order) => sum + order.quantity, 0) +
        monthShopeeOrders.reduce((sum, order) => sum + order.quantity, 0),
      averageOrderValue:
        monthOrders.length + monthShopeeOrders.length
          ? monthRevenue / (monthOrders.length + monthShopeeOrders.length)
          : 0,
      platformFees,
      cashExpense,
      canceledOrders: canceledMonthOrders.length,
      delivering: activeOrders.filter(
        (order) => order.deliveryStatus === "Đang giao",
      ).length,
      returns: data.returns.length,
      lowStock: inventory.filter(
        (product) => product.stock <= product.lowStockThreshold,
      ).length,
      stockUnits: inventory.reduce((sum, product) => sum + product.stock, 0),
    },
    days,
    cashExpenses,
    inventory,
    inventorySnapshotDate: latestSnapshot,
    inventorySnapshots,
    channelSummary,
    citySummary,
  });
}

export async function POST(request: Request) {
  if (new URL(request.url).searchParams.get("webhook") === "telegram") {
    return handleTelegramWebhookRequest(request);
  }
  const body = (await request.json()) as Record<string, unknown>;
  const action = String(body.action || "");
  const adminAuthed = await isAdminSession();
  let staffAuthed = false;
  if (!adminAuthed) {
    if (action === "staffCreateOrder") {
      const { data: current } = await readState();
      staffAuthed = current.settings.staffAccess?.enabled ?? true;
      if (!staffAuthed) {
        return jsonError("Cổng nhập đơn hiện đang tạm đóng.", 403);
      }
    }
    if (!staffAuthed) {
      return jsonError("Phiên đăng nhập đã hết hạn hoặc bạn không có quyền thực hiện thao tác này.", 401);
    }
  }
  try {
    if (action === "restoreMigrationBackup") {
      const incoming = body.data as Partial<StoreState> | undefined;
      if (
        !incoming ||
        !Array.isArray(incoming.products) ||
        !Array.isArray(incoming.orders) ||
        !Array.isArray(incoming.inventoryRows)
      ) {
        return jsonError("Tệp sao lưu không hợp lệ.");
      }
      await mutateState((state) => {
        Object.assign(state, emptyState(), structuredClone(incoming));
        normalizeState(state);
      });
      return NextResponse.json({ ok: true });
    }

    const affectedMonth = await mutationMonth(action, body);
    if (
      affectedMonth &&
      isPastMonth(affectedMonth) &&
      !(await isPastMonthUnlocked(affectedMonth))
    ) {
      return NextResponse.json(
        {
          error: `Tháng ${affectedMonth.slice(5, 7)}/${affectedMonth.slice(0, 4)} đang khóa. Hãy nhập passcode để chỉnh sửa.`,
          code: "PAST_MONTH_LOCKED",
          month: affectedMonth,
        },
        { status: 423 },
      );
    }

    if (action === "saveDashboardSettings") {
      const incoming = (body.settings || {}) as Record<string, unknown>;
      const defaultPeriod = text(incoming.defaultPeriod);
      const revenueChart = text(incoming.revenueChart);
      const channelChart = text(incoming.channelChart);
      const cityChart = text(incoming.cityChart);
      const stockChart = text(incoming.stockChart);
      if (
        !["month", "week"].includes(defaultPeriod) ||
        !["line", "bar", "area"].includes(revenueChart) ||
        !["cards", "bar", "pie"].includes(channelChart) ||
        !["area", "bar", "line"].includes(cityChart) ||
        !["table", "bar", "pie"].includes(stockChart)
      )
        return jsonError("Cấu hình Dashboard không hợp lệ.");
      await mutateState((state) => {
        state.settings.dashboard = {
          defaultPeriod: defaultPeriod as DashboardSettings["defaultPeriod"],
          revenueChart: revenueChart as DashboardSettings["revenueChart"],
          channelChart: channelChart as DashboardSettings["channelChart"],
          cityChart: cityChart as DashboardSettings["cityChart"],
          stockChart: stockChart as DashboardSettings["stockChart"],
        };
        addAudit(state, "Dashboard", 0, "Cập nhật hiển thị", JSON.stringify(state.settings.dashboard));
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "saveTelegramSettings") {
      const incoming = (body.telegram || {}) as Record<string, unknown>;
      const enabled = Boolean(incoming.enabled);
      const botToken = text(incoming.botToken);
      const chatId = text(incoming.chatId);
      const notifyNewOrder = incoming.notifyNewOrder !== false;
      const notifyLowStock = incoming.notifyLowStock !== false;
      const lowStockThreshold = Math.max(1, Number(incoming.lowStockThreshold) || 5);
      const notifyDailySummary = incoming.notifyDailySummary !== false;

      await mutateState((state) => {
        const prev = state.settings.telegram;
        state.settings.telegram = {
          enabled,
          botToken,
          chatId,
          notifyNewOrder,
          notifyLowStock,
          lowStockThreshold,
          notifyDailySummary,
          webhookSecret: prev?.webhookSecret || generateWebhookSecret(),
          webhookUrl: prev?.webhookUrl || "",
        };
        addAudit(state, "Cài đặt", 0, "Cập nhật Telegram Bot", `Bật: ${enabled ? "Có" : "Không"} · Chat ID: ${chatId}`);
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "registerTelegramWebhook") {
      const incoming = (body.telegram || {}) as Record<string, unknown>;
      const { data: current } = await readState();
      const botToken = text(incoming.botToken) || current.settings.telegram?.botToken || "";
      const chatId = text(incoming.chatId) || current.settings.telegram?.chatId || "";
      if (!botToken || !chatId) {
        return jsonError("Vui lòng nhập và lưu Bot Token cùng Chat ID trước khi kích hoạt nhận đơn.");
      }

      const origin = text(body.origin) || new URL(request.url).origin;
      if (!origin.startsWith("https://")) {
        return jsonError(
          "Telegram bắt buộc địa chỉ HTTPS (tên miền web chính thức trên Netlify). Trên localhost không thể nhận Webhook.",
        );
      }

      const webhookSecret = current.settings.telegram?.webhookSecret || generateWebhookSecret();
      const webhookUrl = `${origin.replace(/\/+$/, "")}/api/store?webhook=telegram`;
      const regRes = await setTelegramWebhook(botToken, webhookUrl, webhookSecret);
      if (!regRes.ok) {
        return jsonError(regRes.description || "Không thể đăng ký Webhook với Telegram.");
      }

      await mutateState((state) => {
        const prev = state.settings.telegram || structuredClone(DEFAULT_TELEGRAM_SETTINGS);
        state.settings.telegram = {
          ...prev,
          enabled: true,
          botToken,
          chatId,
          webhookSecret,
          webhookUrl,
        };
        addAudit(state, "Cài đặt", 0, "Kích hoạt Webhook Telegram", webhookUrl);
      });

      return NextResponse.json({
        ok: true,
        webhookUrl,
        message: "Đã kích hoạt nhận đơn trực tiếp từ Telegram thành công!",
      });
    }

    if (action === "testTelegram") {
      const incoming = (body.telegram || {}) as Record<string, unknown>;
      let botToken = text(incoming.botToken);
      let chatId = text(incoming.chatId);

      if (!botToken || !chatId) {
        const { data: current } = await readState();
        botToken = botToken || current.settings.telegram?.botToken || "";
        chatId = chatId || current.settings.telegram?.chatId || "";
      }

      if (!botToken || !chatId) {
        return jsonError("Vui lòng nhập Bot Token và Chat ID để kiểm tra.");
      }

      const msg = formatTestMessage();
      const res = await sendTelegramMessage(botToken, chatId, msg);
      if (!res.ok) {
        return jsonError(res.description || "Gửi tin nhắn Telegram thất bại.");
      }
      return NextResponse.json({ ok: true, message: "Đã gửi tin nhắn thử nghiệm thành công vào Telegram!" });
    }

    if (action === "sendDailyTelegramReport") {
      const { data: state } = await readState();
      const tg = state.settings.telegram;
      if (!tg?.botToken || !tg?.chatId) {
        return jsonError("Chưa cấu hình Bot Token hoặc Chat ID Telegram.");
      }

      const targetDate = text(body.date) || vietnamDateKey();
      const { formattedDate, msg } = buildDailyReportMessageForState(state, targetDate);

      const res = await sendTelegramMessage(tg.botToken, tg.chatId, msg);
      if (!res.ok) {
        return jsonError(res.description || "Gửi báo cáo qua Telegram thất bại.");
      }
      return NextResponse.json({ ok: true, message: `Đã gửi báo cáo ngày ${formattedDate} qua Telegram!` });
    }

    if (action === "saveStaffSettings") {
      const enabled = Boolean(body.enabled);
      const rawPassword = String(body.password ?? "").trim();
      if (rawPassword && rawPassword.length < 4) {
        return jsonError("Mật khẩu cổng nhân viên phải có ít nhất 4 ký tự.");
      }
      const { data: current } = await readState();
      const prevStaff = current.settings.staffAccess;
      const nextStaff: StaffAccessSettings = rawPassword
        ? await buildStaffAccessRecord(rawPassword, prevStaff, enabled)
        : {
            enabled,
            passwordHash: prevStaff?.passwordHash,
            salt: prevStaff?.salt,
            sessionVersion: (prevStaff?.sessionVersion ?? 1) + (enabled ? 0 : 1),
            updatedAt: new Date().toISOString(),
          };

      await mutateState((state) => {
        state.settings.staffAccess = nextStaff;
        addAudit(
          state,
          "Cài đặt",
          0,
          "Cập nhật cổng nhân viên",
          `${enabled ? "Bật" : "Tắt"} cổng nhân viên`,
        );
      });
      return NextResponse.json({
        ok: true,
        staffAccess: {
          enabled: nextStaff.enabled,
          hasPassword: Boolean(nextStaff.passwordHash),
          sessionVersion: nextStaff.sessionVersion,
          updatedAt: nextStaff.updatedAt || "",
        },
      });
    }

    if (action === "saveComboRule") {
      const rawRule = body.rule as Partial<ComboRule> | undefined;
      const sku = text(rawRule?.sku).toUpperCase();
      if (!sku) return jsonError("Mã sản phẩm (SKU) không được để trống.");
      const name = text(rawRule?.name) || `SET ${sku}`;
      const fullSetLabel = text(rawRule?.fullSetLabel) || "Full set";
      const rawComponents = Array.isArray(rawRule?.components) ? rawRule.components : [];
      if (!rawComponents.length)
        return jsonError("Cần ít nhất một món thành phần trong set.");
      const components: ComboComponent[] = rawComponents.map((c: Omit<Partial<ComboComponent>, "keywords"> & { keywords?: unknown }) => {
        const cName = text(c.name);
        const cKey = text(c.key) || nameSlug(cName).replace(/\s+/g, "-");
        const keywords = Array.isArray(c.keywords)
          ? c.keywords.map(text).filter(Boolean)
          : typeof c.keywords === "string"
            ? c.keywords.split(",").map(text).filter(Boolean)
            : [nameSlug(cName)];
        return {
          name: cName,
          key: cKey,
          deductInFullSet: c.deductInFullSet !== false,
          keywords,
        };
      });
      if (components.some((c) => !c.name))
        return jsonError("Tên các món thành phần không được để trống.");

      await mutateState((state) => {
        state.settings.comboRules ||= structuredClone(DEFAULT_COMBO_RULES);
        const index = state.settings.comboRules.findIndex(
          (r) => r.sku.toUpperCase() === sku,
        );
        const newRule: ComboRule = {
          id: rawRule?.id || state.nextId++,
          sku,
          name,
          fullSetLabel,
          components,
        };
        if (index >= 0) {
          state.settings.comboRules[index] = newRule;
        } else {
          state.settings.comboRules.push(newRule);
        }
        addAudit(
          state,
          "Cấu hình Set",
          0,
          index >= 0 ? "Cập nhật Set" : "Thêm mới Set",
          `${sku} — ${name} (${components.map((c) => c.name).join(", ")})`,
        );
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "deleteComboRule") {
      const sku = text(body.sku).toUpperCase();
      if (!sku) return jsonError("Mã sản phẩm (SKU) không hợp lệ.");
      if (isDefaultComboSku(sku))
        return jsonError(`${sku} là set mặc định nên không thể xóa. Bạn có thể bấm Sửa để thay đổi cấu hình.`);
      await mutateState((state) => {
        state.settings.comboRules ||= structuredClone(DEFAULT_COMBO_RULES);
        state.settings.comboRules = state.settings.comboRules.filter(
          (r) => r.sku.toUpperCase() !== sku,
        );
        addAudit(state, "Cấu hình Set", 0, "Xóa cấu hình Set", `Đã xóa cấu hình set mã ${sku}`);
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "saveMonthlyPlatformFee") {
      const month = text(body.editingMonth);
      const fee = Number(body.amount);
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !Number.isSafeInteger(fee) || fee < 0)
        return jsonError("Phí sàn phải là số tiền nguyên không âm và có tháng hợp lệ.");
      await mutateState((state) => {
        const previous = state.monthlyPlatformFees[month] || 0;
        state.monthlyPlatformFees[month] = fee;
        addAudit(state, "Phí sàn", 0, "Cập nhật phí sàn", `${month} · ${previous} → ${fee}`);
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "saveNamedOption") {
      const group = text(body.group);
      const optionId = text(body.optionId);
      const name = text(body.name).slice(0, 50);
      if (
        !(["orderChannels", "shippingProviders"] as string[]).includes(group) ||
        name.length < 2
      )
        return jsonError("Tên mục phải có ít nhất 2 ký tự.");
      let savedId = optionId;
      await mutateState((state) => {
        const options = state.settings[group as "orderChannels" | "shippingProviders"];
        if (
          options.some(
            (option) =>
              option.id !== optionId &&
              option.name.toLocaleLowerCase("vi") ===
                name.toLocaleLowerCase("vi"),
          )
        )
          throw new Error("Tên mục này đã tồn tại.");
        if (optionId) {
          const option = options.find((item) => item.id === optionId);
          if (!option) throw new Error("Không tìm thấy mục cần đổi tên.");
          const oldName = option.name;
          option.name = name;
          if (group === "orderChannels" && option.id !== "shopee")
            for (const order of state.orders)
              if (order.salesChannel === oldName) order.salesChannel = name;
          if (group === "shippingProviders")
            for (const row of state.spxRows)
              if (row.provider === oldName) row.provider = name;
          addAudit(
            state,
            group === "orderChannels" ? "Kênh đơn hàng" : "Đơn vị vận chuyển",
            0,
            "Đổi tên",
            `${oldName} → ${name}`,
          );
        } else {
          if (options.length >= 12)
            throw new Error("Mỗi nhóm được tạo tối đa 12 mục.");
          savedId = `${group === "orderChannels" ? "channel" : "carrier"}-${state.nextId++}`;
          options.push({ id: savedId, name });
          addAudit(
            state,
            group === "orderChannels" ? "Kênh đơn hàng" : "Đơn vị vận chuyển",
            0,
            "Thêm mục",
            name,
          );
        }
      });
      return NextResponse.json({ ok: true, id: savedId });
    }

    if (action === "createOrder" || action === "staffCreateOrder") {
      const input = (body.order ?? {}) as OrderInput;
      const isStaffSubmission = action === "staffCreateOrder";
      const safeOrderDate = text(input.orderDate) || vietnamDateKey();
      if (isStaffSubmission && isPastMonth(monthFrom(safeOrderDate))) {
        return jsonError("Nhân viên chỉ được nhập đơn trong tháng hiện tại.");
      }
      const normalizedInput: OrderInput = isStaffSubmission
        ? {
            ...input,
            orderDate: safeOrderDate,
            salesChannel: text(input.salesChannel) || "Tại cửa hàng",
          }
        : input;
      try {
        validatedOrderInput(normalizedInput);
      } catch (error) {
        return jsonError(
          error instanceof Error
            ? error.message
            : "Dữ liệu đơn hàng không hợp lệ.",
        );
      }
      let code = "";
      let orderForNotification: Order | undefined;
      let tgSettings: TelegramSettings | undefined;
      let lowStockItemsToNotify: Array<{ name: string; sku?: string; color?: string; size?: string; stock: number }> = [];
      await mutateState((state) => {
        const result = insertManualOrderInState(state, normalizedInput);
        code = result.code;
        orderForNotification = result.order;
        tgSettings = result.tgSettings;
        lowStockItemsToNotify = result.lowStockItemsToNotify;
        if (isStaffSubmission && state.audit.length > 0 && state.audit[0].entityId === result.order.id) {
          state.audit[0].action = "Nhân viên tạo mới";
        }
      });

      dispatchOrderTelegramAlerts(tgSettings, orderForNotification, lowStockItemsToNotify);

      return NextResponse.json({ ok: true, code });
    }

    if (action === "updateManualOrder") {
      const orderId = Number(body.orderId);
      const input = (body.order ?? {}) as OrderInput;
      let values: ReturnType<typeof validatedOrderInput>;
      try {
        values = validatedOrderInput(input);
      } catch (error) {
        return jsonError(
          error instanceof Error
            ? error.message
            : "Dữ liệu đơn hàng không hợp lệ.",
        );
      }
      const {
        surcharge,
        shippingFee,
        phone,
        address,
        shippingProvider,
        shippingNote,
        trackingCode,
        paymentMethod,
        discountType,
        discountValue,
      } = values;
      await mutateState((state) => {
        const order = state.orders.find((item) => item.id === orderId);
        if (!order || order.returned)
          throw new Error("Không tìm thấy đơn hàng có thể sửa.");
        const items = validatedOrderItems(state, input, values);
        if (
          !state.settings.shippingProviders.some(
            (provider) => provider.name === shippingProvider,
          )
        )
          throw new Error(
            "Đơn vị vận chuyển không còn tồn tại. Hãy tải lại trang và chọn lại.",
          );
        setManualOrderStock(state, order, false);
        const orderDate = text(input.orderDate) || order.orderDate;
        const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
        const discountAmount = calculateOrderDiscount(
          subtotal,
          discountType,
          discountValue,
        );
        const quantity = items.reduce((sum, item) => sum + item.quantity, 0);
        const totalAmount =
          subtotal - discountAmount + surcharge + shippingFee;
        const paymentStatus = input.paymentStatus || order.paymentStatus;
        const deliveryStatus = input.deliveryStatus || order.deliveryStatus;
        const first = items[0];
        Object.assign(order, {
          customerName: input.customerName!.trim(),
          phone,
          address,
          salesChannel: input.salesChannel || order.salesChannel,
          shippingProvider,
          shippingNote,
          trackingCode,
          shippingFee,
          deliveryStatus,
          paymentStatus,
          paymentMethod,
          orderDate,
          subtotal,
          discountType,
          discountValue,
          discountAmount,
          surcharge,
          totalAmount,
          productId: first.productId,
          productName: first.productName,
          color: first.color,
          size: first.size,
          quantity,
          items,
          reconciliationStatus:
            isPaidOrder(paymentStatus) ? "Đã khớp" : "Chưa xử lý",
        });
        setManualOrderStock(state, order, deliveryUsesStock(deliveryStatus));
        const shipmentSku = [...new Set(items.map((item) => item.sku))].join(
          ", ",
        );
        const shipment = state.spxRows.find(
          (row) => row.sourceOrderCode === order.code,
        );
        const shipmentValue = spxRow(
          {
            createDate: `${orderDate}T12:00`,
            trackingCode: trackingCode || order.code,
            status: deliveryStatus,
            sku: shipmentSku,
            color: items.length === 1 ? first.color : "",
            size: items.length === 1 ? first.size : "",
            province: address,
            recipient: order.customerName,
            provider: shippingProvider,
            shippingNote,
            sourceOrderCode: order.code,
            orderValue: totalAmount - shippingFee,
            codAmount:
              paymentMethod === "COD" ? totalAmount - shippingFee : 0,
            shippingFee,
          },
          shipment?.id || state.nextId++,
        );
        if (shipment)
          state.spxRows[state.spxRows.indexOf(shipment)] = shipmentValue;
        else state.spxRows.unshift(shipmentValue);
        const reconciliation = state.reconciliations.find(
          (item) => item.orderId === orderId,
        );
        if (reconciliation)
          Object.assign(reconciliation, {
            customerName: order.customerName,
            status: order.reconciliationStatus,
            expectedAmount: totalAmount,
            actualAmount: isPaidOrder(paymentStatus) ? totalAmount : 0,
            discrepancyType:
              isPaidOrder(paymentStatus) ? "Khớp đủ" : "Chờ tiền về",
          });
        const cashIndex = state.cash.findIndex(
          (item) => item.type === "Thu" && item.reference === order.code,
        );
        if (isPaidOrder(paymentStatus)) {
          const value = {
            id: cashIndex >= 0 ? state.cash[cashIndex].id : state.nextId++,
            type: "Thu",
            category: "Tiền bán hàng",
            amount: totalAmount - shippingFee,
            partner: order.customerName,
            reference: order.code,
            note: AUTO_INCOME_NOTE,
            transactionDate: orderDate,
          };
          if (cashIndex >= 0) state.cash[cashIndex] = value;
          else state.cash.unshift(value);
        } else if (cashIndex >= 0) state.cash.splice(cashIndex, 1);
        addAudit(
          state,
          "Đơn hàng",
          orderId,
          "Sửa đơn",
          `${order.salesChannel} · ${order.code} · ${items.length} dòng · ${quantity} sản phẩm · ${totalAmount}`,
        );
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "deleteManualOrder") {
      const orderId = Number(body.orderId);
      await mutateState((state) => {
        const index = state.orders.findIndex((item) => item.id === orderId);
        if (index < 0 || state.orders[index].returned)
          throw new Error("Không tìm thấy đơn hàng có thể xóa.");
        const order = state.orders[index];
        let restoredQuantity = 0;
        let skippedLegacyQuantity = 0;
        for (const item of order.items) {
          if (!order.stockDeducted) continue;
          // Older manual rows could be saved before color and size became
          // required. Their inventory target is ambiguous, so deleting them
          // must not guess a stock row or inflate the aggregate product stock.
          if (!item.color.trim() || !inventorySizeKey(item.size)) {
            skippedLegacyQuantity += item.quantity;
            continue;
          }
          adjustInventoryForOrder(state, {
            sku: item.sku,
            productName: item.productName,
            color: item.color,
            size: item.size,
            quantityChange: item.quantity,
          });
          const product = state.products.find(
            (entry) => entry.id === item.productId,
          );
          if (product) product.stock += item.quantity;
          restoredQuantity += item.quantity;
        }
        state.orders.splice(index, 1);
        state.spxRows = state.spxRows.filter(
          (row) => row.sourceOrderCode !== order.code,
        );
        state.reconciliations = state.reconciliations.filter(
          (row) => row.orderId !== orderId,
        );
        state.cash = state.cash.filter((row) => row.reference !== order.code);
        state.movements = state.movements.filter(
          (row) => row.orderCode !== order.code,
        );
        addAudit(
          state,
          "Đơn hàng",
          orderId,
          "Xóa đơn",
          `${order.salesChannel} · ${order.code} · hoàn kho ${restoredQuantity}${skippedLegacyQuantity ? ` · bỏ qua hoàn kho ${skippedLegacyQuantity} sản phẩm cũ thiếu màu/size` : ""}`,
        );
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "exchangeOrderSize") {
      await mutateState((state) => {
        const order = state.orders.find((row) => row.id === Number(body.orderId));
        if (!order || order.returned) throw new Error("Không tìm thấy đơn có thể đổi size.");
        if (order.stockDeducted === false)
          throw new Error("Đơn đang chờ lấy hàng nên chưa trừ kho và chưa thể đổi size.");
        const index = Number(body.itemIndex);
        const item = order.items[index];
        const quantity = Number(body.quantity);
        const newSize = displaySize(text(body.newSize));
        if (!Number.isInteger(index) || !item || !Number.isInteger(quantity) || quantity < 1 || quantity > item.quantity)
          throw new Error("Số lượng đổi không hợp lệ.");
        if (item.size !== text(body.oldSize)) throw new Error("Đơn đã thay đổi. Hãy tải lại và chọn lại sản phẩm.");
        if (!inventorySizeKey(newSize) || inventorySizeKey(newSize) === inventorySizeKey(item.size))
          throw new Error("Hãy chọn size nhận khác size trả.");
        if (!state.inventoryRows.length) throw new Error("Chưa có bảng tồn kho để đổi size.");
        const oldSize = item.size;
        const stockInput = { sku: item.sku, productName: item.productName, color: item.color };
        adjustInventoryForOrder(state, { ...stockInput, size: oldSize, quantityChange: quantity });
        adjustInventoryForOrder(state, { ...stockInput, size: newSize, quantityChange: -quantity });
        if (quantity === item.quantity) item.size = newSize;
        else {
          item.quantity -= quantity;
          item.lineTotal = item.unitPrice * item.quantity;
          order.items.splice(index + 1, 0, { ...item, size: newSize, quantity, lineTotal: item.unitPrice * quantity });
        }
        order.size = order.items.map((row) => row.size).join(", ");
        for (const [size, delta] of [[oldSize, quantity], [newSize, -quantity]] as const)
          state.movements.unshift({ id: state.nextId++, ...stockInput, size, quantityChange: delta, reason: "Đổi size", createdAt: nowIso(), orderCode: order.code, note: text(body.note) });
        addAudit(state, "Đơn hàng", order.id, "Đổi size", `${order.code} · ${item.sku} · ${item.productName} · ${item.color} · ${oldSize} → ${newSize} × ${quantity} · ${text(body.note)}`);
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "recordInventoryChange") {
      const entry = (body.entry ?? {}) as Record<string, unknown>;
      const eventType = text(entry.eventType);
      const transactionDate = text(entry.transactionDate);
      const sku = text(entry.sku).toUpperCase();
      const itemType = text(entry.itemType);
      const color = text(entry.color);
      const size = displaySize(text(entry.size));
      const quantity = amount(entry.quantity);
      const note = text(entry.note).slice(0, 300);
      const orderCode = text(entry.orderCode).slice(0, 100);
      if (
        !["Hoàn hàng", "Nhập hàng", "Hàng lỗi"].includes(eventType) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(transactionDate) ||
        !sku ||
        !itemType ||
        (eventType === "Hàng lỗi" && !color) ||
        !["S", "M", "L", "Free size", "Oversize"].includes(size) ||
        !Number.isInteger(quantity) ||
        quantity < 1
      )
        return jsonError(
          "Vui lòng nhập đủ ngày, mã hàng, size và số lượng hợp lệ.",
        );
      await mutateState((state) => {
        let dayRows = state.inventoryRows.filter(
          (row) => row.snapshotDate === transactionDate,
        );
        if (!dayRows.length) {
          const sourceDate = state.inventoryRows.reduce(
            (latest, row) =>
              row.snapshotDate < transactionDate && row.snapshotDate > latest
                ? row.snapshotDate
                : latest,
            "",
          );
          if (sourceDate) {
            dayRows = state.inventoryRows
              .filter((row) => row.snapshotDate === sourceDate)
              .map((row) => ({
                ...row,
                id: state.nextId++,
                snapshotDate: transactionDate,
              }));
            state.inventoryRows.unshift(...dayRows);
          }
        }
        const sameColor = (value: string) =>
          catalogIdentityKey("", value) === catalogIdentityKey("", color);
        const comboRules = state.settings?.comboRules;
        const requestedKey = productPriceKey(sku, itemType, comboRules);
        const fullSet = fullSetDefinition(sku, requestedKey, comboRules);
        let inventories = fullSet
          ? fullSet.keys.map((key) =>
              dayRows.find(
                (row) =>
                  row.sku === sku &&
                  sameColor(row.color) &&
                  productPriceKey(row.sku, row.itemType, comboRules) === key,
              ),
            )
          : [
              dayRows.find(
                (row) =>
                  row.sku === sku &&
                  catalogIdentityKey(row.sku, row.itemType) ===
                    catalogIdentityKey(sku, itemType) &&
                  sameColor(row.color),
              ),
            ];
        if (!fullSet && !inventories[0]) {
          const candidates = dayRows.filter(
            (row) => row.sku === sku && sameColor(row.color) &&
              (productPriceKey(row.sku, row.itemType, comboRules) === requestedKey ||
                (!row.itemType.trim() && state.catalogRows.filter((item) => item.sku === sku).length === 1)),
          );
          if (candidates.length === 1) inventories = [candidates[0]];
        }
        if (inventories.some((inventory) => !inventory)) {
          if (fullSet)
            throw new Error(
              `Không tìm thấy đủ ${fullSet.label} ${sku} · ${color} trong bảng kho ngày ${transactionDate}.`,
            );
          throw new Error("Không tìm thấy đúng mã, loại sản phẩm và màu trong kho của ngày này. Hãy chọn biến thể đã có trong bảng kiểm kho; hệ thống không tự tạo sản phẩm mới.");
        }
        const sizeKey = inventorySizeKey(size);
        const quantityChange = eventType === "Hàng lỗi" ? -quantity : quantity;
        const resolvedInventories = inventories.filter(
          (inventory): inventory is InventoryRow => Boolean(inventory),
        );
        if (
          resolvedInventories.some(
            (inventory) => inventory[sizeKey] + quantityChange < 0,
          )
        )
          throw new Error("Số lượng hàng lỗi vượt quá tồn kho hiện có.");
        for (const inventory of resolvedInventories) {
          inventory[sizeKey] += quantityChange;
          inventory.total += quantityChange;
          const product = state.products.find(
            (row) =>
              row.sku === sku &&
              sameColor(row.color) &&
              displaySize(row.size) === size &&
              productPriceKey(row.sku, row.name, comboRules) ===
                productPriceKey(inventory.sku, inventory.itemType, comboRules),
          );
          if (product)
            product.stock = Math.max(0, product.stock + quantityChange);
        }
        const inventory = resolvedInventories[0];
        const productName = fullSet ? "Full set" : inventory.itemType || itemType || "Sản phẩm";
        state.movements.unshift({
          id: state.nextId++,
          quantityChange,
          reason: eventType,
          createdAt: `${transactionDate}T12:00:00.000Z`,
          sku,
          productName,
          color: color || inventory.color,
          size,
          orderCode,
          note,
        });
        addAudit(
          state,
          "Kho hàng",
          inventory.id,
          eventType,
          `${sku} · ${itemType} · ${color || inventory.color || "không màu"} · ${size} ${quantityChange > 0 ? "+" : ""}${quantityChange}${note ? ` · ${note}` : ""}`,
        );
      });
      return NextResponse.json({ ok: true, snapshotDate: transactionDate });
    }

    if (action === "deleteInventoryChange") {
      const movementId = amount(body.movementId);
      await mutateState((state) => {
        const movementIndex = state.movements.findIndex(
          (item) => item.id === movementId,
        );
        const movement = state.movements[movementIndex];
        if (
          !movement ||
          !["Hoàn hàng", "Nhập hàng", "Hàng lỗi"].includes(movement.reason)
        )
          throw new Error("Không tìm thấy lần ghi nhận kho cần xóa.");
        const transactionDate = movement.createdAt.slice(0, 10);
        const sameColor = (value: string) =>
          !movement.color ||
          value.toLocaleLowerCase("vi") ===
            movement.color.toLocaleLowerCase("vi");
        const comboRules = state.settings?.comboRules;
        const movementKey = productPriceKey(
          movement.sku,
          movement.productName,
          comboRules,
        );
        const fullSetKeys =
          fullSetDefinition(movement.sku, movementKey, comboRules)?.keys ?? [];
        const inventories = fullSetKeys.length
          ? fullSetKeys.map((key) =>
              state.inventoryRows.find(
                (row) =>
                  row.snapshotDate === transactionDate &&
                  row.sku === movement.sku &&
                  sameColor(row.color) &&
                  productPriceKey(row.sku, row.itemType, comboRules) === key,
              ),
            )
          : [
              state.inventoryRows.find(
                (row) =>
                  row.snapshotDate === transactionDate &&
                  row.sku === movement.sku &&
                  sameColor(row.color) &&
                  productPriceKey(row.sku, row.itemType, comboRules) === movementKey,
              ) ||
                state.inventoryRows.find(
                  (row) =>
                    row.snapshotDate === transactionDate &&
                    row.sku === movement.sku &&
                    sameColor(row.color),
                ),
            ];
        if (inventories.some((inventory) => !inventory))
          throw new Error("Không tìm thấy dòng tồn kho để hoàn tác.");
        const movementSize = displaySize(text(movement.size));
        const sizeKey = inventorySizeKey(movementSize);
        if (!sizeKey) throw new Error("Size của lần ghi nhận không hợp lệ.");
        const reversal = -movement.quantityChange;
        const resolvedInventories = inventories.filter(
          (inventory): inventory is InventoryRow => Boolean(inventory),
        );
        if (
          resolvedInventories.some(
            (inventory) => inventory[sizeKey] + reversal < 0,
          )
        )
          throw new Error("Không thể hoàn tác vì tồn kho hiện tại không đủ.");
        for (const inventory of resolvedInventories) {
          inventory[sizeKey] += reversal;
          inventory.total += reversal;
          const product = state.products.find(
            (row) =>
              row.sku === movement.sku &&
              sameColor(row.color) &&
              displaySize(row.size) === movementSize &&
              productPriceKey(row.sku, row.name, comboRules) ===
                productPriceKey(inventory.sku, inventory.itemType, comboRules),
          );
          if (product && product.stock + reversal >= 0)
            product.stock += reversal;
        }
        const inventory = resolvedInventories[0];
        state.movements.splice(movementIndex, 1);
        addAudit(
          state,
          "Kho hàng",
          inventory.id,
          `Xóa ${movement.reason.toLowerCase()}`,
          `${movement.sku} · ${movement.productName} · ${movement.color || inventory.color || "không màu"} · ${movementSize} ${reversal > 0 ? "+" : ""}${reversal}`,
        );
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "createCash") {
      const input = (body.cash ?? {}) as CashInput;
      const amount = Number(input.amount);
      const type = input.type || "";
      if (
        !isCashFlowType(type) ||
        !input.category?.trim() ||
        !Number.isInteger(amount) ||
        amount <= 0
      )
        return jsonError("Vui lòng nhập loại, nhóm và số tiền hợp lệ.");
      await mutateState((state) => {
        const id = state.nextId++;
        state.cash.unshift({
          id,
          type,
          category: input.category!.trim(),
          amount,
          partner: input.partner?.trim() || "",
          reference: input.reference?.trim() || "",
          note: input.note?.trim() || "",
          transactionDate: input.transactionDate || vietnamDateKey(),
        });
        addAudit(state, "Thu chi", id, "Tạo giao dịch", `${type} · ${amount}`);
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "deleteCash") {
      const cashId = Number(body.cashId);
      if (!Number.isInteger(cashId) || cashId <= 0)
        return jsonError("Mã giao dịch thu chi không hợp lệ.");
      await mutateState((state) => {
        const index = state.cash.findIndex((item) => item.id === cashId);
        if (index < 0) throw new Error("Không tìm thấy giao dịch thu chi.");
        const [removed] = state.cash.splice(index, 1);
        addAudit(
          state,
          "Thu chi",
          removed.id,
          "Xóa giao dịch",
          `${removed.type} · ${removed.category} · ${removed.amount}`,
        );
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "returnOrder") {
      const orderId = Number(body.orderId);
      const refundAmount = Number(body.refundAmount) || 0;
      const reason = String(body.reason || "Khách trả hàng");
      const requestedReturnDate = text(body.returnDate);
      await mutateState((state) => {
        const order = state.orders.find((item) => item.id === orderId);
        if (!order || order.returned)
          throw new Error("Đơn hàng không tồn tại hoặc đã được hoàn trước đó.");
        const returnDate = /^\d{4}-\d{2}-\d{2}$/.test(requestedReturnDate)
          ? requestedReturnDate
          : vietnamDateKey();
        const restoredStock = order.stockDeducted;
        const previousDeliveryStatus = order.deliveryStatus;
        const previousPaymentStatus = order.paymentStatus;
        const shipment = state.spxRows.find(
          (row) => row.sourceOrderCode === order.code,
        );
        const previousShipmentStatus = shipment?.status || "";
        if (restoredStock)
          for (const item of order.items) {
            adjustInventoryForOrder(state, {
              sku: item.sku,
              productName: item.productName,
              color: item.color,
              size: item.size,
              quantityChange: item.quantity,
            });
            const product = state.products.find(
              (entry) => entry.id === item.productId,
            );
            if (product) product.stock += item.quantity;
          }
        order.stockDeducted = false;
        state.movements = state.movements.filter(
          (movement) =>
            movement.orderCode !== order.code || movement.reason !== "Bán hàng",
        );
        order.returned = 1;
        order.deliveryStatus = "Hoàn hàng";
        order.paymentStatus = refundAmount > 0 ? "Đã hoàn tiền" : "Chờ hoàn";
        const automaticIncome = state.cash.find(
          (entry) =>
            entry.type === "Thu" &&
            entry.reference === order.code &&
            entry.note === AUTO_INCOME_NOTE,
        );
        if (automaticIncome) automaticIncome.amount = 0;
        if (shipment) shipment.status = "Hoàn hàng";
        state.returns.unshift({
          id: state.nextId++,
          orderId,
          orderCode: order.code,
          quantity: order.quantity,
          refundAmount,
          reason,
          createdAt: `${returnDate}T12:00:00.000Z`,
          source: "manual",
          previousDeliveryStatus,
          previousPaymentStatus,
          previousStockDeducted: restoredStock,
          previousShipmentStatus,
        });
        if (restoredStock)
          for (const item of order.items)
            state.movements.unshift({
              id: state.nextId++,
              quantityChange: item.quantity,
              reason: "Hoàn hàng",
              createdAt: `${returnDate}T12:00:00.000Z`,
              sku: item.sku,
              productName: item.productName,
              color: item.color,
              size: item.size,
              orderCode: order.code,
            });
        if (refundAmount > 0)
          state.cash.unshift({
            id: state.nextId++,
            type: "Chi",
            category: "Hoàn tiền khách",
            amount: refundAmount,
            partner: order.customerName,
            reference: `HOAN-${order.code}`,
            note: reason,
            transactionDate: `${returnDate}T12:00:00.000Z`,
          });
        addAudit(
          state,
          "Đơn hàng",
          orderId,
          "Hoàn hàng",
          `${order.quantity} sản phẩm · hoàn ${refundAmount}`,
        );
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "returnShopeeOrder") {
      const rowId = amount(body.rowId);
      const reason = text(body.reason) || "Khách trả hàng";
      const requestedReturnDate = text(body.returnDate);
      await mutateState((state) => {
        const selected = state.shopeeRows.find((row) => row.id === rowId);
        if (!selected) throw new Error("Không tìm thấy đơn Shopee.");
        const key = shopeeOrderKey(selected);
        const orderRows = state.shopeeRows.filter(
          (row) => shopeeOrderKey(row) === key,
        );
        if (
          orderRows.some((row) => returnedShopeeStatus(row.orderStatus))
        )
          throw new Error("Đơn Shopee này đã được hoàn trước đó.");
        const returnDate = /^\d{4}-\d{2}-\d{2}$/.test(requestedReturnDate)
          ? requestedReturnDate
          : vietnamDateKey();
        const previousShopeeRows = orderRows.map((row) => ({
          id: row.id,
          orderStatus: row.orderStatus,
          stockDeducted: row.stockDeducted,
        }));
        let restoredQuantity = 0;
        for (const row of orderRows) {
          if (row.stockDeducted && adjustInventoryForShopeeRow(state, row, 1)) {
            restoredQuantity += row.quantity;
            state.movements.unshift({
              id: state.nextId++,
              quantityChange: row.quantity,
              reason: "Hoàn hàng",
              createdAt: `${returnDate}T12:00:00.000Z`,
              sku: row.sku,
              productName: row.productName,
              color: row.color,
              size: row.size,
              orderCode: selected.orderCode || selected.trackingCode,
              note: reason,
            });
          }
          row.orderStatus = "Đã hoàn";
          row.netOrderValue = 0;
          row.stockDeducted = false;
          row.stockIssue = "Đơn đã hoàn — không tính doanh thu";
        }
        state.returns.unshift({
          id: state.nextId++,
          orderId: selected.id,
          orderCode: selected.orderCode || selected.trackingCode || String(selected.id),
          quantity: orderRows.reduce((sum, row) => sum + row.quantity, 0),
          refundAmount: 0,
          reason,
          createdAt: `${returnDate}T12:00:00.000Z`,
          source: "shopee",
          previousShopeeRows,
        });
        addAudit(
          state,
          "Đơn Shopee",
          selected.id,
          "Hoàn hàng",
          `${selected.orderCode || selected.trackingCode || selected.id} · trả kho ${restoredQuantity} sản phẩm · trừ toàn bộ tiền đơn`,
        );
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "deleteOrderReturn") {
      const returnId = amount(body.returnId);
      await mutateState((state) => {
        const returnIndex = state.returns.findIndex(
          (item) => item.id === returnId,
        );
        const returnedOrder = state.returns[returnIndex];
        if (!returnedOrder)
          throw new Error("Không tìm thấy lần hoàn đơn cần xóa.");
        if (returnedOrder.source === "manual") {
          const order = state.orders.find(
            (item) => item.id === returnedOrder.orderId,
          );
          if (!order || !order.returned)
            throw new Error("Không tìm thấy đơn đã hoàn để khôi phục.");
          if (
            returnedOrder.previousDeliveryStatus === undefined ||
            returnedOrder.previousPaymentStatus === undefined
          )
            throw new Error(
              "Lần hoàn cũ này chưa có đủ trạng thái để khôi phục tự động.",
            );
          order.returned = 0;
          order.deliveryStatus = returnedOrder.previousDeliveryStatus;
          order.paymentStatus = returnedOrder.previousPaymentStatus;
          order.stockDeducted = false;
          if (returnedOrder.previousStockDeducted)
            setManualOrderStock(state, order, true);
          const automaticIncome = state.cash.find(
            (entry) =>
              entry.type === "Thu" &&
              entry.reference === order.code &&
              entry.note === AUTO_INCOME_NOTE,
          );
          if (automaticIncome)
            automaticIncome.amount = manualOrderRevenue(order);
          const shipment = state.spxRows.find(
            (row) => row.sourceOrderCode === order.code,
          );
          if (shipment && returnedOrder.previousShipmentStatus !== undefined)
            shipment.status = returnedOrder.previousShipmentStatus;
          state.cash = state.cash.filter(
            (entry) => entry.reference !== `HOAN-${order.code}`,
          );
        } else if (returnedOrder.source === "shopee") {
          if (!returnedOrder.previousShopeeRows?.length)
            throw new Error(
              "Lần hoàn Shopee này chưa có đủ trạng thái để khôi phục tự động.",
            );
          for (const previous of returnedOrder.previousShopeeRows) {
            const row = state.shopeeRows.find((item) => item.id === previous.id);
            if (!row)
              throw new Error("Không tìm thấy đủ sản phẩm của đơn Shopee.");
            row.orderStatus = previous.orderStatus;
            row.stockDeducted = false;
            row.stockIssue = "";
            if (previous.stockDeducted)
              adjustInventoryForShopeeRow(state, row, -1);
          }
          refreshShopeeNetValues(state.shopeeRows);
        } else {
          throw new Error(
            "Lần hoàn cũ này chưa hỗ trợ khôi phục tự động.",
          );
        }
        state.movements = state.movements.filter(
          (movement) =>
            !(
              movement.reason === "Hoàn hàng" &&
              movement.orderCode === returnedOrder.orderCode &&
              movement.createdAt === returnedOrder.createdAt
            ),
        );
        state.returns.splice(returnIndex, 1);
        addAudit(
          state,
          returnedOrder.source === "shopee" ? "Đơn Shopee" : "Đơn hàng",
          returnedOrder.orderId,
          "Xóa hoàn hàng",
          `${returnedOrder.orderCode} · khôi phục đơn và doanh thu`,
        );
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "deleteShopeeOrder") {
      await mutateState((state) => {
        const selected = state.shopeeRows.find((row) => row.id === amount(body.rowId));
        if (!selected) throw new Error("Không tìm thấy đơn Shopee.");
        const code = shopeeOrderKey(selected);
        const month = selected.orderDate.slice(0, 7);
        const removed = state.shopeeRows.filter(
          (row) =>
            shopeeOrderKey(row) === code && row.orderDate.startsWith(month),
        );
        for (const row of removed)
          if (row.stockDeducted) adjustInventoryForShopeeRow(state, row, 1);
        state.shopeeRows = state.shopeeRows.filter(
          (row) =>
            !(
              shopeeOrderKey(row) === code &&
              row.orderDate.startsWith(month)
            ),
        );
        addAudit(state, "Đơn hàng", selected.id, "Xóa đơn Shopee", code);
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "saveWorkbookRow") {
      const sheet = text(body.sheet);
      const input = (body.row ?? {}) as Record<string, unknown>;
      const requestedId = amount(input.id);
      if (requestedId && (sheet === "shopee" || sheet === "inventory")) {
        const { data } = await readState();
        const existingMonth =
          sheet === "shopee"
            ? monthFrom(
                data.shopeeRows.find((row) => row.id === requestedId)
                  ?.orderDate,
              )
            : monthFrom(
                data.inventoryRows.find((row) => row.id === requestedId)
                  ?.snapshotDate,
              );
        const nextMonth =
          sheet === "shopee"
            ? monthFrom(input.orderDate)
            : monthFrom(input.snapshotDate);
        if (existingMonth && nextMonth && existingMonth !== nextMonth)
          return jsonError(
            "Không thể chuyển một dòng dữ liệu sang tháng khác. Hãy tạo dòng mới ở tháng cần ghi nhận.",
          );
      }
      let savedId = 0;
      await mutateState((state) => {
        const save = <T extends { id: number }>(rows: T[], value: T) => {
          const index = rows.findIndex((row) => row.id === requestedId);
          if (index >= 0) rows[index] = value;
          else rows.unshift(value);
        };
        savedId = requestedId || state.nextId++;
        if (sheet === "shopee") {
          const existing = state.shopeeRows.find((row) => row.id === requestedId);
          if (existing?.stockDeducted)
            adjustInventoryForShopeeRow(state, existing, 1);
          const updated = shopeeRow(input, savedId);
          updated.stockDeducted = false;
          updated.stockIssue = "";
          adjustInventoryForShopeeRow(state, updated, -1);
          save(state.shopeeRows, updated);
          refreshShopeeNetValues(state.shopeeRows);
        }
        else if (sheet === "spx") save(state.spxRows, spxRow(input, savedId));
        else if (sheet === "inventory")
          save(state.inventoryRows, inventoryRow(input, savedId));
        else if (sheet === "catalog") {
          const updatedCatalog = catalogRow(input, savedId);
          save(state.catalogRows, updatedCatalog);
          const updatedKey = catalogIdentityKey(
            updatedCatalog.sku,
            updatedCatalog.name,
          );
          const matchingCatalogRows = state.catalogRows.filter(
            (row) => row.sku === updatedCatalog.sku,
          );
          if (matchingCatalogRows.length === 1) {
            const product = state.products.find(
              (row) => row.sku === updatedCatalog.sku,
            );
            if (product) product.salePrice = updatedCatalog.price;
          }
          for (const order of state.orders) {
            let changed = false;
            for (const item of order.items) {
              if (catalogIdentityKey(item.sku, item.productName) !== updatedKey)
                continue;
              item.unitPrice = updatedCatalog.price;
              item.lineTotal = updatedCatalog.price * item.quantity;
              changed = true;
            }
            if (!changed) continue;
            order.subtotal = order.items.reduce(
              (sum, item) => sum + item.lineTotal,
              0,
            );
            order.discountAmount = calculateOrderDiscount(
              order.subtotal,
              order.discountType,
              order.discountValue,
            );
            order.totalAmount =
              order.subtotal -
              order.discountAmount +
              order.surcharge +
              order.shippingFee;
            const first = order.items[0];
            if (first) {
              order.productId = first.productId;
              order.productName = first.productName;
              order.color = first.color;
              order.size = first.size;
            }
            const shipment = state.spxRows.find(
              (row) => row.sourceOrderCode === order.code,
            );
            if (shipment) {
              shipment.orderValue = order.totalAmount - order.shippingFee;
              if (order.paymentMethod === "COD")
                shipment.codAmount = order.totalAmount - order.shippingFee;
              shipment.total = spxReceivable(shipment);
            }
            const reconciliation = state.reconciliations.find(
              (row) => row.orderId === order.id,
            );
            if (reconciliation)
              reconciliation.expectedAmount = order.totalAmount;
            const cash = state.cash.find(
              (row) =>
                row.type === "Thu" &&
                row.reference === order.code &&
                row.note === AUTO_INCOME_NOTE,
            );
            if (cash) cash.amount = manualOrderRevenue(order);
          }
        } else throw new Error("Bảng dữ liệu không hợp lệ.");
        const entityName =
          sheet === "shopee"
            ? `Đơn hàng · ${state.settings.orderChannels.find((option) => option.id === "shopee")?.name || "Shopee"}`
            : sheet === "spx"
              ? `Vận chuyển · ${text(input.provider) || "SPX"}`
              : sheet === "inventory"
                ? "Kho hàng"
                : "Mã sản phẩm";
        addAudit(
          state,
          entityName,
          savedId,
          requestedId ? "Sửa dòng" : "Thêm dòng",
          sheet === "spx"
            ? text(input.trackingCode) || "Vận đơn"
            : text(input.sku) || sheet.toUpperCase(),
        );
      });
      return NextResponse.json({ ok: true, id: savedId });
    }

    if (action === "startInventoryCheck") {
      const snapshotDate = text(body.snapshotDate);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(snapshotDate))
        return jsonError("Ngày kiểm kho không hợp lệ.");
      let count = 0;
      let sourceDate = "";
      await mutateState((state) => {
        if (
          state.inventoryRows.some((row) => row.snapshotDate === snapshotDate)
        )
          throw new Error("Ngày này đã có bảng kiểm kho.");
        sourceDate = state.inventoryRows.reduce(
          (latest, row) =>
            row.snapshotDate < snapshotDate && row.snapshotDate > latest
              ? row.snapshotDate
              : latest,
          "",
        );
        if (!sourceDate)
          throw new Error(
            "Chưa có bản kiểm kho trước đó để tạo bảng mới. Hãy thêm dòng đầu tiên thủ công.",
          );
        const sourceRows = state.inventoryRows.filter(
          (row) => row.snapshotDate === sourceDate,
        );
        const copies = sourceRows.map((row) => {
          const descriptor = `${row.itemType} ${row.note}`;
          const noRecordedSizes =
            row.sizeS + row.sizeM + row.sizeL + row.freeSize + row.oversize ===
            0;
          return {
            ...row,
            id: state.nextId++,
            snapshotDate,
            freeSize:
              noRecordedSizes && /free\s*size/i.test(descriptor)
                ? row.total
                : row.freeSize,
            oversize:
              noRecordedSizes && /over\s*size|oversize/i.test(descriptor)
                ? row.total
                : row.oversize,
          };
        });
        state.inventoryRows.unshift(...copies);
        count = copies.length;
        addAudit(
          state,
          "Kiểm kho",
          0,
          "Tạo bảng ngày",
          `${snapshotDate} · sao chép ${count} dòng từ ${sourceDate}`,
        );
      });
      return NextResponse.json({ ok: true, count, sourceDate });
    }

    if (action === "deleteWorkbookRow") {
      const sheet = text(body.sheet);
      const rowId = amount(body.rowId);
      await mutateState((state) => {
        const remove = <T extends { id: number }>(rows: T[]) => {
          const index = rows.findIndex((row) => row.id === rowId);
          if (index < 0) throw new Error("Không tìm thấy dòng dữ liệu.");
          rows.splice(index, 1);
        };
        if (sheet === "shopee") {
          const row = state.shopeeRows.find((item) => item.id === rowId);
          if (row?.stockDeducted) adjustInventoryForShopeeRow(state, row, 1);
          remove(state.shopeeRows);
          refreshShopeeNetValues(state.shopeeRows);
        }
        else if (sheet === "spx") remove(state.spxRows);
        else if (sheet === "inventory") remove(state.inventoryRows);
        else if (sheet === "catalog") remove(state.catalogRows);
        else throw new Error("Bảng dữ liệu không hợp lệ.");
        const entityName =
          sheet === "shopee"
            ? `Đơn hàng · ${state.settings.orderChannels.find((option) => option.id === "shopee")?.name || "Shopee"}`
            : sheet === "spx"
              ? "Vận chuyển"
              : sheet === "inventory"
                ? "Kho hàng"
                : "Mã sản phẩm";
        addAudit(state, entityName, rowId, "Xóa dòng", sheet.toUpperCase());
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "importMonthlyWorkbookRows") {
      if (Array.isArray(body.rows) && body.rows.length > 2000)
        return jsonError("File vượt 2.000 dòng. Hãy chia file để nhập đầy đủ, không bị cắt dữ liệu.");
      const sheet = text(body.sheet);
      const month = monthFrom(body.editingMonth);
      const rows = Array.isArray(body.rows)
        ? (body.rows.slice(0, 2000) as Record<string, unknown>[])
        : [];
      if (!month || !["shopee", "spx"].includes(sheet) || !rows.length)
        return jsonError("Tệp không có dữ liệu hợp lệ để nhập.");
      let imported = 0;
      await mutateState((state) => {
        if (sheet === "shopee") {
          const parsedRows = rows.map((row) => shopeeRow(row, state.nextId++));
          const trackingDates = new Map(
            parsedRows
              .filter((row) => (row.orderCode || row.trackingCode) && row.orderDate)
              .map((row) => [row.orderCode || row.trackingCode, row.orderDate]),
          );
          for (const row of parsedRows)
            if (!row.orderDate)
              row.orderDate = trackingDates.get(row.orderCode || row.trackingCode) || "";
          const parsed = parsedRows.filter(
            (row) =>
              row.orderDate.startsWith(month) &&
              (row.trackingCode || row.productName),
          );
          if (!parsed.length)
            throw new Error(
              `Không tìm thấy đơn hàng thuộc tháng ${month.slice(5, 7)}/${month.slice(0, 4)}.`,
            );
          if (parsed.some((row) => !row.orderCode && !row.trackingCode))
            throw new Error("File cần có mã đơn hàng hoặc mã vận đơn cho mọi sản phẩm để tránh nhập trùng.");
          const incomingCodes = new Set(parsed.map((row) => row.orderCode).filter(Boolean));
          const incomingTracking = new Set(parsed.map((row) => row.trackingCode).filter(Boolean));
          const replacedRows = state.shopeeRows.filter(
            (row) =>
              row.orderDate.startsWith(month) &&
              ((row.orderCode && incomingCodes.has(row.orderCode)) ||
                (row.trackingCode && incomingTracking.has(row.trackingCode))),
          );
          for (const row of replacedRows)
            if (row.stockDeducted)
              adjustInventoryForShopeeRow(state, row, 1);
          state.shopeeRows = state.shopeeRows.filter((row) =>
            !row.orderDate.startsWith(month) || !(
              (row.orderCode && incomingCodes.has(row.orderCode)) ||
              (row.trackingCode && incomingTracking.has(row.trackingCode))
            ),
          );
          refreshShopeeNetValues(parsed);
          for (const row of parsed) adjustInventoryForShopeeRow(state, row, -1);
          state.shopeeRows.unshift(...parsed);
          imported = parsed.length;
        } else {
          const spxProvider =
            state.settings.shippingProviders.find(
              (option) => option.id === "spx",
            )?.name || "SPX";
          const parsed = rows
            .map((row) =>
              spxRow(
                { ...row, provider: text(row.provider) || spxProvider },
                state.nextId++,
              ),
            )
            .filter(
              (row) =>
                row.trackingCode &&
                (!row.createDate || row.createDate.startsWith(month)),
            );
          if (!parsed.length)
            throw new Error(
              `Không tìm thấy vận đơn SPX thuộc tháng ${month.slice(5, 7)}/${month.slice(0, 4)}.`,
            );
          const incomingCodes = new Set(parsed.map((row) => row.trackingCode));
          // Shipments created from manual orders and other carriers are not in
          // the SPX file, so replacing the month must not delete them.
          const orderCodeByTracking = new Map(
            state.spxRows
              .filter((row) => row.sourceOrderCode)
              .map((row) => [row.trackingCode, row.sourceOrderCode]),
          );
          for (const row of parsed)
            row.sourceOrderCode ||=
              orderCodeByTracking.get(row.trackingCode) || "";
          state.spxRows = state.spxRows.filter(
            (row) =>
              !incomingCodes.has(row.trackingCode) &&
              (Boolean(row.sourceOrderCode) ||
                row.provider !== spxProvider ||
                !row.createDate.startsWith(month)),
          );
          state.spxRows.unshift(...parsed);
          imported = parsed.length;
        }
        addAudit(
          state,
          sheet === "shopee" ? "Đơn hàng" : "Vận chuyển",
          0,
          "Nhập Excel",
          `${imported} dòng · ${month}`,
        );
      });
      return NextResponse.json({ ok: true, imported });
    }

    if (action === "saveTaxDeclaration") {
      const declaration = (body.declaration ?? {}) as Partial<TaxDeclaration>;
      const period = String(declaration.period || "");
      const revenue = Number(declaration.revenue);
      const shopeeRevenue = Number(declaration.shopeeRevenue);
      const facebookRevenue = Number(declaration.facebookRevenue);
      const storeRevenue = Number(declaration.storeRevenue);
      const vatRate = Number(declaration.vatRate);
      const pitRate = Number(declaration.pitRate);
      const vatAmount = Number(declaration.vatAmount);
      const pitAmount = Number(declaration.pitAmount);
      const status = String(declaration.status || "Bản nháp");
      const note = String(declaration.note || "").slice(0, 500);
      if (
        !/^\d{4}-Q[1-4]$/.test(period) ||
        [
          revenue,
          shopeeRevenue,
          facebookRevenue,
          storeRevenue,
          vatRate,
          pitRate,
          vatAmount,
          pitAmount,
        ].some((value) => !Number.isFinite(value) || value < 0)
      )
        return jsonError("Thông tin kỳ thuế chưa hợp lệ.");
      await mutateState((state) => {
        const existing = state.taxDeclarations.find(
          (item) => item.period === period,
        );
        const saved = {
          id: existing?.id ?? state.nextId++,
          period,
          revenue,
          shopeeRevenue,
          facebookRevenue,
          storeRevenue,
          vatRate,
          pitRate,
          vatAmount,
          pitAmount,
          status,
          note,
          createdAt: nowIso(),
        };
        if (existing) Object.assign(existing, saved);
        else state.taxDeclarations.unshift(saved);
        addAudit(
          state,
          "Thuế",
          saved.id,
          existing ? "Cập nhật bản nháp" : "Tạo bản nháp",
          `${period} · ${status}`,
        );
      });
      return NextResponse.json({ ok: true });
    }

    return jsonError("Thao tác không được hỗ trợ.");
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Không thể lưu dữ liệu.",
      409,
    );
  }
}
