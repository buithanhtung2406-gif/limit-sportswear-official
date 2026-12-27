export const VAT_RATE = 1;
export const PIT_RATE = 0.5;
/** Trên mức này hộ kinh doanh không còn được tính thuế TNCN theo doanh thu. */
export const REVENUE_METHOD_LIMIT = 3_000_000_000;

/** Từ 2026: 1 tỷ đồng/năm (Nghị định 141/2026/NĐ-CP). Trước đó: 100 triệu đồng/năm. */
export function taxThreshold(year: number) {
  return year >= 2026 ? 1_000_000_000 : 100_000_000;
}

/** Ngày cuối của tháng đầu quý kế tiếp. */
export function quarterDeadline(year: number, quarter: number) {
  return new Date(year, quarter * 3 + 1, 0);
}

/** Ước tính thuế một quý của hộ bán lẻ hàng hóa. */
export function estimateQuarterTax({ year, revenueBefore, revenue, annualRevenue }: {
  year: number;
  /** Doanh thu các quý trước trong cùng năm. */
  revenueBefore: number;
  revenue: number;
  annualRevenue: number;
}) {
  const threshold = taxThreshold(year);
  const taxable = annualRevenue > threshold;
  const excess = (value: number) => Math.max(0, value - threshold);
  // Từ 2026, thuế TNCN chỉ tính trên phần doanh thu vượt ngưỡng.
  const pitBase = year >= 2026 ? excess(revenueBefore + revenue) - excess(revenueBefore) : revenue;
  return {
    threshold,
    taxable,
    vatAmount: taxable ? Math.round((revenue * VAT_RATE) / 100) : 0,
    pitAmount: taxable ? Math.round((pitBase * PIT_RATE) / 100) : 0,
  };
}
