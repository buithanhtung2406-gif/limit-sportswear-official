import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";

test("numberToVietnameseWords algorithm converts monetary numbers correctly", () => {
  const src = fs.readFileSync("components/cash-book-printer.tsx", "utf8");
  const funcStart = src.indexOf("export function numberToVietnameseWords(");
  const funcEnd = src.indexOf("function formatVND(", funcStart);
  let funcCode = src.slice(funcStart, funcEnd)
    .replace("export function numberToVietnameseWords(n: number): string", "function numberToVietnameseWords(n)")
    .replace("(triple: number, showZeroHundred: boolean): string", "(triple, showZeroHundred)")
    .replace("const triples: number[] =", "const triples =");

  const convert = new Function(`${funcCode}; return numberToVietnameseWords;`)();

  assert.equal(convert(0), "Không đồng");
  assert.equal(convert(1000), "Một nghìn đồng chẵn.");
  assert.equal(convert(15000), "Mười lăm nghìn đồng chẵn.");
  assert.equal(convert(21000), "Hai mươi mốt nghìn đồng chẵn.");
  assert.equal(convert(105000), "Một trăm lẻ năm nghìn đồng chẵn.");
  assert.equal(convert(500000), "Năm trăm nghìn đồng chẵn.");
  assert.equal(convert(1500000), "Một triệu năm trăm nghìn đồng chẵn.");
  assert.equal(convert(102500000), "Một trăm lẻ hai triệu năm trăm nghìn đồng chẵn.");
  assert.equal(convert(1500000000), "Một tỷ năm trăm triệu đồng chẵn.");
});

test("cashBookEntryAmount excludes customer shipping fee from tax & income book entries", () => {
  const src = fs.readFileSync("components/cash-book-printer.tsx", "utf8");
  const start = src.indexOf("export function cashBookEntryAmount(");
  const end = src.indexOf("export type CashBookPrinterDialogProps", start);
  const js = ts.transpileModule(src.slice(start, end), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;

  const mod = { exports: {} };
  new Function("exports", "module", js)(mod.exports, mod);
  const calc = mod.exports.cashBookEntryAmount;
  const orders = [
    { id: 1, code: "LS01", totalAmount: 350000, shippingFee: 30000, paymentStatus: "Đã thanh toán", returned: 0 },
    { id: 2, code: "LS02", totalAmount: 430000, shippingFee: 30000, paymentStatus: "Đã nhận", returned: 0 },
    { id: 3, code: "LS03", totalAmount: 350000, shippingFee: 30000, paymentStatus: "Đã thanh toán", returned: 1 },
  ];

  // Auto income from paid order excludes shippingFee
  assert.equal(
    calc({ id: 10, type: "Thu", category: "Tiền bán hàng", amount: 350000, partner: "A", reference: "LS01", note: "Tự động từ đơn hàng", transactionDate: "2026-12-19" }, orders, true),
    320000,
  );
  // "Đã nhận" order also resolves cleanly without shippingFee
  assert.equal(
    calc({ id: 11, type: "Thu", category: "Tiền bán hàng", amount: 430000, partner: "B", reference: "LS02", note: "Tự động từ đơn hàng", transactionDate: "2026-12-19" }, orders, true),
    400000,
  );
  // Manual cash entry referencing an order with totalAmount (including shipping) strips shippingFee
  assert.equal(
    calc({ id: 12, type: "Thu", category: "Tiền bán hàng", amount: 350000, partner: "A", reference: "LS01", note: "Khách CK đủ đơn", transactionDate: "2026-12-19" }, orders, true),
    320000,
  );
  // Returned automatic order yields 0
  assert.equal(
    calc({ id: 13, type: "Thu", category: "Tiền bán hàng", amount: 350000, partner: "C", reference: "LS03", note: "Tự động từ đơn hàng", transactionDate: "2026-12-19" }, orders, true),
    0,
  );
  // Standalone shipping-fee cash entry is excluded from tax book (S2-HKD)
  assert.equal(
    calc({ id: 14, type: "Thu", category: "Phí ship", amount: 30000, partner: "A", reference: "", note: "Thu hộ ship khách trả", transactionDate: "2026-12-19" }, orders, true),
    0,
  );
});
