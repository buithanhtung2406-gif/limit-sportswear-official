// Kỳ trước để so sánh trên dashboard.

export type PeriodRange = { start: string; end: string };

const DAY_MS = 24 * 60 * 60 * 1000;
const toDate = (key: string) => new Date(`${key}T12:00:00Z`);
const toKey = (date: Date) => date.toISOString().slice(0, 10);

/** Ngày hôm nay theo giờ Việt Nam (UTC+7). */
export function vietnamToday(now = Date.now()) {
  return toKey(new Date(now + 7 * 60 * 60 * 1000));
}

/**
 * Kỳ liền trước. Nếu kỳ đang xem chưa kết thúc thì chỉ lấy đúng số ngày đã qua,
 * để không so nửa tháng này với cả tháng trước.
 */
export function previousPeriod(
  mode: "month" | "week",
  current: PeriodRange,
  today: string,
): PeriodRange & { partial: boolean } {
  const partial = today >= current.start && today < current.end;
  if (mode === "week") {
    const shift = (key: string) => toKey(new Date(toDate(key).getTime() - 7 * DAY_MS));
    return { start: shift(current.start), end: shift(partial ? today : current.end), partial };
  }
  const [year, month] = current.start.split("-").map(Number);
  const start = toKey(new Date(Date.UTC(year, month - 2, 1, 12)));
  const lastDay = new Date(Date.UTC(year, month - 1, 0, 12)).getUTCDate();
  const day = partial ? Math.min(Number(today.slice(8, 10)), lastDay) : lastDay;
  return { start, end: `${start.slice(0, 8)}${String(day).padStart(2, "0")}`, partial };
}
