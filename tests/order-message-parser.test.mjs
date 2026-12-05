import test from "node:test";
import assert from "node:assert/strict";
import { parseOrderMessage } from "../lib/order-message-parser.ts";
import { formatOrderDraftPreviewMessage } from "../lib/telegram.ts";

const mockContext = {
  products: [
    { id: 1, sku: "S001", name: "SET ba lỗ - chân váy", color: "Đen", size: "S", salePrice: 320000, stock: 10 },
    { id: 2, sku: "S003", name: "SET (Áo · Quần)", color: "Đen", size: "L", salePrice: 350000, stock: 10 },
  ],
  inventoryRows: [
    { snapshotDate: "2026-12-01", sku: "S003", itemType: "Áo", color: "Đen", sizeS: 5, sizeM: 5, sizeL: 5, freeSize: 0, oversize: 0, total: 15 },
    { snapshotDate: "2026-12-01", sku: "S003", itemType: "Quần", color: "Đen", sizeS: 5, sizeM: 5, sizeL: 5, freeSize: 0, oversize: 0, total: 15 },
    { snapshotDate: "2026-12-01", sku: "S003", itemType: "Áo", color: "Trắng", sizeS: 5, sizeM: 5, sizeL: 5, freeSize: 0, oversize: 0, total: 15 },
    { snapshotDate: "2026-12-01", sku: "S001", itemType: "Chân váy", color: "Đen", sizeS: 5, sizeM: 5, sizeL: 5, freeSize: 0, oversize: 0, total: 15 },
  ],
  catalogRows: [
    { id: 1, sku: "S003", name: "Full set", price: 350000 },
    { id: 2, sku: "S003", name: "Áo", price: 190000 },
    { id: 3, sku: "S003", name: "Quần", price: 180000 },
    { id: 4, sku: "S001", name: "Chân váy", price: 170000 },
    { id: 5, sku: "S001", name: "Ba lỗ", price: 160000 },
    { id: 6, sku: "S001", name: "Full set", price: 320000 },
  ],
  comboRules: [
    {
      sku: "S001",
      name: "SET ba lỗ - chân váy",
      fullSetLabel: "Full set",
      components: [
        { name: "Ba lỗ", key: "ao", deductInFullSet: true, keywords: ["ba lo", "ao"] },
        { name: "Chân váy", key: "chan-vay", deductInFullSet: true, keywords: ["chan vay", "vay"] },
      ],
    },
    {
      sku: "S003",
      name: "SET (Áo · Quần)",
      fullSetLabel: "Full set",
      components: [
        { name: "Áo", key: "ao", deductInFullSet: true, keywords: ["ao"] },
        { name: "Quần", key: "quan", deductInFullSet: true, keywords: ["quan"] },
      ],
    },
  ],
  orderChannels: [
    { id: "shopee", name: "Shopee" },
    { id: "facebook", name: "Facebook" },
    { id: "store", name: "Tại cửa hàng" },
  ],
  shippingProviders: [
    { id: "spx", name: "SPX" },
    { id: "ghn", name: "Giao hàng nhanh" },
    { id: "viettel-post", name: "Viettel Post" },
    { id: "other", name: "Khác" },
  ],
  defaultChannel: "Facebook",
};

test("parseOrderMessage parses standard single-line Zalo message", () => {
  const draft = parseOrderMessage(
    "Chị Lan 0912345678 - 12 Cầu Giấy, Hà Nội - 1 full set S003 đen size L - ship 30k COD",
    mockContext,
  );

  assert.equal(draft.customerName, "Chị Lan");
  assert.equal(draft.phone, "0912345678");
  assert.equal(draft.address, "12 Cầu Giấy, Hà Nội");
  assert.equal(draft.shippingFee, 30000);
  assert.equal(draft.paymentMethod, "COD");
  assert.equal(draft.paymentStatus, "Chưa thanh toán");
  assert.equal(draft.items.length, 1);
  assert.equal(draft.items[0].sku, "S003");
  assert.equal(draft.items[0].productName, "Full set");
  assert.equal(draft.items[0].color, "Đen");
  assert.equal(draft.items[0].size, "L");
  assert.equal(draft.items[0].quantity, 1);
  assert.equal(draft.items[0].unitPrice, 350000);
  assert.equal(draft.totalAmount, 380000);
  assert.deepEqual(draft.missingFields, []);
});

