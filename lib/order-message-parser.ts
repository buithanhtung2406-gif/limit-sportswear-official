export type ParserProduct = {
  id: number;
  sku: string;
  name: string;
  color: string;
  size: string;
  salePrice: number;
  stock: number;
};

export type ParserInventoryRow = {
  snapshotDate: string;
  sku: string;
  itemType: string;
  color: string;
  sizeS: number;
  sizeM: number;
  sizeL: number;
  freeSize: number;
  oversize: number;
  total: number;
};

export type ParserCatalogRow = {
  id: number;
  sku: string;
  name: string;
  price: number;
};

export type ParserComboRule = {
  sku: string;
  name: string;
  fullSetLabel: string;
  components: Array<{
    name: string;
    key: string;
    deductInFullSet?: boolean;
    keywords?: string[];
  }>;
};

export type ParserContext = {
  products: ParserProduct[];
  inventoryRows: ParserInventoryRow[];
  catalogRows: ParserCatalogRow[];
  comboRules?: ParserComboRule[];
  orderChannels: Array<{ id: string; name: string }>;
  shippingProviders: Array<{ id: string; name: string }>;
  defaultChannel?: string;
};

export type ParsedOrderItemDraft = {
  productId: number;
  sku: string;
  productName: string;
  color: string;
  size: string;
  quantity: number;
  unitPrice: number;
  rawFragment: string;
  complete: boolean;
  missing: string[];
};

export type ParsedOrderDraft = {
  rawText: string;
  customerName: string;
  phone: string;
  address: string;
  salesChannel: string;
  shippingProvider: string;
  shippingFee: number;
  shippingNote: string;
  trackingCode: string;
  paymentMethod: "Tiền mặt" | "Chuyển khoản" | "Thẻ" | "COD";
  paymentStatus: "Chưa thanh toán" | "Đã thanh toán";
  deliveryStatus: "Chờ lấy hàng" | "Đang giao" | "Đã giao";
  items: ParsedOrderItemDraft[];
  subtotal: number;
  totalAmount: number;
  missingFields: string[];
  warnings: string[];
};

export function normalizeTextVi(value: unknown): string {
  return String(value ?? "")
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function parseKiloPrice(raw: string): number {
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, "");
  const kMatch = cleaned.match(/^(\d+(?:[.,]\d+)?)k$/);
  if (kMatch) {
    return Math.round(parseFloat(kMatch[1].replace(",", ".")) * 1000);
  }
  const digits = cleaned.replace(/[^\d]/g, "");
  return digits ? Number(digits) : 0;
}

function normalizePhone(raw: string): string {
  const digits = raw.replace(/[^\d]/g, "");
  if (digits.startsWith("84") && digits.length >= 10 && digits.length <= 11) {
    return "0" + digits.slice(2);
  }
  return digits;
}

function extractPhone(text: string): { phone: string; matchedRaw: string } {
  const patterns = [
    /(?:\+?84|0)[\s.\-]?\d{2,3}[\s.\-]?\d{3}[\s.\-]?\d{3,4}/g,
  ];
  for (const regex of patterns) {
    const matches = text.match(regex);
    if (matches) {
      for (const m of matches) {
        const normalized = normalizePhone(m);
        if (/^0\d{8,10}$/.test(normalized)) {
          return { phone: normalized, matchedRaw: m };
        }
      }
    }
  }
  return { phone: "", matchedRaw: "" };
}

function extractShippingFee(text: string): {
  shippingFee: number;
  matchedRaw: string[];
} {
  const matchedRaw: string[] = [];
  if (/\b(free\s*ship|freeship|mien\s*ship|mien\s*phi\s*van\s*chuyen|fs\s*ship)\b/i.test(normalizeTextVi(text))) {
    const m = text.match(/free\s*ship|freeship|miễn\s*ship|miễn\s*phí\s*vận\s*chuyển/i);
    if (m) matchedRaw.push(m[0]);
    return { shippingFee: 0, matchedRaw };
  }

  const shipRegex = /(?:phí\s*ship|phi\s*ship|ship|phí\s*vc|phi\s*vc|vận\s*chuyển)\s*[:=\-]?\s*(\d+(?:[.,]\d+)?\s*k|\d{1,3}(?:[.,]\d{3})+|\d{4,6})\s*(?:đ|d|vnd)?/i;
  const match = text.match(shipRegex);
  if (match) {
    matchedRaw.push(match[0]);
    const val = parseKiloPrice(match[1]);
    if (Number.isInteger(val) && val >= 0 && val <= 1_000_000) {
      return { shippingFee: val, matchedRaw };
    }
  }
  return { shippingFee: 0, matchedRaw };
}

