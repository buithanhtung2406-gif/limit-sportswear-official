type Shipment = {
  trackingCode: string;
  status: string;
  province: string;
  recipient: string;
  sourceOrderCode: string;
  failedDelivery: number;
};

/**
 * Gộp vận đơn đọc từ file vào danh sách đang có theo mã vận đơn.
 * - Vận đơn không có trong file luôn được giữ nguyên.
 * - Vận đơn gắn với đơn nhập tay giữ liên kết và số tiền của đơn,
 *   chỉ nhận trạng thái và phí giao thất bại mới từ file.
 */
export function mergeShipments<T extends Shipment>(existing: T[], incoming: T[]): T[] {
  const key = (row: T) => row.trackingCode.trim().toUpperCase();
  const firstByCode = new Map<string, T>();
  for (const row of incoming)
    if (key(row) && !firstByCode.has(key(row))) firstByCode.set(key(row), row);

  const linkedCodes = new Set<string>();
  const kept: T[] = [];
  for (const row of existing) {
    const update = firstByCode.get(key(row));
    if (!update) {
      kept.push(row);
    } else if (row.sourceOrderCode) {
      linkedCodes.add(key(row));
      kept.push({
        ...row,
        status: update.status || row.status,
        province: row.province || update.province,
        recipient: row.recipient || update.recipient,
        failedDelivery: update.failedDelivery,
      });
    }
  }
  return [...incoming.filter((row) => !linkedCodes.has(key(row))), ...kept];
}
