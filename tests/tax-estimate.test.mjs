import assert from "node:assert/strict";
import test from "node:test";
import { estimateQuarterTax, quarterDeadline } from "../lib/tax-estimate.ts";

test("hạn kê khai là ngày cuối của tháng đầu quý kế tiếp", () => {
  const text = (quarter) => { const d = quarterDeadline(2026, quarter); return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`; };
  assert.deepEqual([1, 2, 3, 4].map(text), ["30/4/2026", "31/7/2026", "31/10/2026", "31/1/2027"]);
});

test("đúng 1 tỷ thì chưa phải nộp thuế", () => {
  const result = estimateQuarterTax({ year: 2026, revenueBefore: 700e6, revenue: 300e6, annualRevenue: 1e9 });
  assert.deepEqual([result.taxable, result.vatAmount, result.pitAmount], [false, 0, 0]);
});

test("thuế TNCN các quý cộng lại bằng 0,5% phần vượt 1 tỷ", () => {
  const quarters = [500e6, 400e6, 500e6, 400e6];
  let before = 0, pit = 0, vat = 0;
  for (const revenue of quarters) {
    const result = estimateQuarterTax({ year: 2026, revenueBefore: before, revenue, annualRevenue: 1.8e9 });
    pit += result.pitAmount; vat += result.vatAmount; before += revenue;
  }
  assert.equal(pit, 4_000_000);
  assert.equal(vat, 18_000_000);
});
