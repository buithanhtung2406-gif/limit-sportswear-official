import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile(new URL("../app/api/store/route.ts", import.meta.url), "utf8");

// Slice the exact code from route.ts
const rulesStart = source.indexOf("const DEFAULT_COMBO_RULES: ComboRule[] = [");
const rulesEnd = source.indexOf("type StoreSettings", rulesStart);
const blockStart = source.indexOf("function catalogIdentityKey(");
const blockEnd = source.indexOf("function setManualOrderStock(");
const block =
  "const text = (v) => String(v ?? '').trim();\n" +
  source.slice(rulesStart, rulesEnd) +
  "\n" +
  source.slice(blockStart, blockEnd);

const transpiled = ts.transpileModule(block, {
  compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText;

const scope = {};
new Function("scope", `${transpiled}
  scope.DEFAULT_COMBO_RULES = DEFAULT_COMBO_RULES;
  scope.catalogIdentityKey = catalogIdentityKey;
  scope.productPriceKey = productPriceKey;
  scope.displaySize = displaySize;
  scope.inventorySizeKey = inventorySizeKey;
  scope.catalogPrice = catalogPrice;
  scope.adjustInventoryForOrder = adjustInventoryForOrder;
`)(scope);

const { DEFAULT_COMBO_RULES, productPriceKey, adjustInventoryForOrder } = scope;

const mockInitialState = () => ({
  inventoryRows: [
    {
      id: 1,
      snapshotDate: "2026-09-17",
      sku: "S003",
      itemType: "Áo",
      color: "Đen",
      sizeS: 5,
      sizeM: 10,
      sizeL: 5,
      freeSize: 0,
      oversize: 0,
      total: 20,
    },
    {
      id: 2,
      snapshotDate: "2026-09-17",
      sku: "S003",
      itemType: "Quần",
      color: "Đen",
      sizeS: 5,
      sizeM: 10,
      sizeL: 5,
      freeSize: 0,
      oversize: 0,
      total: 20,
    },
  ],
  catalogRows: [
    { id: 1, sku: "S003", name: "Full set", price: 350000, costPrice: 0 },
    { id: 2, sku: "S003", name: "Áo", price: 190000, costPrice: 0 },
    { id: 3, sku: "S003", name: "Quần", price: 180000, costPrice: 0 },
  ],
  products: [
    { id: 1, sku: "S003", name: "Full set", salePrice: 350000, stock: 20 },
  ],
});

test("productPriceKey correctly categorizes S003 full-set, ao, and quan", () => {
  assert.equal(productPriceKey("S003", "Full set"), "S003:full-set");
  assert.equal(productPriceKey("S003", "Set"), "S003:full-set");
  assert.equal(productPriceKey("S003", "S003 Full set"), "S003:full-set");
  assert.equal(productPriceKey("S003", ""), "S003:full-set");
  assert.equal(productPriceKey("S003", "Áo"), "S003:ao");
  assert.equal(productPriceKey("S003", "Áo S003"), "S003:ao");
  assert.equal(productPriceKey("S003", "Quần"), "S003:quan");
  assert.equal(productPriceKey("S003", "Quần S003"), "S003:quan");
});

test("Purchasing 1 Full set S003 deducts BOTH Áo and Quần from inventory", () => {
  const state = mockInitialState();
  adjustInventoryForOrder(state, {
    date: "2026-09-17",
    sku: "S003",
    productName: "Full set",
    color: "Đen",
    size: "M",
    quantityChange: -1, // Buy 1 set
  });

  const ao = state.inventoryRows.find((r) => r.itemType === "Áo");
  const quan = state.inventoryRows.find((r) => r.itemType === "Quần");

  assert.equal(ao.sizeM, 9, "Áo size M should be deducted from 10 to 9");
  assert.equal(ao.total, 19, "Áo total should be deducted from 20 to 19");
  assert.equal(quan.sizeM, 9, "Quần size M should be deducted from 10 to 9");
  assert.equal(quan.total, 19, "Quần total should be deducted from 20 to 19");
});

test("Purchasing lẻ Áo S003 deducts ONLY Áo, Quần remains unchanged", () => {
  const state = mockInitialState();
  adjustInventoryForOrder(state, {
    date: "2026-09-17",
    sku: "S003",
    productName: "Áo",
    color: "Đen",
    size: "M",
    quantityChange: -2, // Buy 2 Áo lẻ
  });

  const ao = state.inventoryRows.find((r) => r.itemType === "Áo");
  const quan = state.inventoryRows.find((r) => r.itemType === "Quần");

  assert.equal(ao.sizeM, 8, "Áo size M should be deducted from 10 to 8");
  assert.equal(ao.total, 18, "Áo total should be deducted from 20 to 18");
  assert.equal(quan.sizeM, 10, "Quần size M should NOT change");
  assert.equal(quan.total, 20, "Quần total should NOT change");
});

test("Purchasing lẻ Quần S003 deducts ONLY Quần, Áo remains unchanged", () => {
  const state = mockInitialState();
  adjustInventoryForOrder(state, {
    date: "2026-09-17",
    sku: "S003",
    productName: "Quần",
    color: "Đen",
    size: "L",
    quantityChange: -1, // Buy 1 Quần lẻ
  });

  const ao = state.inventoryRows.find((r) => r.itemType === "Áo");
  const quan = state.inventoryRows.find((r) => r.itemType === "Quần");

  assert.equal(quan.sizeL, 4, "Quần size L should be deducted from 5 to 4");
  assert.equal(quan.total, 19, "Quần total should be deducted from 20 to 19");
  assert.equal(ao.sizeL, 5, "Áo size L should NOT change");
  assert.equal(ao.total, 20, "Áo total should NOT change");
});

test("Throws error if Áo or Quần has insufficient stock for Full set S003", () => {
  const state = mockInitialState();
  // Quần only has 10, try to buy 11
  assert.throws(() => {
    adjustInventoryForOrder(state, {
      date: "2026-09-17",
      sku: "S003",
      productName: "Full set",
      color: "Đen",
      size: "M",
      quantityChange: -11,
    });
  }, /Full set S003 · Đen · M không còn đủ Áo và Quần/);
});

test("Canceling or returning an S003 Full set order restores BOTH Áo and Quần", () => {
  const state = mockInitialState();
  // First deduct 1 set
  adjustInventoryForOrder(state, {
    date: "2026-09-17",
    sku: "S003",
    productName: "Full set",
    color: "Đen",
    size: "M",
    quantityChange: -1,
  });
  assert.equal(state.inventoryRows.find((r) => r.itemType === "Áo").sizeM, 9);
  assert.equal(state.inventoryRows.find((r) => r.itemType === "Quần").sizeM, 9);

  // Return / cancel order (+1)
  adjustInventoryForOrder(state, {
    date: "2026-09-17",
    sku: "S003",
    productName: "Full set",
    color: "Đen",
    size: "M",
    quantityChange: 1,
  });
  assert.equal(state.inventoryRows.find((r) => r.itemType === "Áo").sizeM, 10);
  assert.equal(state.inventoryRows.find((r) => r.itemType === "Quần").sizeM, 10);
});

test("Dynamically added Combo Rule (e.g. S004) works directly without changing backend code", () => {
  const dynamicRules = [
    ...DEFAULT_COMBO_RULES,
    {
      sku: "S004",
      name: "SET tập luyện nam S004",
      fullSetLabel: "Full set",
      components: [
        { name: "Áo", key: "ao", deductInFullSet: true, keywords: ["ao"] },
        { name: "Quần", key: "quan", deductInFullSet: true, keywords: ["quan"] },
        { name: "Nón", key: "non", deductInFullSet: false, keywords: ["non"] },
      ],
    },
  ];

  // 1. productPriceKey with dynamicRules
  assert.equal(productPriceKey("S004", "Full set", dynamicRules), "S004:full-set");
  assert.equal(productPriceKey("S004", "Áo S004", dynamicRules), "S004:ao");
  assert.equal(productPriceKey("S004", "Quần", dynamicRules), "S004:quan");
  assert.equal(productPriceKey("S004", "Nón", dynamicRules), "S004:non");

  // 2. Inventory adjustment
  const state = {
    settings: { comboRules: dynamicRules },
    inventoryRows: [
      { id: 10, snapshotDate: "2026-09-17", sku: "S004", itemType: "Áo", color: "Xanh", sizeS: 0, sizeM: 10, sizeL: 0, freeSize: 0, oversize: 0, total: 10 },
      { id: 11, snapshotDate: "2026-09-17", sku: "S004", itemType: "Quần", color: "Xanh", sizeS: 0, sizeM: 10, sizeL: 0, freeSize: 0, oversize: 0, total: 10 },
      { id: 12, snapshotDate: "2026-09-17", sku: "S004", itemType: "Nón", color: "Xanh", sizeS: 0, sizeM: 10, sizeL: 0, freeSize: 0, oversize: 0, total: 10 },
    ],
  };

  // Buying 1 Full set S004 deducts Áo and Quần, but NOT Nón
  adjustInventoryForOrder(state, {
    date: "2026-09-17",
    sku: "S004",
    productName: "Full set",
    color: "Xanh",
    size: "M",
    quantityChange: -1,
  });
  assert.equal(state.inventoryRows.find((r) => r.itemType === "Áo").sizeM, 9);
  assert.equal(state.inventoryRows.find((r) => r.itemType === "Quần").sizeM, 9);
  assert.equal(state.inventoryRows.find((r) => r.itemType === "Nón").sizeM, 10);

  // Buying retail Áo deducts only Áo
  adjustInventoryForOrder(state, {
    date: "2026-09-17",
    sku: "S004",
    productName: "Áo",
    color: "Xanh",
    size: "M",
    quantityChange: -1,
  });
  assert.equal(state.inventoryRows.find((r) => r.itemType === "Áo").sizeM, 8);
  assert.equal(state.inventoryRows.find((r) => r.itemType === "Quần").sizeM, 9);
  assert.equal(state.inventoryRows.find((r) => r.itemType === "Nón").sizeM, 10);

  // Buying retail Nón deducts only Nón
  adjustInventoryForOrder(state, {
    date: "2026-09-17",
    sku: "S004",
    productName: "Nón",
    color: "Xanh",
    size: "M",
    quantityChange: -2,
  });
  assert.equal(state.inventoryRows.find((r) => r.itemType === "Áo").sizeM, 8);
  assert.equal(state.inventoryRows.find((r) => r.itemType === "Quần").sizeM, 9);
  assert.equal(state.inventoryRows.find((r) => r.itemType === "Nón").sizeM, 8);
});