function extractPaymentInfo(text: string): {
  paymentMethod: "Tiền mặt" | "Chuyển khoản" | "Thẻ" | "COD";
  paymentStatus: "Chưa thanh toán" | "Đã thanh toán";
} {
  const norm = normalizeTextVi(text);

  let paymentMethod: "Tiền mặt" | "Chuyển khoản" | "Thẻ" | "COD" = "COD";
  if (/\b(chuyen khoan|ck|bank|vietqr|qr|vcb|tcb|mb|tpbank|acb|bidv)\b/.test(norm)) {
    paymentMethod = "Chuyển khoản";
  } else if (/\b(tien mat|tm|tai cua hang|tai shop)\b/.test(norm)) {
    paymentMethod = "Tiền mặt";
  } else if (/\b(quet the|the|visa|mastercard)\b/.test(norm)) {
    paymentMethod = "Thẻ";
  } else if (/\b(cod|thu ho|nhan hang thanh toan)\b/.test(norm)) {
    paymentMethod = "COD";
  }

  let paymentStatus: "Chưa thanh toán" | "Đã thanh toán" = "Chưa thanh toán";
  if (
    /\b(da ck|da chuyen khoan|da thanh toan|da tt|thanh toan roi|ck roi|da tra|da nhan tien|paid)\b/.test(
      norm,
    )
  ) {
    paymentStatus = "Đã thanh toán";
    if (paymentMethod === "COD" && /\b(da ck|ck roi|da chuyen khoan)\b/.test(norm)) {
      paymentMethod = "Chuyển khoản";
    }
  } else if (/\b(chua tt|chua thanh toan|chua ck|cod)\b/.test(norm)) {
    paymentStatus = "Chưa thanh toán";
  }

  return { paymentMethod, paymentStatus };
}

function extractShippingProvider(
  text: string,
  providers: Array<{ id: string; name: string }>,
): { provider: string; extraNote: string } {
  const norm = normalizeTextVi(text);

  // Match configured providers first
  for (const p of providers) {
    const pNorm = normalizeTextVi(p.name);
    if (pNorm && pNorm !== "khac" && norm.includes(pNorm)) {
      return { provider: p.name, extraNote: "" };
    }
  }

  // Common abbreviations
  const findByKeywords = (keywords: string[]) =>
    providers.find((p) => {
      const pn = normalizeTextVi(p.name);
      return keywords.some((kw) => pn.includes(kw));
    })?.name;

  if (/\b(ghn|giao hang nhanh)\b/.test(norm)) {
    const found = findByKeywords(["ghn", "giao hang nhanh"]);
    return { provider: found || providers[0]?.name || "Giao hàng nhanh", extraNote: found ? "" : "GHN" };
  }
  if (/\b(vtp|viettel|viettel post)\b/.test(norm)) {
    const found = findByKeywords(["viettel", "vtp"]);
    return { provider: found || providers[0]?.name || "Viettel Post", extraNote: found ? "" : "Viettel Post" };
  }
  if (/\b(spx|shopee express)\b/.test(norm)) {
    const found = findByKeywords(["spx"]);
    return { provider: found || providers[0]?.name || "SPX", extraNote: found ? "" : "SPX" };
  }
  if (/\b(ghtk|giao hang tiet kiem)\b/.test(norm)) {
    const found = findByKeywords(["ghtk", "tiet kiem"]);
    if (found) return { provider: found, extraNote: "" };
    const other = providers.find((p) => normalizeTextVi(p.name) === "khac")?.name || providers[0]?.name || "Khác";
    return { provider: other, extraNote: "GHTK" };
  }
  if (/\b(grab|be|xanh sm|aha|ahamove)\b/.test(norm)) {
    const found = findByKeywords(["grab", "aha"]);
    if (found) return { provider: found, extraNote: "" };
    const m = text.match(/\b(grab|xanh sm|ahamove|be)\b/i);
    const other = providers.find((p) => normalizeTextVi(p.name) === "khac")?.name || providers[0]?.name || "Khác";
    return { provider: other, extraNote: m ? `Ship ${m[0]}` : "" };
  }

  return { provider: providers[0]?.name || "SPX", extraNote: "" };
}

