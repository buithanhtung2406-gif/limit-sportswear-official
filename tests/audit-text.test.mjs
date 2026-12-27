import assert from "node:assert/strict";
import test from "node:test";
import { auditText } from "../lib/audit-text.ts";

test("cài đặt dashboard được ghi thành câu đọc được", () => {
  assert.equal(auditText("Dashboard", '{"defaultPeriod":"month","revenueChart":"line","topProductsChart":"cards"}'), "Kỳ xem: tháng · Doanh thu: đường · Mẫu bán chạy: thẻ");
});

test("nội dung khác được giữ nguyên", () => {
  assert.equal(auditText("Đơn hàng", "LS1 · 2 sản phẩm"), "LS1 · 2 sản phẩm");
  assert.equal(auditText("Dashboard", "Đổi tay"), "Đổi tay");
});
