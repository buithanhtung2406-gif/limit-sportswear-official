// Việt Nam dùng UTC+7 quanh năm. Tính theo giờ Việt Nam thay vì giờ máy chủ (UTC)
// để đơn tạo trước 7 giờ sáng không bị ghi nhận vào ngày hoặc tháng hôm trước.
const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;

/** "YYYY-MM-DDTHH:mm" theo giờ Việt Nam. */
export function vietnamDateTime(date = new Date()) {
  return new Date(date.getTime() + VIETNAM_OFFSET_MS).toISOString().slice(0, 16);
}

/** "YYYY-MM-DD" theo giờ Việt Nam. */
export function vietnamDateKey(date = new Date()) {
  return vietnamDateTime(date).slice(0, 10);
}

/** "YYYY-MM" theo giờ Việt Nam. */
export function vietnamMonthKey(date = new Date()) {
  return vietnamDateTime(date).slice(0, 7);
}
