export type PreviousPeriod = { start: string; end: string; partial: boolean; orders: number; revenue: number };

const money = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 });

/** Tóm tắt kỳ đang xem bằng một câu dễ đọc. */
export function DashboardOverview({ periodLabel, summary }: {
  periodLabel: string;
  summary: { monthOrders: number; monthRevenue: number; monthExpense: number; monthReceived: number; unpaidOrders: number; unpaidAmount: number };
}) {
  const remaining = summary.monthReceived;
  return (
    <section aria-label="Tóm tắt" className="rounded-2xl border border-[#bae6fd] bg-white p-5 shadow-sm">
      <p className="text-lg leading-relaxed">
        {periodLabel} bán được <b>{summary.monthOrders} đơn</b>, thu <b>{money.format(summary.monthRevenue)}</b>, chi{" "}
        <b>{money.format(summary.monthExpense)}</b>,{" "}
        {remaining >= 0 ? "còn lại " : "chi nhiều hơn thu "}
        <b className={remaining >= 0 ? "text-[#178571]" : "text-[#b44b08]"}>{money.format(Math.abs(remaining))}</b>.
      </p>
      {summary.unpaidOrders > 0 && (
        <p className="mt-1 text-sm text-[#b44b08]">
          Còn {summary.unpaidOrders} đơn chưa thanh toán, khoảng {money.format(summary.unpaidAmount)}, chưa tính vào số tiền trên.
        </p>
      )}
    </section>
  );
}

/** Ví dụ: "Tăng 12% so với cùng kỳ tháng trước (52 đơn)". */
export function comparePrevious(
  current: number,
  previous: number,
  options: { partial: boolean; mode: "month" | "week"; format: (value: number) => string },
) {
  const name = `${options.partial ? "cùng kỳ " : ""}${options.mode === "week" ? "tuần trước" : "tháng trước"}`;
  if (previous <= 0) return { text: `Chưa có số liệu ${name} để so sánh`, direction: 0 };
  const percent = Math.round(((current - previous) / previous) * 100);
  const base = `${name} (${options.format(previous)})`;
  if (percent === 0) return { text: `Bằng ${base}`, direction: 0 };
  return { text: `${percent > 0 ? "Tăng" : "Giảm"} ${Math.abs(percent)}% so với ${base}`, direction: Math.sign(percent) };
}