function extractSalesChannel(
  text: string,
  channels: Array<{ id: string; name: string }>,
  defaultChannel?: string,
): string {
  const norm = normalizeTextVi(text);
  for (const ch of channels) {
    if (ch.id === "shopee") continue;
    const cn = normalizeTextVi(ch.name);
    if (cn && norm.includes(cn)) return ch.name;
  }
  if (/\b(fb|facebook)\b/.test(norm)) {
    return (
      channels.find((c) => normalizeTextVi(c.name).includes("facebook"))?.name ||
      defaultChannel ||
      "Tại cửa hàng"
    );
  }
  if (/\b(zalo|zl)\b/.test(norm)) {
    return (
      channels.find((c) => normalizeTextVi(c.name).includes("zalo"))?.name ||
      defaultChannel ||
      channels.find((c) => c.id !== "shopee")?.name ||
      "Tại cửa hàng"
    );
  }
  if (/\b(tai cua hang|tai shop)\b/.test(norm)) {
    return (
      channels.find((c) => normalizeTextVi(c.name).includes("cua hang"))?.name ||
      "Tại cửa hàng"
    );
  }
  return (
    defaultChannel ||
    channels.find((c) => c.id !== "shopee")?.name ||
    "Tại cửa hàng"
  );
}

function getLatestInventory(inventoryRows: ParserInventoryRow[]): ParserInventoryRow[] {
  const latest = inventoryRows.reduce(
    (max, r) => (r.snapshotDate > max ? r.snapshotDate : max),
    "",
  );
  if (!latest) return [];
  return inventoryRows.filter((r) => r.snapshotDate === latest);
}

function detectSizeInSegment(segment: string, knownSkus: string[]): string {
  // Remove SKUs and phone numbers before detecting standalone S/M/L
  let cleaned = segment;
  for (const sku of knownSkus) {
    cleaned = cleaned.replace(new RegExp(`\\b${sku}\\b`, "gi"), " ");
  }
  cleaned = cleaned.replace(/\b0\d{8,10}\b/g, " ");

  const norm = normalizeTextVi(cleaned);

  if (/\b(free\s*size|freesize|fs)\b/.test(norm)) return "Free size";
  if (/\b(over\s*size|oversize|os)\b/.test(norm)) return "Oversize";

  const explicit = norm.match(/\b(?:size|sz|co)\s*[:=\-]?\s*(s|m|l|xl|xxl)\b/);
  if (explicit) {
    const s = explicit[1].toUpperCase();
    if (s === "S" || s === "M" || s === "L") return s;
    if (s === "XL" || s === "XXL") return "Oversize";
  }

  // Standalone S / M / L token (avoid matching "s" inside "sdt" or "tp hcm")
  const standalone = norm.match(/(?:^|[\s,.\-/(])(s|m|l)(?:$|[\s,.\-/)/])/);
  if (standalone) {
    return standalone[1].toUpperCase();
  }

  return "";
}

