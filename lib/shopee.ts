// Quy tắc tính đơn Shopee, dùng chung cho API và trang kế toán.

type ShopeeOrderIdentity = {
  orderCode?: string;
  trackingCode: string;
  orderDate: string;
  buyer: string;
};

type ShopeeMoneyRow = {
  orderStatus: string;
  quantity: number;
  promotionalPrice: number;
  buyerProductPayment: number;
  orderValue: number;
  sellerDiscount: number;
  shopeeDiscount: number;
  totalSellerDiscount: number;
  shopVoucher: number;
  shopeeVoucher: number;
  shopeeCoins: number;
  sellerCoinCashback: number;
  shopeeComboDiscount: number;
  shopComboDiscount: number;
  cardDiscount: number;
  tradeInBonus: number;
  sellerTradeInBonus: number;
  expectedShippingFee: number;
  buyerShippingFee: number;
  shopeeShippingSubsidy: number;
  returnShippingFee: number;
  fixedFee: number;
  serviceFee: number;
  transactionFee: number;
};

export function canceledShopeeStatus(status: string) {
  return status.toLocaleLowerCase("vi").includes("hủy");
}

export function returnedShopeeStatus(status: string) {
  const normalized = status.toLocaleLowerCase("vi").trim();
  return (
    normalized.startsWith("đã hoàn") ||
    normalized.startsWith("hoàn hàng") ||
    normalized.startsWith("trả hàng")
  );
}

export function inactiveShopeeStatus(status: string) {
  return canceledShopeeStatus(status) || returnedShopeeStatus(status);
}

export function shopeeOrderKey(row: ShopeeOrderIdentity) {
  return row.orderCode || row.trackingCode || `${row.orderDate}|${row.buyer}`;
}

/** Gom các dòng sản phẩm theo đơn, giữ nguyên thứ tự xuất hiện. */
export function groupShopeeRows<T extends ShopeeOrderIdentity>(rows: T[]) {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const key = shopeeOrderKey(row);
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  return groups;
}

export function calculateShopeeNetOrderValue(rows: ShopeeMoneyRow[]) {
  if (rows.some((row) => inactiveShopeeStatus(row.orderStatus))) return 0;
  const max = (key: keyof ShopeeMoneyRow) =>
    Math.max(0, ...rows.map((row) => Number(row[key]) || 0));
  const sum = (key: keyof ShopeeMoneyRow) =>
    rows.reduce((total, row) => total + (Number(row[key]) || 0), 0);
  const reportedOrderValue = max("orderValue");
  const productValue =
    sum("buyerProductPayment") ||
    rows.reduce(
      (total, row) => total + row.promotionalPrice * row.quantity,
      0,
    );
  const sellerProductDiscount = Math.max(
    max("totalSellerDiscount"),
    sum("sellerDiscount"),
  );
  const sellerOrderDiscount =
    max("shopVoucher") +
    max("shopComboDiscount") +
    max("sellerCoinCashback") +
    max("sellerTradeInBonus");
  // "Tổng giá trị đơn hàng" is the amount after both Shop and Shopee
  // promotions. Shopee-funded promotions are reimbursed to the seller, so
  // they must be added back before deducting fees borne by the seller.
  const platformFundedDiscount =
    sum("shopeeDiscount") +
    max("shopeeVoucher") +
    max("shopeeCoins") +
    max("shopeeComboDiscount") +
    max("cardDiscount") +
    max("tradeInBonus");
  const sellerRevenue = reportedOrderValue
    ? reportedOrderValue + platformFundedDiscount
    : Math.max(0, productValue - sellerProductDiscount - sellerOrderDiscount);
  const shippingCost = Math.max(
    0,
    max("expectedShippingFee") +
      max("returnShippingFee") -
      max("buyerShippingFee") -
      max("shopeeShippingSubsidy"),
  );
  const platformCost =
    max("fixedFee") + max("serviceFee") + max("transactionFee");
  return Math.max(0, sellerRevenue - shippingCost - platformCost);
}
