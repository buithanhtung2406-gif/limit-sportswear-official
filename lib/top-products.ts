// Xếp hạng mẫu bán chạy theo mã hàng, gộp đơn nhập tay và đơn Shopee.

export type TopProductsChart = "cards" | "table" | "bar" | "pie";

export type SoldLine = {
  orderKey: string;
  sku: string;
  productName: string;
  color: string;
  size: string;
  quantity: number;
};

export type TopProduct = {
  sku: string;
  name: string;
  quantity: number;
  orders: number;
  variants: Array<{ label: string; quantity: number }>;
};

type SetRule = {
  sku: string;
  name: string;
  fullSetLabel: string;
  components: Array<{ name: string; key: string }>;
};

export function isTopProductsChart(value: unknown): value is TopProductsChart {
  return ["cards", "table", "bar", "pie"].includes(String(value));
}

export function rankTopProducts(
  lines: SoldLine[],
  options: {
    sets: SetRule[];
    catalog: Array<{ sku: string; name: string }>;
    /** Khóa món trong set, ví dụ "S001:full-set" hoặc "S001:ao". */
    pieceKey: (sku: string, productName: string) => string;
    limit?: number;
  },
) {
  const normalizeSku = (value: string) => value.trim().toUpperCase();
  const rules = new Map(options.sets.map((rule) => [normalizeSku(rule.sku), rule]));
  const groups = new Map<
    string,
    {
      productName: string;
      quantity: number;
      orders: Set<string>;
      variants: Map<string, { label: string; quantity: number }>;
    }
  >();
  let missingSkuQuantity = 0;

  const pieceName = (sku: string, productName: string) => {
    const rule = rules.get(sku);
    if (!rule) return "";
    const key = options.pieceKey(sku, productName);
    if (key.endsWith(":full-set")) return rule.fullSetLabel;
    return rule.components.find((item) => key.endsWith(`:${item.key}`))?.name || "";
  };

  for (const line of lines) {
    if (!(line.quantity > 0)) continue;
    const sku = normalizeSku(line.sku);
    if (!sku) {
      missingSkuQuantity += line.quantity;
      continue;
    }
    let group = groups.get(sku);
    if (!group) {
      group = { productName: line.productName.trim(), quantity: 0, orders: new Set(), variants: new Map() };
      groups.set(sku, group);
    }
    group.quantity += line.quantity;
    group.orders.add(line.orderKey);

    const color = line.color.trim() || "Chưa ghi màu";
    const label = [
      pieceName(sku, line.productName),
      color.charAt(0).toLocaleUpperCase("vi") + color.slice(1),
      line.size.trim() || "Chưa ghi size",
    ]
      .filter(Boolean)
      .join(" · ");
    const variantKey = label.normalize("NFC").toLocaleLowerCase("vi");
    const variant = group.variants.get(variantKey);
    if (variant) variant.quantity += line.quantity;
    else group.variants.set(variantKey, { label, quantity: line.quantity });
  }

  const displayName = (sku: string, fallback: string) => {
    const rule = rules.get(sku);
    if (rule?.name) return rule.name;
    const names = new Set(
      options.catalog
        .filter((row) => normalizeSku(row.sku) === sku)
        .map((row) => row.name.trim())
        .filter(Boolean),
    );
    return [...names].join(" · ") || fallback || "Sản phẩm";
  };
  const products: TopProduct[] = [...groups.entries()]
    .sort(
      ([skuA, a], [skuB, b]) =>
        b.quantity - a.quantity || b.orders.size - a.orders.size || skuA.localeCompare(skuB, "vi"),
    )
    .slice(0, options.limit ?? 10)
    .map(([sku, group]) => ({
      sku,
      name: displayName(sku, group.productName),
      quantity: group.quantity,
      orders: group.orders.size,
      variants: [...group.variants.values()].sort(
        (a, b) => b.quantity - a.quantity || a.label.localeCompare(b.label, "vi"),
      ),
    }));
  return { products, missingSkuQuantity };
}