function detectColorInSegment(
  segment: string,
  inventoryColors: string[],
): string {
  const norm = normalizeTextVi(segment);

  // 1. Try matching actual colors in inventory (longest first)
  const sortedColors = [...new Set(inventoryColors.filter(Boolean))].sort(
    (a, b) => b.length - a.length,
  );
  for (const col of sortedColors) {
    const colNorm = normalizeTextVi(col);
    if (colNorm && new RegExp(`(?:^|\\s|[.,\\-/])${colNorm}(?:$|\\s|[.,\\-/])`).test(norm)) {
      return col;
    }
  }

  // 2. Fallback common Vietnamese clothing colors
  const commonColors: Array<[string, string]> = [
    ["xanh than", "Xanh than"],
    ["xanh den", "Xanh đen"],
    ["xanh reu", "Xanh rêu"],
    ["xanh la", "Xanh lá"],
    ["xanh duong", "Xanh dương"],
    ["xanh ngoc", "Xanh ngọc"],
    ["xanh mint", "Xanh mint"],
    ["hong pastel", "Hồng pastel"],
    ["hong dat", "Hồng đất"],
    ["be dam", "Be đậm"],
    ["den", "Đen"],
    ["trang", "Trắng"],
    ["xanh", "Xanh"],
    ["hong", "Hồng"],
    ["be", "Be"],
    ["kem", "Kem"],
    ["xam", "Xám"],
    ["ghi", "Ghi"],
    ["nau", "Nâu"],
    ["do", "Đỏ"],
    ["tim", "Tím"],
    ["vang", "Vàng"],
    ["cam", "Cam"],
  ];

  for (const [kw, label] of commonColors) {
    if (new RegExp(`(?:^|\\s|[.,\\-/])${kw}(?:$|\\s|[.,\\-/])`).test(norm)) {
      // Map back to inventory color if it contains keyword (e.g. "Xanh" matches "Xanh lá" if only one)
      const invMatch = sortedColors.find((c) => normalizeTextVi(c) === kw);
      if (invMatch) return invMatch;
      return label;
    }
  }

  return "";
}

function detectProductInSegment(
  segment: string,
  context: ParserContext,
  knownSkus: string[],
): {
  sku: string;
  productName: string;
  productId: number;
  unitPrice: number;
  matched: boolean;
} {
  const norm = normalizeTextVi(segment);

  // 1. Detect SKU
  let sku = "";
  for (const candidate of knownSkus) {
    const cNorm = candidate.toLowerCase();
    if (new RegExp(`(?:^|\\s|[.,\\-/#])${cNorm}(?:$|\\s|[.,\\-/])`).test(norm)) {
      sku = candidate.toUpperCase();
      break;
    }
  }
  if (!sku) {
    const genericSku = segment.match(/\b([A-Za-z]\d{2,4})\b/);
    if (genericSku) {
      sku = genericSku[1].toUpperCase();
    }
  }

  // 2. Detect component / item type
  const rules = context.comboRules || [];
  const rule = rules.find((r) => r.sku.toUpperCase() === sku);

  let productName = "";
  if (/\b(full\s*set|fullset|ca bo|nguyen bo|bo|set)\b/.test(norm)) {
    productName = rule?.fullSetLabel || "Full set";
  } else if (rule) {
    for (const comp of rule.components) {
      const kws = [comp.name, ...(comp.keywords || [])].map(normalizeTextVi);
      if (kws.some((kw) => kw && norm.includes(kw))) {
        productName = comp.name;
        break;
      }
    }
  }

  if (!productName) {
    if (/\b(ba lo|ao ba lo)\b/.test(norm)) productName = "Ba lỗ";
    else if (/\b(chan vay|vay)\b/.test(norm)) productName = "Chân váy";
    else if (/\b(bra)\b/.test(norm)) productName = "Bra";
    else if (/\b(ao)\b/.test(norm)) productName = "Áo";
    else if (/\b(quan)\b/.test(norm)) productName = "Quần";
  }

  // Try matching exact catalog name for that SKU
  if (sku && !productName) {
    const catForSku = context.catalogRows.filter((r) => r.sku.toUpperCase() === sku);
    for (const c of catForSku) {
      if (norm.includes(normalizeTextVi(c.name))) {
        productName = c.name;
        break;
      }
    }
    if (!productName && catForSku.length > 0) {
      const full = catForSku.find((c) => normalizeTextVi(c.name).includes("full"));
      productName = full?.name || catForSku[0].name;
    } else if (!productName) {
      productName = "Full set";
    }
  }

  // If SKU missing but productName found and catalog has matching item, try inferring if unambiguous
  if (!sku && productName) {
    const uniqueSkus = [...new Set(knownSkus)];
    if (uniqueSkus.length === 1) {
      sku = uniqueSkus[0];
    }
  }

  const productObj =
    context.products.find((p) => p.sku.toUpperCase() === sku) ||
    context.products[0];
  const productId = productObj?.id || context.catalogRows.find((c) => c.sku.toUpperCase() === sku)?.id || 1;

  // Lookup price
  const priceMatch = context.catalogRows.find(
    (c) =>
      c.sku.toUpperCase() === sku &&
      normalizeTextVi(c.name) === normalizeTextVi(productName),
  ) || context.catalogRows.find((c) => c.sku.toUpperCase() === sku);

  const unitPrice = priceMatch?.price ?? productObj?.salePrice ?? 0;

  return {
    sku,
    productName,
    productId,
    unitPrice,
    matched: Boolean(sku || productName),
  };
}

