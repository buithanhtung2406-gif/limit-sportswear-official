import test from "node:test";
import assert from "node:assert/strict";
import { mergeShipments } from "../lib/spx-import.ts";

const row = (trackingCode, extra = {}) => ({
  trackingCode, status: "Đang giao", province: "Hà Nội", recipient: "A",
  provider: "SPX", sourceOrderCode: "", orderValue: 100, failedDelivery: 0, ...extra,
});

test("vận đơn không có trong file được giữ nguyên", () => {
  const manual = row("DH01", { sourceOrderCode: "DH01" });
  const ghn = row("GHN1", { provider: "GHN" });
  const oldSpx = row("SPX0");
  const result = mergeShipments([manual, ghn, oldSpx], [row("SPX1")]);
  assert.deepEqual(result.map((r) => r.trackingCode), ["SPX1", "DH01", "GHN1", "SPX0"]);
  assert.equal(result[1], manual);
});

test("nhập lại cùng file không tạo dòng trùng", () => {
  const file = [row("SPX1"), row("SPX1", { orderValue: 50 }), row("SPX2")];
  const once = mergeShipments([], file);
  assert.equal(mergeShipments(once, file).length, 3);
});

test("đơn nhập tay trùng mã giữ liên kết và số tiền, chỉ cập nhật trạng thái", () => {
  const manual = row("spx1", { sourceOrderCode: "DH01", orderValue: 300 });
  const result = mergeShipments([manual], [
    row("SPX1", { status: "Đã giao", orderValue: 100, failedDelivery: 5 }),
    row("SPX1", { status: "Đã giao", orderValue: 200 }),
  ]);
  assert.equal(result.length, 1);
  assert.equal(result[0].sourceOrderCode, "DH01");
  assert.equal(result[0].orderValue, 300);
  assert.equal(result[0].status, "Đã giao");
  assert.equal(result[0].failedDelivery, 5);
});
