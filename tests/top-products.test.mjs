import assert from "node:assert/strict";
import test from "node:test";
import { isTopProductsChart, rankTopProducts } from "../lib/top-products.ts";

const options = {
  sets: [
    {
      sku: "S001",
      name: "SET ba lỗ - chân váy",
      fullSetLabel: "Set ba lỗ chân váy",
      components: [{ name: "Ba lỗ", key: "ao" }, { name: "Chân váy", key: "chan-vay" }],
    },
  ],
  catalog: [{ sku: "K01", name: "Khăn" }],
  pieceKey: (sku, name) => `${sku}:${name === "Ba lỗ" ? "ao" : "full-set"}`,
};
const line = (orderKey, sku, quantity, extra = {}) => ({
  orderKey, sku, quantity, productName: "", color: "Đen", size: "M", ...extra,
});

test("ranks products by units sold and breaks them down by piece, color and size", () => {
  const result = rankTopProducts(
    [
      line("a", "k01", 2),
      line("a", "K01", 1, { color: "đen" }),
      line("b", "S001", 2, { productName: "Ba lỗ" }),
      line("c", "S001", 3, { color: "", size: "" }),
      line("d", " ", 4),
      line("e", "K01", 0),
    ],
    options,
  );
  assert.deepEqual(result, {
    products: [
      {
        sku: "S001", name: "SET ba lỗ - chân váy", quantity: 5, orders: 2,
        colorSizes: [
          { color: "Chưa ghi màu", size: "Chưa ghi size", quantity: 3 },
          { color: "Đen", size: "M", quantity: 2 },
        ],
        variants: [
          { label: "Set ba lỗ chân váy · Chưa ghi màu · Chưa ghi size", quantity: 3 },
          { label: "Ba lỗ · Đen · M", quantity: 2 },
        ],
      },
      { sku: "K01", name: "Khăn", quantity: 3, orders: 1, colorSizes: [{ color: "Đen", size: "M", quantity: 3 }], variants: [{ label: "Đen · M", quantity: 3 }] },
    ],
    missingSkuQuantity: 4,
  });
});

test("colour and size stay paired across sets and single pieces", () => {
  const { products } = rankTopProducts(
    [
      line("a", "S001", 2, { size: "L" }),
      line("b", "S001", 1, { size: "L", productName: "Ba lỗ" }),
      line("c", "S001", 4, { color: "Trắng", size: "S" }),
      line("d", "S001", 1, { size: "S" }),
    ],
    options,
  );
  assert.deepEqual(products[0].colorSizes, [
    { color: "Trắng", size: "S", quantity: 4 },
    { color: "Đen", size: "L", quantity: 3 },
    { color: "Đen", size: "S", quantity: 1 },
  ]);
  assert.equal(products[0].variants.length, 4);
});

test("ties go to the product with more orders and the list is capped", () => {
  const lines = [line("a", "A", 2), line("b", "B", 1), line("c", "B", 1), line("d", "C", 1)];
  const { products } = rankTopProducts(lines, { ...options, limit: 2 });
  assert.deepEqual(products.map((product) => product.sku), ["B", "A"]);
});

test("only known display types are accepted", () => {
  assert.ok(["cards", "table", "bar", "pie"].every(isTopProductsChart));
  assert.equal(isTopProductsChart("line"), false);
  assert.equal(isTopProductsChart(undefined), false);
});