function detectQuantityInSegment(segment: string, knownSkus: string[]): number {
  let cleaned = segment;
  for (const sku of knownSkus) {
    cleaned = cleaned.replace(new RegExp(`\\b${sku}\\b`, "gi"), " ");
  }
  // Ignore prices like 350k, 350.000
  cleaned = cleaned.replace(/\d+(?:[.,]\d+)?\s*(?:k|đ|d|vnd)\b/gi, " ");
  cleaned = cleaned.replace(/\d{1,3}(?:[.,]\d{3})+/g, " ");
  cleaned = cleaned.replace(/\b0\d{8,10}\b/g, " ");

  const m1 = cleaned.match(/\b(?:sl|so\s*luong|x)\s*[:=\-]?\s*(\d{1,2})\b/i);
  if (m1) return Math.max(1, Number(m1[1]));

  const m2 = cleaned.match(/\b(\d{1,2})\s*(?:x|bo|bộ|set|full\s*set|cai|cái|chiec|chiếc|ao|áo|quan|quần|vay|váy)\b/i);
  if (m2) return Math.max(1, Number(m2[1]));

  return 1;
}

function looksLikeAddress(seg: string): boolean {
  const norm = normalizeTextVi(seg);
  if (
    /\b(duong|ngo|ngach|hem|to|khu|phuong|xa|thi tran|quan|huyen|thanh pho|tp|tinh|so nha|chung cu|toa|kdt|thon|xom|ap|q\d+|p\d+)\b/.test(
      norm,
    )
  ) {
    return true;
  }
  return /\b(ha noi|hn|ho chi minh|hcm|tphcm|sai gon|sg|da nang|hai phong|can tho|cau giay|dong da|thanh xuan|hoan kiem|ba dinh|hai ba trung|hoang mai|ha dong|long bien|binh thanh|go vap|tan binh|tan phu|phu nhuan|thu duc|binh duong|dong nai|bac ninh|hai duong|thanh hoa|nghe an|ha tinh|quang ninh|khanh hoa|lam dong|vung tau|tay ninh|long an|tien giang)\b/.test(
    norm,
  );
}

