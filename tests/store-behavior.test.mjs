import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_COMBO_RULES, fullSetDefinition, productPriceKey } from "../lib/combo-rules.ts";
import { vietnamDateKey, vietnamDateTime, vietnamMonthKey } from "../lib/dates.ts";
import { loadStoreRoute, stockRow } from "./helpers/store-route.mjs";

const customSet = {
  sku: "S010",
  name: "SET nam",
  fullSetLabel: "Full set",
  components: [
    { name: "Áo", key: "ao", deductInFullSet: true, keywords: ["ao"] },
    { name: "Nón", key: "non", deductInFullSet: true, keywords: ["non"] },
  ],
};

async function baseState(overrides = {}) {
  const { emptyState } = await loadStoreRoute();
  const state = emptyState();
  state.settings.comboRules.push(customSet);
  return Object.assign(
    state,
    {
      nextId: 1000,
      catalogRows: [
        { id: 1, sku: "S010", name: "Full set", price: 500_000, costPrice: 0 },
        { id: 2, sku: "S010", name: "Áo", price: 300_000, costPrice: 0 },
        { id: 3, sku: "S010", name: "Nón", price: 200_000, costPrice: 0 },
      ],
      inventoryRows: [
        stockRow(10, "S010", "Áo", "Đen", { sizeM: 10 }),
        stockRow(11, "S010", "Nón", "Đen", { sizeM: 10 }),
      ],
    },
    overrides,
  );
}
const stock = (state, itemType, date = "2026-12-01") =>
  state.inventoryRows.find((row) => row.itemType === itemType && row.snapshotDate === date);
const order = (overrides = {}) => ({
  customerName: "Lan",
  phone: "0912345678",
  address: "Cầu Giấy, Hà Nội",
  salesChannel: "Tại cửa hàng",
  shippingProvider: "Viettel Post",
  sku: "S010",
  productName: "Full set",
  color: "Đen",
  size: "M",
  quantity: 1,
  orderDate: "2026-12-05",
  deliveryStatus: "Đang giao",
  paymentStatus: "Đã thanh toán",
  paymentMethod: "Chuyển khoản",
  shippingFee: 30_000,
  ...overrides,
});

test("dates follow Vietnam time before 7 AM", () => {
  const early = new Date("2026-12-31T18:30:00Z");
  assert.equal(vietnamDateTime(early), "2027-01-01T01:30");
  assert.equal(vietnamDateKey(early), "2027-01-01");
  assert.equal(vietnamMonthKey(early), "2027-01");
});

test("set rules read Vietnamese names with accents and custom sets", () => {
  const rules = [...DEFAULT_COMBO_RULES, customSet];
  assert.equal(productPriceKey("S010", "Nón", rules), "S010:non");
  assert.equal(productPriceKey("S010", "Áo đen", rules), "S010:ao");
  assert.deepEqual(fullSetDefinition("S010", "S010:full-set", rules), {
    keys: ["S010:ao", "S010:non"],
    label: "Áo và Nón",
  });
  assert.equal(fullSetDefinition("S010", "S010:ao", rules), null);
  assert.deepEqual(fullSetDefinition("S001", "S001:full-set", [customSet]).keys, ["S001:ao", "S001:chan-vay"]);
  assert.deepEqual(fullSetDefinition("S002", "S002:full-set").keys, ["S002:ao", "S002:quan"]);
});

