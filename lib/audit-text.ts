const charts: Record<string, string> = { line: "đường", bar: "cột", area: "miền", pie: "tròn", cards: "thẻ", table: "bảng", month: "tháng", week: "tuần" };
const fields: [string, string][] = [
  ["defaultPeriod", "Kỳ xem"],
  ["revenueChart", "Doanh thu"],
  ["channelChart", "Kênh bán"],
  ["topProductsChart", "Mẫu bán chạy"],
  ["cityChart", "Tỉnh/thành"],
  ["stockChart", "Kho"],
];

/** Đổi phần cài đặt dashboard lưu dạng JSON thành câu đọc được. */
export function auditText(entityType: string, details: string) {
  if (entityType !== "Dashboard") return details;
  try {
    const settings = JSON.parse(details) as Record<string, string>;
    const parts = fields.filter(([key]) => settings[key]).map(([key, label]) => `${label}: ${charts[settings[key]] || settings[key]}`);
    return parts.join(" · ") || details;
  } catch {
    return details;
  }
}
