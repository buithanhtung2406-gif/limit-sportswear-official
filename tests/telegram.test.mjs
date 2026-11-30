import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_TELEGRAM_SETTINGS,
  formatDailyReportMessage,
  formatLowStockMessage,
  formatNewOrderMessage,
  formatTestMessage,
} from "../lib/telegram.ts";

test("DEFAULT_TELEGRAM_SETTINGS has sensible defaults", () => {
  assert.equal(DEFAULT_TELEGRAM_SETTINGS.enabled, false);
  assert.equal(DEFAULT_TELEGRAM_SETTINGS.notifyNewOrder, true);
  assert.equal(DEFAULT_TELEGRAM_SETTINGS.notifyLowStock, true);
  assert.equal(DEFAULT_TELEGRAM_SETTINGS.lowStockThreshold, 5);
  assert.equal(DEFAULT_TELEGRAM_SETTINGS.notifyDailySummary, true);
});

test("formatNewOrderMessage formats order details correctly", () => {
  const sampleOrder = {
    code: "LS261130-0012",
    customerName: "Nguyễn Văn A",
    phone: "0987654321",
    address: "Hà Nội",
    totalAmount: 350000,
    paymentStatus: "Đã thanh toán",
    salesChannel: "Facebook",
    shippingProvider: "GHTK",
    items: [
      {
        productName: "Full set S003",
        color: "Đen",
        size: "L",
        quantity: 1,
        unitPrice: 350000,
      },
    ],
  };

  const msg = formatNewOrderMessage(sampleOrder);
  assert.match(msg, /ĐƠN HÀNG MỚI #LS261130-0012/);
  assert.match(msg, /Nguyễn Văn A/);
  assert.match(msg, /0987654321/);
  assert.match(msg, /Full set S003/);
  assert.match(msg, /350\.000/);
  assert.match(msg, /Facebook/);
  assert.match(msg, /GHTK/);
});

test("formatLowStockMessage lists low stock items clearly", () => {
  const lowItems = [
    { name: "Áo S003", sku: "S003", color: "Đen", size: "L", stock: 2 },
    { name: "Quần S003", sku: "S003", color: "Xanh", size: "M", stock: 1 },
  ];

  const msg = formatLowStockMessage(lowItems);
  assert.match(msg, /CẢNH BÁO TỒN KHO THẤP/);
  assert.match(msg, /Áo S003/);
  assert.match(msg, /còn <b>2<\/b> chiếc/);
  assert.match(msg, /Quần S003/);
  assert.match(msg, /còn <b>1<\/b> chiếc/);
});

test("formatDailyReportMessage formats daily summary correctly", () => {
  const msg = formatDailyReportMessage({
    date: "30/11/2026",
    totalOrders: 15,
    paidOrders: 12,
    revenue: 5500000,
    expenses: 1200000,
    cashBalance: 25000000,
  });

  assert.match(msg, /BÁO CÁO TỔNG KẾT NGÀY \(30\/11\/2026\)/);
  assert.match(msg, /15 đơn/);
  assert.match(msg, /5\.500\.000/);
  assert.match(msg, /1\.200\.000/);
  assert.match(msg, /4\.300\.000/); // Net = 5.5m - 1.2m
  assert.match(msg, /25\.000\.000/);
});

test("formatTestMessage creates a welcoming test notification", () => {
  const msg = formatTestMessage("Limit Sportswear");
  assert.match(msg, /KẾT NỐI TELEGRAM BOT THÀNH CÔNG/);
  assert.match(msg, /Limit Sportswear/);
});
