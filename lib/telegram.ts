import type { ParsedOrderDraft } from "./order-message-parser";

export type TelegramSettings = {
  enabled: boolean;
  botToken: string;
  chatId: string;
  notifyNewOrder: boolean;
  notifyLowStock: boolean;
  lowStockThreshold: number;
  notifyDailySummary: boolean;
  webhookSecret?: string;
  webhookUrl?: string;
};

export type TelegramInlineButton = {
  text: string;
  callback_data: string;
};

export type TelegramPendingOrder = {
  id: string;
  chatId: string;
  botMessageId?: number;
  rawText: string;
  draft: ParsedOrderDraft;
  createdAt: string;
};

export const DEFAULT_TELEGRAM_SETTINGS: TelegramSettings = {
  enabled: false,
  botToken: "",
  chatId: "",
  notifyNewOrder: true,
  notifyLowStock: true,
  lowStockThreshold: 5,
  notifyDailySummary: true,
  webhookSecret: "",
  webhookUrl: "",
};

function escapeHtml(value: string): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

async function callTelegramApi<T = unknown>(
  token: string,
  method: string,
  payload?: Record<string, unknown>,
): Promise<{ ok: boolean; result?: T; description?: string }> {
  if (!token) {
    return { ok: false, description: "Chưa cấu hình Bot Token" };
  }
  try {
    const url = `https://api.telegram.org/bot${token.trim()}/${method}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload ? JSON.stringify(payload) : undefined,
    });
    const data = (await res.json()) as {
      ok?: boolean;
      result?: T;
      description?: string;
    };
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        description: data.description || `Lỗi từ Telegram (HTTP ${res.status})`,
      };
    }
    return { ok: true, result: data.result };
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

export async function sendTelegramMessage(
  token: string,
  chatId: string,
  htmlText: string,
): Promise<{ ok: boolean; messageId?: number; description?: string }> {
  if (!token || !chatId) {
    return { ok: false, description: "Chưa cấu hình Bot Token hoặc Chat ID" };
  }
  const res = await callTelegramApi<{ message_id?: number }>(token, "sendMessage", {
    chat_id: chatId.trim(),
    text: htmlText,
    parse_mode: "HTML",
    disable_web_page_preview: true,
  });
  return { ok: res.ok, messageId: res.result?.message_id, description: res.description };
}

export async function sendTelegramMessageWithButtons(
  token: string,
  chatId: string,
  htmlText: string,
  buttons: TelegramInlineButton[][],
): Promise<{ ok: boolean; messageId?: number; description?: string }> {
  if (!token || !chatId) {
    return { ok: false, description: "Chưa cấu hình Bot Token hoặc Chat ID" };
  }
  const res = await callTelegramApi<{ message_id?: number }>(token, "sendMessage", {
    chat_id: chatId.trim(),
    text: htmlText,
    parse_mode: "HTML",
    disable_web_page_preview: true,
    reply_markup: buttons.length ? { inline_keyboard: buttons } : undefined,
  });
  return { ok: res.ok, messageId: res.result?.message_id, description: res.description };
}

export async function editTelegramMessage(
  token: string,
  chatId: string,
  messageId: number,
  htmlText: string,
  buttons?: TelegramInlineButton[][],
): Promise<{ ok: boolean; description?: string }> {
  return callTelegramApi(token, "editMessageText", {
    chat_id: chatId.trim(),
    message_id: messageId,
    text: htmlText,
    parse_mode: "HTML",
    disable_web_page_preview: true,
    reply_markup: buttons ? { inline_keyboard: buttons } : { inline_keyboard: [] },
  });
}

export async function answerTelegramCallback(
  token: string,
  callbackQueryId: string,
  text?: string,
): Promise<{ ok: boolean; description?: string }> {
  return callTelegramApi(token, "answerCallbackQuery", {
    callback_query_id: callbackQueryId,
    text: text || undefined,
  });
}

export async function setTelegramWebhook(
  token: string,
  webhookUrl: string,
  secretToken: string,
): Promise<{ ok: boolean; description?: string }> {
  return callTelegramApi(token, "setWebhook", {
    url: webhookUrl,
    secret_token: secretToken,
    allowed_updates: ["message", "callback_query"],
  });
}

export async function getTelegramWebhookInfo(token: string): Promise<{
  ok: boolean;
  result?: { url?: string; pending_update_count?: number; last_error_message?: string };
  description?: string;
}> {
  return callTelegramApi(token, "getWebhookInfo");
}

export function formatOrderDraftPreviewMessage(draft: ParsedOrderDraft): string {
  const itemsText = draft.items.length
    ? draft.items
        .map((it, idx) => {
          const priceDisplay = it.priceMatched
            ? `${(it.unitPrice * it.quantity).toLocaleString("vi-VN")} đ`
            : "❌ Lỗi khớp giá theo tên";
          const details = [
            it.color || "❓Thiếu màu",
            it.size || "❓Thiếu size",
            `SL ${it.quantity}`,
          ].join(" · ");
          return `  ${idx + 1}. <b>${escapeHtml(it.sku || "❓Thiếu mã")} · ${escapeHtml(it.productName || "Chưa rõ")}</b> (${escapeHtml(details)}) = <b>${escapeHtml(priceDisplay)}</b>`;
        })
        .join("\n")
    : "  <i>❓ Chưa nhận diện được sản phẩm nào</i>";

  const missingBlock = draft.missingFields.length
    ? `\n\n⚠️ <b>Còn thiếu / cần bổ sung:</b>\n${draft.missingFields
        .map((m) => `  • ${escapeHtml(m)}`)
        .join("\n")}\n👉 <i>Hãy bấm <b>Reply (Trả lời)</b> tin nhắn này để gửi phần còn thiếu (VD: <code>size L, 0912345678, Cầu Giấy HN</code>) hoặc sửa trực tiếp trên web.</i>`
    : `\n\n✅ <i>Đã đủ thông tin! Bấm nút bên dưới để lưu đơn và trừ kho ngay.</i>`;

  return [
    `📝 <b>XÁC NHẬN ĐƠN TỪ TIN NHẮN</b>`,
    `━━━━━━━━━━━━━━━━━━`,
    `👤 <b>Khách hàng:</b> ${escapeHtml(draft.customerName)}`,
    `📞 <b>SĐT:</b> ${draft.phone ? escapeHtml(draft.phone) : "❓ <i>Chưa có SĐT</i>"}`,
    `📍 <b>Địa chỉ:</b> ${draft.address ? escapeHtml(draft.address) : "❓ <i>Chưa có địa chỉ</i>"}`,
    `📦 <b>Sản phẩm:</b>\n${itemsText}`,
    `🚚 <b>Vận chuyển:</b> ${escapeHtml(draft.shippingProvider)} · Ship: ${draft.shippingFee.toLocaleString("vi-VN")} đ${draft.shippingNote ? ` (${escapeHtml(draft.shippingNote)})` : ""}`,
    `💳 <b>Thanh toán:</b> ${escapeHtml(draft.paymentMethod)} · <b>${escapeHtml(draft.paymentStatus)}</b>`,
    `💵 <b>Tổng cộng:</b> <b>${draft.totalAmount.toLocaleString("vi-VN")} đ</b>`,
    missingBlock,
  ].join("\n");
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
          `  • <b>${escapeHtml(it.productName)}</b> (${escapeHtml([it.color, it.size].filter(Boolean).join(" · "))}) x${it.quantity}`,
      )
      .join("\n");
  }

  const now = new Date();
  const timeStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")} - ${String(now.getDate()).padStart(2, "0")}/${String(now.getMonth() + 1).padStart(2, "0")}/${now.getFullYear()}`;

  return [
    `🛒 <b>ĐƠN HÀNG MỚI #${escapeHtml(order.code)}</b>`,
    `━━━━━━━━━━━━━━━━━━`,
    `👤 <b>Khách hàng:</b> ${escapeHtml(order.customerName)}${order.phone ? ` (${escapeHtml(order.phone)})` : ""}`,
    order.address ? `📍 <b>Địa chỉ:</b> ${escapeHtml(order.address)}` : "",
    itemsList ? `📦 <b>Sản phẩm:</b>\n${itemsList}` : "",
    `💵 <b>Tổng tiền:</b> <b>${moneyStr}</b> (${escapeHtml(order.paymentStatus || "Chưa thanh toán")})`,
    `🚚 <b>Kênh bán:</b> ${escapeHtml(order.salesChannel || "Tại cửa hàng")} · ${escapeHtml(order.shippingProvider || "Mặc định")}`,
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
        `  ⚠️ <b>${escapeHtml(it.name)}</b> ${it.sku ? `[${escapeHtml(it.sku)}]` : ""}${it.color || it.size ? ` (${escapeHtml([it.color, it.size].filter(Boolean).join(" · "))})` : ""}: còn <b>${it.stock}</b> chiếc`,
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
    `📊 <b>BÁO CÁO TỔNG KẾT NGÀY (${escapeHtml(params.date)})</b>`,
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
    `Hệ thống bán hàng & kế toán <b>${escapeHtml(shopName)}</b> đã liên kết thành công với tài khoản Telegram này.`,
    `Từ bây giờ, bạn có thể:`,
    `  • 🛒 Nhận thông báo khi có đơn hàng mới`,
    `  • ⚠️ Nhận cảnh báo khi kho hàng sắp hết`,
    `  • 📊 Xem báo cáo doanh thu (/baocao)`,
    `  • 📝 Dán tin nhắn Zalo vào đây để Bot tự bóc tách và lên đơn`,
    `⏰ <i>${timeStr}</i>`,
  ].join("\n");
}