test("parseOrderMessage parses multi-line message with multiple items and bank transfer", () => {
  const msg = `Tên: Anh Minh
SĐT: 0987.654.321
ĐC: 45 Lê Lợi, Q1, TP.HCM
2 áo S003 trắng size M
1 chân váy S001 đen size S
đã ck, ship GHN freeship`;

  const draft = parseOrderMessage(msg, mockContext);

  assert.equal(draft.customerName, "Anh Minh");
  assert.equal(draft.phone, "0987654321");
  assert.equal(draft.address, "45 Lê Lợi, Q1, TP.HCM");
  assert.equal(draft.shippingProvider, "Giao hàng nhanh");
  assert.equal(draft.shippingFee, 0);
  assert.equal(draft.paymentMethod, "Chuyển khoản");
  assert.equal(draft.paymentStatus, "Đã thanh toán");
  assert.equal(draft.items.length, 2);
  assert.deepEqual(
    {
      sku: draft.items[0].sku,
      name: draft.items[0].productName,
      color: draft.items[0].color,
      size: draft.items[0].size,
      qty: draft.items[0].quantity,
    },
    { sku: "S003", name: "Áo", color: "Trắng", size: "M", qty: 2 },
  );
  assert.deepEqual(
    {
      sku: draft.items[1].sku,
      name: draft.items[1].productName,
      color: draft.items[1].color,
      size: draft.items[1].size,
      qty: draft.items[1].quantity,
    },
    { sku: "S001", name: "Chân váy", color: "Đen", size: "S", qty: 1 },
  );
  assert.equal(draft.totalAmount, 2 * 190000 + 170000);
  assert.deepEqual(draft.missingFields, []);
});

test("parseOrderMessage flags missing fields clearly and supports reply completion", () => {
  const partial = parseOrderMessage("Chị Hoa - 1 set S003 đen", mockContext);
  assert.ok(partial.missingFields.some((f) => f.includes("Số điện thoại")));
  assert.ok(partial.missingFields.some((f) => f.includes("Địa chỉ")));
  assert.ok(partial.missingFields.some((f) => f.includes("Size")));

  const completed = parseOrderMessage(
    "Chị Hoa - 1 set S003 đen\n0901234567 - 15 Xuân Thủy, Cầu Giấy, Hà Nội - size M",
    mockContext,
  );
  assert.equal(completed.phone, "0901234567");
  assert.equal(completed.items[0].size, "M");
  assert.deepEqual(completed.missingFields, []);

  const preview = formatOrderDraftPreviewMessage(completed);
  assert.match(preview, /XÁC NHẬN ĐƠN TỪ TIN NHẮN/);
  assert.match(preview, /Chị Hoa/);
  assert.match(preview, /350\.000/);
});

test("parseOrderMessage handles unstructured single-line without dashes", () => {
  const draft = parseOrderMessage(
    "Chị Lan 0912345678 12 Cầu Giấy, Hà Nội lấy 1 bộ S003 đen size L 30k ship",
    mockContext,
  );

  assert.equal(draft.customerName, "Chị Lan");
  assert.equal(draft.phone, "0912345678");
  assert.equal(draft.address, "12 Cầu Giấy, Hà Nội");
  assert.equal(draft.shippingFee, 30000);
  assert.equal(draft.items.length, 1);
  assert.equal(draft.items[0].sku, "S003");
  assert.equal(draft.items[0].color, "Đen");
  assert.equal(draft.items[0].size, "L");
  assert.deepEqual(draft.missingFields, []);
});

test("parseOrderMessage avoids false-positive color/size from Vietnamese district names", () => {
  const draft = parseOrderMessage(
    "Anh Hùng 0912345678 - 15 Hồng Bàng, Hải Phòng - 1 áo S003 trắng M",
    mockContext,
  );

  assert.equal(draft.customerName, "Anh Hùng");
  assert.equal(draft.address, "15 Hồng Bàng, Hải Phòng");
  assert.equal(draft.items.length, 1);
  assert.equal(draft.items[0].color, "Trắng");
  assert.equal(draft.items[0].size, "M");
  assert.deepEqual(draft.missingFields, []);
});

test("parseOrderMessage inherits SKU across shorthand items and preserves comma-separated address", () => {
  const draft = parseOrderMessage(
    "Chị Mai, 0988111222, 22 Lê Lợi, Q1, HCM, 1 bộ S003 đen L + 1 áo trắng M - đã ck",
    mockContext,
  );

  assert.equal(draft.customerName, "Chị Mai");
  assert.equal(draft.phone, "0988111222");
  assert.equal(draft.address, "22 Lê Lợi, Q1, HCM");
  assert.equal(draft.paymentMethod, "Chuyển khoản");
  assert.equal(draft.paymentStatus, "Đã thanh toán");
  assert.equal(draft.items.length, 2);
  assert.equal(draft.items[0].sku, "S003");
  assert.equal(draft.items[0].productName, "Full set");
  assert.equal(draft.items[1].sku, "S003");
  assert.equal(draft.items[1].productName, "Áo");
  assert.equal(draft.items[1].color, "Trắng");
  assert.equal(draft.items[1].size, "M");
  assert.deepEqual(draft.missingFields, []);
});