test("receiving and undoing a custom full set updates every component", async () => {
  const route = await loadStoreRoute({ state: await baseState() });
  const saved = await route.post({
    action: "recordInventoryChange",
    entry: { eventType: "Nhập hàng", transactionDate: "2026-12-01", sku: "S010", itemType: "Full set", color: "Đen", size: "M", quantity: 4 },
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  assert.equal(stock(route.state(), "Áo").sizeM, 14);
  assert.equal(stock(route.state(), "Nón").sizeM, 14);

  const undone = await route.post({ action: "deleteInventoryChange", movementId: route.state().movements[0].id });
  assert.equal(undone.status, 200, JSON.stringify(undone.body));
  assert.equal(stock(route.state(), "Áo").sizeM, 10);
  assert.equal(stock(route.state(), "Nón").sizeM, 10);
});

test("order lifecycle keeps stock, income and shipment in step", async () => {
  const route = await loadStoreRoute({ state: await baseState() });
  assert.equal((await route.post({ action: "createOrder", order: order() })).status, 200);
  let state = route.state();
  const { id, code } = state.orders[0];
  assert.equal(state.orders[0].totalAmount, 530_000);
  assert.equal(state.cash[0].amount, 500_000);
  assert.equal(stock(state, "Nón").sizeM, 9);

  await route.post({ action: "updateManualOrder", orderId: id, order: order({ quantity: 3 }) });
  assert.equal(stock(route.state(), "Áo").sizeM, 7);

  await route.post({ action: "returnOrder", orderId: id, returnDate: "2026-12-06" });
  state = route.state();
  assert.equal(stock(state, "Áo").sizeM, 10);
  assert.equal(state.cash.find((row) => row.reference === code).amount, 0);

  await route.post({ action: "deleteOrderReturn", returnId: state.returns[0].id });
  assert.equal(stock(route.state(), "Áo").sizeM, 7);

  await route.post({ action: "deleteManualOrder", orderId: id });
  state = route.state();
  assert.equal(stock(state, "Áo").sizeM, 10);
  assert.equal(state.spxRows.length + state.cash.length + state.orders.length, 0);
});

test("SPX import keeps manual-order shipments and other carriers", async () => {
  const shipment = (id, provider, trackingCode, sourceOrderCode = "") => ({
    id, createDate: "2026-12-05T12:00", trackingCode, status: "", sku: "", color: "", size: "",
    province: "", recipient: "", provider, shippingNote: "", sourceOrderCode,
    orderValue: 1, codAmount: 0, failedDelivery: 0, shippingFee: 0, total: 1,
  });
  const route = await loadStoreRoute({
    state: await baseState({
      spxRows: [
        shipment(1, "SPX", "OLD-SPX"),
        shipment(2, "Viettel Post", "VTP-1"),
        shipment(3, "SPX", "SPX-ORDER", "LS261205-1"),
        shipment(4, "SPX", "LS261205-2", "LS261205-2"),
      ],
    }),
  });
  const result = await route.post({
    action: "importMonthlyWorkbookRows",
    sheet: "spx",
    editingMonth: "2026-12",
    rows: [
      { trackingCode: "SPX-ORDER", createDate: "2026-12-05T09:00", orderValue: 200_000 },
      { trackingCode: "NEW-SPX", createDate: "2026-12-06T09:00", orderValue: 100_000 },
    ],
  });
  assert.equal(result.status, 200, JSON.stringify(result.body));
  const rows = route.state().spxRows;
  assert.deepEqual(rows.map((row) => row.trackingCode).sort(), ["LS261205-2", "NEW-SPX", "SPX-ORDER", "VTP-1"]);
  assert.equal(rows.find((row) => row.trackingCode === "SPX-ORDER").sourceOrderCode, "LS261205-1");
});

test("deleting a Shopee row returns its stock", async () => {
  const route = await loadStoreRoute({ state: await baseState() });
  await route.post({
    action: "saveWorkbookRow",
    sheet: "shopee",
    row: { orderCode: "SP1", orderDate: "2026-12-05", sku: "S010", color: "Đen", size: "M", productName: "Áo", quantity: 2, orderValue: 600_000 },
  });
  const row = route.state().shopeeRows[0];
  assert.equal(row.stockDeducted, true);
  assert.equal(stock(route.state(), "Áo").sizeM, 8);
  await route.post({ action: "deleteWorkbookRow", sheet: "shopee", rowId: row.id });
  assert.equal(stock(route.state(), "Áo").sizeM, 10);
});

test("built-in sets refuse deletion while custom sets can be removed", async () => {
  const route = await loadStoreRoute({ state: await baseState() });
  const refused = await route.post({ action: "deleteComboRule", sku: "s001" });
  assert.equal(refused.status, 400);
  assert.match(refused.body.error, /set mặc định/);
  assert.equal((await route.post({ action: "deleteComboRule", sku: "S010" })).status, 200);
  assert.ok(!route.state().settings.comboRules.some((rule) => rule.sku === "S010"));
});

test("visitors can read the dashboard but not change accounting data", async () => {
  const route = await loadStoreRoute({ state: await baseState(), admin: false });
  assert.equal((await route.get("?view=dashboard&month=2026-12")).status, 200);
  assert.equal((await route.get("?view=migration-export")).status, 401);
  assert.equal((await route.post({ action: "createCash" })).status, 401);
});
