export type TelegramSettings = {
  enabled: boolean;
  botToken: string;
  chatId: string;
  notifyNewOrder: boolean;
  notifyLowStock: boolean;
  lowStockThreshold: number;
  notifyDailySummary: boolean;
};

export const DEFAULT_TELEGRAM_SETTINGS: TelegramSettings = {
  enabled: false,
  botToken: "",
  chatId: "",
  notifyNewOrder: true,
  notifyLowStock: true,
  lowStockThreshold: 5,
  notifyDailySummary: true,
};

export async function sendTelegramMessage(
  token: string,
  chatId: string,
  htmlText: string,
): Promise<{ ok: boolean; description?: string }> {
  if (!token || !chatId) {
    return { ok: false, description: "Chưa cấu hình Bot Token hoặc Chat ID" };
  }
  try {
    const url = `https://api.telegram.org/bot${token.trim()}/sendMessage`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId.trim(),
        text: htmlText,
        parse_mode: "HTML",
        disable_web_page_preview: true,
      }),
    });
    const data = (await res.json()) as { ok?: boolean; description?: string };
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        description: data.description || `Lỗi từ Telegram (HTTP ${res.status})`,
      };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      description:
        err instanceof Error
          ? err.message
          : "Không thể kết nối đến máy chủ Telegram",
    };
  }
}

export function formatNewOrderMessage(order: {
  code: string;
  customerName: string;
  phone?: string;
  address?: string;
  totalAmount: number;
  paymentStatus: string;
  salesChannel?: string;
  shippingProvider?: string;
  items?: Array<{
    productName: string;
    color?: string;
    size?: string;
    quantity: number;
    unitPrice: number;
  }>;
}): string {
  const moneyStr = order.totalAmount.toLocaleString("vi-VN") + " đ";
  let itemsList = "";
  if (order.items && order.items.length > 0) {
    itemsList = order.items
      .map(
        (it) =>
          `  • <b>${it.productName}</b> (${[it.color, it.size].filter(Boolean).join(" · ")}) x${it.quantity}`,
      )
      .join("\n");
  }

  const now = new Date();
  const timeStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")} - ${String(now.getDate()).padStart(2, "0")}/${String(now.getMonth() + 1).padStart(2, "0")}/${now.getFullYear()}`;

  return [
    `🛒 <b>ĐƠN HÀNG MỚI #${order.code}</b>`,
    `━━━━━━━━━━━━━━━━━━`,
    `👤 <b>Khách hàng:</b> ${order.customerName}${order.phone ? ` (${order.phone})` : ""}`,
    order.address ? `📍 <b>Địa chỉ:</b> ${order.address}` : "",
    itemsList ? `📦 <b>Sản phẩm:</b>\n${itemsList}` : "",
    `💵 <b>Tổng tiền:</b> <b>${moneyStr}</b> (${order.paymentStatus || "Chưa thanh toán"})`,
    `🚚 <b>Kênh bán:</b> ${order.salesChannel || "Tại cửa hàng"} · ${order.shippingProvider || "Mặc định"}`,
    `⏰ <i>${timeStr}</i>`,
  ]
    .filter(Boolean)
    .join("\n");
}

export function formatLowStockMessage(
  items: Array<{
    name: string;
    sku?: string;
    color?: string;
    size?: string;
    stock: number;
  }>,
): string {
  const list = items
    .map(
      (it) =>
        `  ⚠️ <b>${it.name}</b> ${it.sku ? `[${it.sku}]` : ""}${it.color || it.size ? ` (${[it.color, it.size].filter(Boolean).join(" · ")})` : ""}: còn <b>${it.stock}</b> chiếc`,
    )
    .join("\n");

  return [
    `⚠️ <b>CẢNH BÁO TỒN KHO THẤP</b>`,
    `━━━━━━━━━━━━━━━━━━`,
    `Phát hiện sản phẩm sắp hết hàng trong kho:`,
    list,
    `👉 <i>Vui lòng kiểm tra và lên kế hoạch nhập hàng / may xưởng bổ sung!</i>`,
  ].join("\n");
}

export function formatDailyReportMessage(params: {
  date: string;
  totalOrders: number;
  paidOrders: number;
  revenue: number;
  expenses: number;
  cashBalance: number;
}): string {
  const net = params.revenue - params.expenses;
  return [
    `📊 <b>BÁO CÁO TỔNG KẾT NGÀY (${params.date})</b>`,
    `━━━━━━━━━━━━━━━━━━`,
    `🛍️ <b>Số đơn trong ngày:</b> ${params.totalOrders} đơn (${params.paidOrders} đơn đã thu tiền)`,
    `💰 <b>Doanh thu bán hàng:</b> <b>${params.revenue.toLocaleString("vi-VN")} đ</b>`,
    `💸 <b>Chi phí phát sinh:</b> ${params.expenses.toLocaleString("vi-VN")} đ`,
    `📈 <b>Chênh lệch thu - chi:</b> ${net >= 0 ? "+" : ""}${net.toLocaleString("vi-VN")} đ`,
    `🏦 <b>Tồn quỹ tiền mặt:</b> <b>${params.cashBalance.toLocaleString("vi-VN")} đ</b>`,
    `━━━━━━━━━━━━━━━━━━`,
    `Limit Sportswear · Hệ thống quản trị bán hàng`,
  ].join("\n");
}

export function formatTestMessage(shopName = "Limit Sportswear"): string {
  const now = new Date();
  const timeStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")} - ${String(now.getDate()).padStart(2, "0")}/${String(now.getMonth() + 1).padStart(2, "0")}/${now.getFullYear()}`;

  return [
    `🎉 <b>KẾT NỐI TELEGRAM BOT THÀNH CÔNG!</b>`,
    `━━━━━━━━━━━━━━━━━━`,
    `Hệ thống bán hàng & kế toán <b>${shopName}</b> đã liên kết thành công với tài khoản Telegram này.`,
    `Từ bây giờ, bạn sẽ tự động nhận được:`,
    `  • 🛒 Thông báo khi có đơn hàng mới`,
    `  • ⚠️ Cảnh báo khi kho hàng sắp hết`,
    `  • 📊 Báo cáo doanh thu & dòng tiền hàng ngày`,
    `⏰ <i>${timeStr}</i>`,
  ].join("\n");
}