test("parseOrderMessage selects exact SKU by default and switches to no-pad variant only when noted", () => {
  const contextWithNoPad = {
    ...mockContext,
    products: [
      ...mockContext.products,
      { id: 3, sku: "S001KM", name: "SET ba lỗ - chân váy (Không mút)", color: "Đen", size: "M", salePrice: 310000, stock: 10 },
    ],
    catalogRows: [
      ...mockContext.catalogRows,
      { id: 5, sku: "S001", name: "Full set", price: 320000 },
      { id: 6, sku: "S001", name: "Ba lỗ", price: 160000 },
      { id: 7, sku: "S001KM", name: "Full set", price: 310000 },
      { id: 8, sku: "S001KM", name: "Ba lỗ", price: 150000 },
      { id: 9, sku: "S001KM", name: "Chân váy", price: 170000 },
    ],
    comboRules: [
      ...mockContext.comboRules,
      {
        sku: "S001KM",
        name: "SET ba lỗ - chân váy không mút",
        fullSetLabel: "Full set",
        components: [
          { name: "Ba lỗ", key: "ao", deductInFullSet: true, keywords: ["ba lo", "ao"] },
          { name: "Chân váy", key: "chan-vay", deductInFullSet: true, keywords: ["chan vay", "vay"] },
        ],
      },
    ],
  };

  // Default (no note) -> S001
  const normal = parseOrderMessage(
    "Chị Lan 0912345678 - 12 Cầu Giấy, Hà Nội - S001 đen size M",
    contextWithNoPad,
  );
  assert.equal(normal.items[0].sku, "S001");
  assert.equal(normal.items[0].productName, "Full set");
  assert.equal(normal.items[0].unitPrice, 320000);

  // With "không mút" note -> S001KM
  const noPad = parseOrderMessage(
    "Chị Lan 0912345678 - 12 Cầu Giấy, Hà Nội - S001 không mút đen size M",
    contextWithNoPad,
  );
  assert.equal(noPad.items[0].sku, "S001KM");
  assert.equal(noPad.items[0].unitPrice, 310000);

  // Without dedicated variant SKU in store -> keeps S001 and preserves "Không mút" note
  const noVariant = parseOrderMessage(
    "Chị Lan 0912345678 - 12 Cầu Giấy, Hà Nội - S003 ko mút đen size M",
    contextWithNoPad,
  );
  assert.equal(noVariant.items[0].sku, "S003");
  assert.match(noVariant.shippingNote, /Không mút/);
});

test("parseOrderMessage splits mixed-size components like 'áo S váy M' into separate retail items", () => {
  const draft1 = parseOrderMessage(
    "Chị Hoa 0912345678 - 15 Xuân Thủy, Cầu Giấy, Hà Nội - S001 đen áo S váy M",
    mockContext,
  );
  assert.equal(draft1.items.length, 2);
  assert.equal(draft1.items[0].sku, "S001");
  assert.equal(draft1.items[0].productName, "Ba lỗ");
  assert.equal(draft1.items[0].color, "Đen");
  assert.equal(draft1.items[0].size, "S");
  assert.equal(draft1.items[1].sku, "S001");
  assert.equal(draft1.items[1].productName, "Chân váy");
  assert.equal(draft1.items[1].color, "Đen");
  assert.equal(draft1.items[1].size, "M");
  assert.deepEqual(draft1.missingFields, []);

  // Comma-header style: "S001 đen, áo S, váy M"
  const draft2 = parseOrderMessage(
    "Chị Hoa 0912345678 - 15 Xuân Thủy, Cầu Giấy, Hà Nội - S001 đen, áo S, váy M",
    mockContext,
  );
  assert.equal(draft2.items.length, 2);
  assert.equal(draft2.items[0].sku, "S001");
  assert.equal(draft2.items[0].productName, "Ba lỗ");
  assert.equal(draft2.items[0].color, "Đen");
  assert.equal(draft2.items[0].size, "S");
  assert.equal(draft2.items[1].sku, "S001");
  assert.equal(draft2.items[1].productName, "Chân váy");
  assert.equal(draft2.items[1].color, "Đen");
  assert.equal(draft2.items[1].size, "M");
  assert.deepEqual(draft2.missingFields, []);
});