export function parseOrderMessage(
  rawText: string,
  context: ParserContext,
): ParsedOrderDraft {
  const text = String(rawText ?? "").trim();
  const latestInv = getLatestInventory(context.inventoryRows);

  const knownSkus = [
    ...new Set([
      ...context.catalogRows.map((c) => c.sku.toUpperCase()),
      ...latestInv.map((r) => r.sku.toUpperCase()),
      ...context.products.map((p) => p.sku.toUpperCase()),
      ...(context.comboRules || []).map((r) => r.sku.toUpperCase()),
    ]),
  ].filter(Boolean);

  const inventoryColors = [
    ...new Set([
      ...latestInv.map((r) => r.color),
      ...context.products.map((p) => p.color),
    ]),
  ].filter(Boolean);

  const { phone, matchedRaw: phoneRaw } = extractPhone(text);
  const { shippingFee, matchedRaw: shipRaw } = extractShippingFee(text);
  const { paymentMethod, paymentStatus } = extractPaymentInfo(text);
  const { provider: shippingProvider, extraNote: providerNote } =
    extractShippingProvider(text, context.shippingProviders);
  const salesChannel = extractSalesChannel(
    text,
    context.orderChannels,
    context.defaultChannel,
  );

  // Extract explicit labeled lines first
  let customerName = "";
  let address = "";
  let shippingNote = providerNote;
  const itemSegments: string[] = [];
  const remainingSegments: string[] = [];

  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of lines) {
    const normLine = normalizeTextVi(line);

    const nameLabel = line.match(/^(?:tên|ten|khách|khach|kh|người nhận|nguoi nhan)\s*[:=\-]\s*(.+)$/i);
    if (nameLabel) {
      customerName = nameLabel[1].trim();
      continue;
    }

    const addrLabel = line.match(/^(?:địa chỉ|dia chi|đc|dc|giao đến|giao tới)\s*[:=\-]\s*(.+)$/i);
    if (addrLabel) {
      address = addrLabel[1].trim();
      continue;
    }

    const noteLabel = line.match(/^(?:ghi chú|ghi chu|note|lưu ý|luu y)\s*[:=\-]\s*(.+)$/i);
    if (noteLabel) {
      shippingNote = [shippingNote, noteLabel[1].trim()].filter(Boolean).join(" · ");
      continue;
    }

    if (/^(?:sđt|sdt|đt|dt|phone|điện thoại|dien thoai)\s*[:=\-]/i.test(line)) {
      continue;
    }

    if (/^(?:ship|phí ship|phi ship|thanh toán|thanh toan|tt|kênh|kenh|vận chuyển|van chuyen)\s*[:=\-]/i.test(line)) {
      continue;
    }

    // Split inline delimiters like " - " or " | " or " + " or ","
    const parts = line
      .split(/\s*(?:\||—|\s-\s|\+)\s*/)
      .map((p) => p.trim())
      .filter(Boolean);

    for (const part of parts) {
      // Check if part contains multiple items separated by comma
      const subParts = part.split(/\s*,\s*/).map((s) => s.trim()).filter(Boolean);
      // Rejoin address commas if part looks like an address without product cues
      const partHasProduct = detectProductInSegment(part, context, knownSkus).matched;
      if (partHasProduct && subParts.length > 1) {
        for (const sp of subParts) {
          const prodCheck = detectProductInSegment(sp, context, knownSkus);
          if (prodCheck.matched) {
            itemSegments.push(sp);
          } else {
            remainingSegments.push(sp);
          }
        }
      } else if (partHasProduct) {
        itemSegments.push(part);
      } else {
        remainingSegments.push(part);
      }
    }
  }

  // Parse items from itemSegments
  const items: ParsedOrderItemDraft[] = [];
  for (const seg of itemSegments) {
    const prod = detectProductInSegment(seg, context, knownSkus);
    if (!prod.matched) continue;

    const skuColors = latestInv
      .filter((r) => !prod.sku || r.sku.toUpperCase() === prod.sku.toUpperCase())
      .map((r) => r.color);
    const color = detectColorInSegment(
      seg,
      skuColors.length > 0 ? skuColors : inventoryColors,
    );
    const size = detectSizeInSegment(seg, knownSkus);
    const quantity = detectQuantityInSegment(seg, knownSkus);

    const missing: string[] = [];
    if (!prod.sku) missing.push("Mã SKU");
    if (!prod.productName) missing.push("Loại SP");
    if (!color) missing.push("Màu");
    if (!size) missing.push("Size");

    items.push({
      productId: prod.productId,
      sku: prod.sku,
      productName: prod.productName,
      color,
      size,
      quantity,
      unitPrice: prod.unitPrice,
      rawFragment: seg,
      complete: missing.length === 0,
      missing,
    });
  }

  // Fallback: if items are missing size or color (e.g. written on a separate line or reply),
  // scan remainingSegments that look like pure size/color tokens
  const consumedRemainingIndices = new Set<number>();
  if (items.some((it) => !it.size || !it.color)) {
    for (let i = 0; i < remainingSegments.length; i++) {
      const rem = remainingSegments[i];
      const remSize = detectSizeInSegment(rem, knownSkus);
      const remColor = detectColorInSegment(rem, inventoryColors);
      let used = false;

      if (remSize) {
        for (const it of items) {
          if (!it.size) {
            it.size = remSize;
            used = true;
          }
        }
      }
      if (remColor) {
        for (const it of items) {
          if (!it.color) {
            it.color = remColor;
            used = true;
          }
        }
      }
      // If the remaining segment is only size/color info (not an address/name), don't treat it as name/address
      if (
        used &&
        !looksLikeAddress(rem) &&
        rem.replace(/\b(?:size|sz|co|màu|mau)\b/gi, "").trim().split(/\s+/).length <= 3
      ) {
        consumedRemainingIndices.add(i);
      }
    }

    for (const it of items) {
      const missing: string[] = [];
      if (!it.sku) missing.push("Mã SKU");
      if (!it.productName) missing.push("Loại SP");
      if (!it.color) missing.push("Màu");
      if (!it.size) missing.push("Size");
      it.missing = missing;
      it.complete = missing.length === 0;
    }
  }

  // Infer customerName & address from remainingSegments if not explicitly labeled
  const cleanedCandidates = remainingSegments
    .filter((_, idx) => !consumedRemainingIndices.has(idx))
    .map((seg) => {
      let s = seg;
      if (phoneRaw) s = s.replace(phoneRaw, " ");
      for (const sr of shipRaw) s = s.replace(sr, " ");
      // Remove payment / shipping keywords & standalone size declarations
      s = s
        .replace(/\b(?:size|sz)\s*[:=\-]?\s*(?:s|m|l|xl|xxl|free\s*size|freesize|fs|oversize|os)\b/gi, " ")
        .replace(/\b(đã\s*ck|da\s*ck|đã\s*chuyển\s*khoản|đã\s*thanh\s*toán|đã\s*tt|chưa\s*tt|chưa\s*thanh\s*toán|cod|chuyển\s*khoản|ck|tiền\s*mặt|ghtk|ghn|spx|viettel\s*post|vtp|grab|free\s*ship|freeship)\b/gi, " ")
        .replace(/\b\d+(?:[.,]\d+)?\s*(?:k|đ|vnd)\b/gi, " ")
        .replace(/^[\s,.\-:/]+|[\s,.\-:/]+$/g, "")
        .replace(/\s+/g, " ")
        .trim();
      return s;
    })
    .filter((s) => s.length >= 2);

  for (const cand of cleanedCandidates) {
    if (!address && looksLikeAddress(cand)) {
      address = cand;
    } else if (!customerName && cand.split(" ").length <= 6 && !/\d{4,}/.test(cand)) {
      customerName = cand;
    } else if (!address) {
      address = cand;
    }
  }

  // If customerName still empty, check if phone appeared inline with name before phone
  if (!customerName && phoneRaw) {
    const beforePhone = text.split(phoneRaw)[0]?.trim() || "";
    const lastLineBefore = beforePhone.split(/\r?\n/).pop()?.trim() || "";
    const cleanedName = lastLineBefore
      .replace(/^(?:tên|ten|khách|khach|kh)\s*[:=\-]\s*/i, "")
      .replace(/[\s,.\-:]+$/, "")
      .trim();
    if (cleanedName && cleanedName.split(" ").length <= 6 && !looksLikeAddress(cleanedName)) {
      customerName = cleanedName;
    }
  }

  const subtotal = items.reduce((sum, it) => sum + it.unitPrice * it.quantity, 0);
  const totalAmount = subtotal + shippingFee;

  const missingFields: string[] = [];
  if (!customerName) missingFields.push("Tên khách hàng");
  if (!phone) missingFields.push("Số điện thoại");
  if (!address) missingFields.push("Địa chỉ giao hàng");
  if (items.length === 0) {
    missingFields.push("Sản phẩm (SKU, màu, size)");
  } else {
    items.forEach((it, idx) => {
      if (it.missing.length > 0) {
        missingFields.push(
          `Dòng SP ${idx + 1} (${it.sku || "?"}) thiếu: ${it.missing.join(", ")}`,
        );
      }
    });
  }

  const warnings: string[] = [];
  if (items.some((it) => it.complete && it.unitPrice === 0)) {
    warnings.push("Một số sản phẩm chưa có giá trong bảng giá (đang tạm tính 0đ).");
  }

  return {
    rawText: text,
    customerName: customerName || "Khách lẻ",
    phone,
    address,
    salesChannel,
    shippingProvider,
    shippingFee,
    shippingNote,
    trackingCode: "",
    paymentMethod,
    paymentStatus,
    deliveryStatus: "Chờ lấy hàng",
    items,
    subtotal,
    totalAmount,
    missingFields,
    warnings,
  };
}