test("parseOrderMessage enforces strict price-by-name matching and reports explicit errors when mismatched", () => {
  const ctxMultiName = {
    ...mockContext,
    catalogRows: [
      ...mockContext.catalogRows,
      { id: 10, sku: "A01", name: "Áo tay ngắn", price: 180000 },
      { id: 11, sku: "A01", name: "Áo tay dài", price: 220000 },
    ],
  };

  // Exact name match picks exact price
  const ok = parseOrderMessage(
    "Chị Lan 0912345678 - 12 Cầu Giấy, Hà Nội - A01 áo tay dài đen M",
    ctxMultiName,
  );
  assert.equal(ok.items[0].productName, "Áo tay dài");
  assert.equal(ok.items[0].unitPrice, 220000);
  assert.equal(ok.items[0].priceMatched, true);
  assert.deepEqual(ok.missingFields, []);

  // Ambiguous / mismatched name for multi-product SKU MUST report error instead of guessing
  const mismatch = parseOrderMessage(
    "Chị Lan 0912345678 - 12 Cầu Giấy, Hà Nội - A01 đen M",
    ctxMultiName,
  );
  assert.equal(mismatch.items[0].priceMatched, false);
  assert.equal(mismatch.items[0].unitPrice, 0);
  assert.ok(mismatch.missingFields.some((f) => f.includes("Không khớp giá")));

  // Missing retail price (when SKU only has Full set in catalogRows) MUST report error instead of charging Full set price
  const onlySetCtx = {
    ...mockContext,
    catalogRows: [{ id: 20, sku: "S009", name: "Full set", price: 400000 }],
    comboRules: [
      {
        sku: "S009",
        name: "SET S009",
        fullSetLabel: "Full set",
        components: [
          { name: "Áo", key: "ao", deductInFullSet: true, keywords: ["ao"] },
          { name: "Quần", key: "quan", deductInFullSet: true, keywords: ["quan"] },
        ],
      },
    ],
  };
  const missingRetail = parseOrderMessage(
    "Chị Lan 0912345678 - 12 Cầu Giấy, Hà Nội - S009 đen áo S quần M",
    onlySetCtx,
  );
  assert.equal(missingRetail.items[0].priceMatched, false);
  assert.equal(missingRetail.items[0].unitPrice, 0);
  assert.ok(missingRetail.missingFields.some((f) => f.includes("Không tìm thấy giá riêng")));
});

test("parseOrderMessage resolves bare S001 to 'Set ba lỗ chân váy' and bare S002 to 'Full set'", () => {
  const realCatalogCtx = {
    ...mockContext,
    catalogRows: [
      { id: 1, sku: "S001", name: "Set ba lỗ chân váy", price: 320000 },
      { id: 2, sku: "S001", name: "Ba lỗ", price: 160000 },
      { id: 3, sku: "S001", name: "Chân váy", price: 170000 },
      { id: 4, sku: "S002", name: "Full set", price: 380000 },
      { id: 5, sku: "S002", name: "Áo", price: 200000 },
      { id: 6, sku: "S002", name: "Quần", price: 200000 },
      { id: 7, sku: "S002", name: "Bra", price: 150000 },
    ],
    comboRules: [
      {
        sku: "S001",
        name: "SET ba lỗ - chân váy",
        fullSetLabel: "Set ba lỗ chân váy",
        components: [
          { name: "Ba lỗ", key: "ao", deductInFullSet: true, keywords: ["ba lo", "ao"] },
          { name: "Chân váy", key: "chan-vay", deductInFullSet: true, keywords: ["chan vay", "vay"] },
        ],
      },
      {
        sku: "S002",
        name: "SET yoga (Áo · Quần · Bra)",
        fullSetLabel: "Full set",
        components: [
          { name: "Áo", key: "ao", deductInFullSet: true, keywords: ["ao"] },
          { name: "Quần", key: "quan", deductInFullSet: true, keywords: ["quan"] },
          { name: "Bra", key: "bra", deductInFullSet: false, keywords: ["bra"] },
        ],
      },
    ],
  };

  // Bare S001 (even if legacy combo rule has "Full set") -> resolves to "Set ba lỗ chân váy"
  const s001Draft = parseOrderMessage(
    "Chị Lan 0912.345.678 - 12 Cầu Giấy, Hà Nội - S001 đen M",
    realCatalogCtx,
  );
  assert.equal(s001Draft.items[0].sku, "S001");
  assert.equal(s001Draft.items[0].productName, "Set ba lỗ chân váy");
  assert.equal(s001Draft.items[0].unitPrice, 320000);
  assert.equal(s001Draft.items[0].priceMatched, true);
  assert.deepEqual(s001Draft.missingFields, []);

  // Bare S002 -> resolves to "Full set"
  const s002Draft = parseOrderMessage(
    "Chị Mai 0988111222 - 22 Lê Lợi, Q1, HCM - S002 đen L",
    realCatalogCtx,
  );
  assert.equal(s002Draft.items[0].sku, "S002");
  assert.equal(s002Draft.items[0].productName, "Full set");
  assert.equal(s002Draft.items[0].unitPrice, 380000);
  assert.equal(s002Draft.items[0].priceMatched, true);
  assert.deepEqual(s002Draft.missingFields, []);
});




